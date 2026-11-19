// Shared helpers for the backup scripts (docs/RUNBOOKS.md §Backups). Node 22+, no build step.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

import { S3Client } from '@aws-sdk/client-s3';

export function loadEnv() {
  const file = new URL('../../.env', import.meta.url);
  if (process.env.NODE_ENV !== 'production' && existsSync(file)) process.loadEnvFile(file);
}

export function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see docs/RUNBOOKS.md)`);
  return v;
}

/** Backups live in their own bucket, with their own credentials (never the media bucket's). */
export function backupStore() {
  const bucket = process.env.BACKUP_S3_BUCKET;
  if (!bucket) return null;
  const client = new S3Client({
    endpoint: need('BACKUP_S3_ENDPOINT'),
    region: process.env.BACKUP_S3_REGION ?? 'auto',
    forcePathStyle: process.env.BACKUP_S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: need('BACKUP_S3_ACCESS_KEY_ID'),
      secretAccessKey: need('BACKUP_S3_SECRET_ACCESS_KEY'),
    },
  });
  return { client, bucket, prefix: process.env.BACKUP_S3_PREFIX ?? 'limy-db/' };
}

/**
 * A Postgres client tool, overridable by env as a whole command line, e.g.
 * PG_DUMP="docker exec -i limy-postgres-1 pg_dump" so its major version matches the server.
 */
export function tool(envName, fallback) {
  const parts = (process.env[envName] ?? fallback).split(' ').filter(Boolean);
  return { cmd: parts[0], pre: parts.slice(1) };
}

/** Run a command, inheriting stderr; resolves on exit code 0. */
export function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...opts });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`)),
    );
  });
}

/** Spawn a command whose stdout/stdin we stream; `done` resolves on exit code 0. */
export function pipeProcess(cmd, args, stdio) {
  const child = spawn(cmd, args, { stdio });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`)),
    );
  });
  return { child, done };
}

export const stamp = (d = new Date()) => d.toISOString().replace(/[:.]/g, '-');

export function log(msg, extra = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), msg, ...extra }));
}
