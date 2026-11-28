#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const [platform, ...extraArgs] = process.argv.slice(2);
if (platform !== 'android' && platform !== 'ios') {
  console.error(`Usage: node scripts/run-mobile.mjs <android|ios> [mobilewright args...]`);
  process.exit(1);
}

const cliPath = path.resolve('node_modules', 'mobilewright', 'dist', 'cli.js');
const result = spawnSync(process.execPath, [cliPath, 'test', ...extraArgs], {
  stdio: 'inherit',
  env: { ...process.env, MOBILE_PLATFORM: platform },
});
process.exit(result.status ?? 1);
