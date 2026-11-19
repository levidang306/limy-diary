#!/usr/bin/env node
// Restore an encrypted backup into a database. Needs the age *identity* (private key), which is
// kept offline by the founders — never on the server.
//
//   node scripts/backup/restore.mjs --identity key.txt --target <url> [--file x.age | --key <s3 key> | --latest]
//   node scripts/backup/restore.mjs --identity key.txt --test [--file x.age | --latest]
//
// --test restores into a throwaway database next to the target (default: limy_restore_test), checks
// it, and drops it. That is the monthly restore drill (docs/RUNBOOKS.md).
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { parseArgs } from 'node:util';

import { GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import * as age from 'age-encryption';

import { backupStore, loadEnv, log, need, pipeProcess, run, tool } from './common.mjs';

loadEnv();
const { values } = parseArgs({
  options: {
    identity: { type: 'string' },
    target: { type: 'string' },
    file: { type: 'string' },
    key: { type: 'string' },
    latest: { type: 'boolean' },
    test: { type: 'boolean' },
  },
});
if (!values.identity) throw new Error('--identity <age key file> is required');
if (!values.test && !values.target)
  throw new Error('--target <database url> or --test is required');

const identity = (await readFile(values.identity, 'utf8'))
  .split('\n')
  .map((l) => l.trim())
  .find((l) => l.startsWith('AGE-SECRET-KEY-'));
if (!identity) throw new Error('No AGE-SECRET-KEY- line in the identity file');

/** Path of the encrypted backup on local disk (downloaded to a temp dir if it comes from the bucket). */
async function source(dir) {
  if (values.file) return { name: values.file, path: values.file };
  const store = backupStore();
  if (!store) throw new Error('Give --file, or set BACKUP_S3_* to read from the bucket');
  let key = values.key;
  if (!key) {
    let token;
    let newest;
    do {
      const page = await store.client.send(
        new ListObjectsV2Command({
          Bucket: store.bucket,
          Prefix: store.prefix,
          ContinuationToken: token,
        }),
      );
      for (const o of page.Contents ?? [])
        if (!newest || o.LastModified > newest.LastModified) newest = o;
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    if (!newest) throw new Error('No backups in the bucket');
    key = newest.Key;
  }
  const obj = await store.client.send(new GetObjectCommand({ Bucket: store.bucket, Key: key }));
  const path = join(dir, 'backup.dump.age'); // still encrypted
  await obj.Body.transformToWebStream().pipeTo(Writable.toWeb(createWriteStream(path)));
  return { name: key, path };
}

const open = (path) => {
  const d = new age.Decrypter();
  d.addIdentity(identity);
  return d.decrypt(Readable.toWeb(createReadStream(path)));
};

const base = new URL(process.env.BACKUP_DATABASE_URL ?? need('DATABASE_URL'));
const testDb = process.env.RESTORE_TEST_DATABASE ?? 'limy_restore_test';
const target = values.test
  ? Object.assign(new URL(base), { pathname: `/${testDb}` }).toString()
  : values.target;
const admin = Object.assign(new URL(base), { pathname: '/postgres' }).toString();
const psqlTool = tool('PSQL', 'psql');
const psql = (url, sql) =>
  run(psqlTool.cmd, [...psqlTool.pre, '-v', 'ON_ERROR_STOP=1', '-qAt', url, '-c', sql]);

const dir = await mkdtemp(join(tmpdir(), 'limy-restore-'));
try {
  const src = await source(dir);
  // Pass 1: authenticate the whole file before touching any database. age checks each chunk as it
  // streams, so without this a corrupted backup could fail halfway through a --clean restore.
  await (await open(src.path)).pipeTo(new WritableStream());
  // Pass 2: decrypt again, straight into pg_restore — no plaintext dump on disk.
  const plain = await open(src.path);
  log('backup verified', { from: src.name });

  if (values.test) {
    await psql(admin, `DROP DATABASE IF EXISTS "${testDb}"`);
    await psql(admin, `CREATE DATABASE "${testDb}"`);
  }
  const pgRestore = tool('PG_RESTORE', 'pg_restore');
  const restore = pipeProcess(
    pgRestore.cmd,
    [
      ...pgRestore.pre,
      '--no-owner',
      '--no-privileges',
      '--clean',
      '--if-exists',
      '--exit-on-error',
      `--dbname=${target}`,
    ],
    ['pipe', 'inherit', 'inherit'],
  );
  await Promise.all([plain.pipeTo(Writable.toWeb(restore.child.stdin)), restore.done]);
  log('restored', { into: values.test ? testDb : 'target' });

  if (values.test) {
    const { execFileSync } = await import('node:child_process');
    const q = (sql) =>
      execFileSync(psqlTool.cmd, [...psqlTool.pre, '-qAt', target, '-c', sql], {
        encoding: 'utf8',
      }).trim();
    const checks = {
      migrations: q('SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL'),
      latestMigration: q(
        'SELECT migration_name FROM "_prisma_migrations" ORDER BY finished_at DESC LIMIT 1',
      ),
      users: q('SELECT count(*) FROM "User"'),
      entries: q('SELECT count(*) FROM "Entry"'),
      media: q('SELECT count(*) FROM "Media"'),
      auditAppendOnly: q(
        "SELECT count(*) FROM pg_trigger WHERE tgname = 'AdminAuditLog_append_only'",
      ),
    };
    log('restore test checks', checks);
    if (Number(checks.migrations) < 1 || checks.auditAppendOnly !== '1')
      throw new Error('Restore test failed: schema incomplete');
    await psql(admin, `DROP DATABASE "${testDb}"`);
    log('restore test passed — compare the counts with production');
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
