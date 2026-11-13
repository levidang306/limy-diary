import { execFileSync } from 'node:child_process';

/** Apply migrations to the test database before e2e tests run. */
export default function setup(): void {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: process.env,
  });
}
