import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(root, 'apps', 'app');

// Locate hoisted or bun-isolated @expo/config-plugins so react-native-libsodium plugin resolves cleanly
const extraNodePaths = [];
const bunStore = path.join(root, 'node_modules', '.bun');
if (fs.existsSync(bunStore)) {
  for (const entry of fs.readdirSync(bunStore)) {
    if (entry.startsWith('@expo+config-plugins@')) {
      extraNodePaths.push(path.join(bunStore, entry, 'node_modules'));
    }
  }
}

const env = {
  ...process.env,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? '',
  NODE_PATH: [process.env.NODE_PATH, ...extraNodePaths].filter(Boolean).join(path.delimiter),
};

const expoBin = path.join(appDir, 'node_modules', '.bin', 'expo');
const cmd = fs.existsSync(expoBin) ? expoBin : 'npx';
const args = fs.existsSync(expoBin)
  ? ['export', '--platform', 'web', '--output-dir', 'dist', '--clear']
  : ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--clear'];

const contractsDir = path.join(root, 'packages', 'contracts');
console.log('[limy] Building @limy/contracts...');
execFileSync('npm', ['run', 'build'], { cwd: contractsDir, env, stdio: 'inherit' });

const webCacheDir = path.join(appDir, '.expo', 'web', 'cache');
if (fs.existsSync(webCacheDir)) {
  fs.rmSync(webCacheDir, { recursive: true, force: true });
}

console.log('[limy] Building web app bundle into apps/app/dist...');
execFileSync(cmd, args, { cwd: appDir, env, stdio: 'inherit' });
console.log('[limy] Web build complete.');
