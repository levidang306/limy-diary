#!/usr/bin/env node
// Nightly database backup: pg_dump (custom format) → age-encrypted to the founders' public key →
// separate backup bucket; then deletes backups older than BACKUP_RETENTION_DAYS.
//
//   node scripts/backup/backup.mjs              # upload to BACKUP_S3_BUCKET
//   node scripts/backup/backup.mjs --out x.age  # write a local file instead (no upload)
//
// The server only ever holds the age *recipient* (public key): it can write backups, not read them.
// Backups contain diary ciphertext (unreadable without user keys) plus emails and metadata.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { parseArgs } from 'node:util';

import { DeleteObjectsCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import * as age from 'age-encryption';

import { backupStore, loadEnv, log, need, pipeProcess, stamp, tool } from './common.mjs';

loadEnv();
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const dbUrl = process.env.BACKUP_DATABASE_URL ?? need('DATABASE_URL');
const recipient = need('BACKUP_AGE_RECIPIENT');
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? 30);

const dir = await mkdtemp(join(tmpdir(), 'limy-backup-'));
try {
  const t0 = Date.now();
  // The plaintext dump is streamed straight into age: it never touches the disk.
  const pgDump = tool('PG_DUMP', 'pg_dump');
  const dump = pipeProcess(
    pgDump.cmd,
    [
      ...pgDump.pre,
      '--format=custom',
      '--compress=6',
      '--no-owner',
      '--no-privileges',
      `--dbname=${dbUrl}`,
    ],
    ['ignore', 'pipe', 'inherit'],
  );
  const encrypted = values.out ?? join(dir, 'limy.dump.age');
  const e = new age.Encrypter();
  e.addRecipient(recipient);
  const out = await e.encrypt(Readable.toWeb(dump.child.stdout));
  await Promise.all([out.pipeTo(Writable.toWeb(createWriteStream(encrypted))), dump.done]);
  const size = (await stat(encrypted)).size;
  log('backup encrypted', { bytes: size, seconds: Math.round((Date.now() - t0) / 1000) });

  if (values.out) {
    log('backup written', { file: values.out });
  } else {
    const store = backupStore();
    if (!store) throw new Error('BACKUP_S3_BUCKET is not set (or pass --out <file>)');
    const now = new Date();
    const key = `${store.prefix}${now.toISOString().slice(0, 10).replaceAll('-', '/')}/limy-${stamp(now)}.dump.age`;
    await store.client.send(
      new PutObjectCommand({
        Bucket: store.bucket,
        Key: key,
        Body: createReadStream(encrypted),
        ContentLength: size,
        ContentType: 'application/octet-stream',
      }),
    );
    log('backup uploaded', { key, bytes: size });

    // Retention: also set a bucket lifecycle rule; this keeps stores without one tidy.
    const cutoff = Date.now() - retentionDays * 86_400_000;
    let token;
    const old = [];
    do {
      const page = await store.client.send(
        new ListObjectsV2Command({
          Bucket: store.bucket,
          Prefix: store.prefix,
          ContinuationToken: token,
        }),
      );
      for (const o of page.Contents ?? [])
        if (o.Key !== key && o.LastModified && o.LastModified.getTime() < cutoff)
          old.push({ Key: o.Key });
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    for (let i = 0; i < old.length; i += 1000)
      await store.client.send(
        new DeleteObjectsCommand({
          Bucket: store.bucket,
          Delete: { Objects: old.slice(i, i + 1000) },
        }),
      );
    if (old.length) log('old backups deleted', { count: old.length, olderThanDays: retentionDays });
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
