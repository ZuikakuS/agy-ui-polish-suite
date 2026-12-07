#!/usr/bin/env node
// Real-directory local installer for agy-approval-zh.
// Copies files cleanly into ~/.gemini/config/plugins/agy-approval-zh
// (Windows Antigravity skips symlinks/junctions, so real files are always copied).

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, PLUGIN_VERSION, SIDECAR_ID, SIDECAR_URI } from '../src/shared/schema.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const PLUGINS_DIR = join(
  process.env.ANTIGRAVITY_CONFIG_DIR ? resolve(process.env.ANTIGRAVITY_CONFIG_DIR) : join(homedir(), '.gemini', 'config'),
  'plugins',
);
const TARGET_DIR = join(PLUGINS_DIR, PLUGIN_ID);
const DATA_DIR = join(homedir(), '.gemini', 'antigravity', 'sidecar_data', PLUGIN_ID, SIDECAR_ID, 'data');

const INCLUDE_PATHS = [
  'plugin.json',
  'package.json',
  'README.md',
  'assets',
  'rules',
  'skills',
  'src',
  'sidecars',
];

function requestShutdownRunningSidecar() {
  const infoPath = join(DATA_DIR, 'server_info.json');
  if (!existsSync(infoPath)) return Promise.resolve(false);
  let info;
  try {
    info = JSON.parse(readFileSync(infoPath, 'utf8'));
  } catch {
    return Promise.resolve(false);
  }
  if (!info?.port || !info?.token) return Promise.resolve(false);

  return new Promise((resolveReq) => {
    const req = httpRequest(
      {
        hostname: '127.0.0.1',
        port: Number(info.port),
        path: '/api/shutdown',
        method: 'POST',
        headers: {
          Host: `127.0.0.1:${info.port}`,
          'X-Sidecar-Token': info.token,
          'Content-Type': 'application/json',
        },
        timeout: 1500,
      },
      (res) => {
        res.resume();
        resolveReq(res.statusCode === 200);
      },
    );
    req.on('error', () => resolveReq(false));
    req.on('timeout', () => {
      req.destroy();
      resolveReq(false);
    });
    req.end('{}');
  });
}

const isUninstall = process.argv.includes('--uninstall');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (isUninstall) {
  const stopped = await requestShutdownRunningSidecar();
  if (stopped) await sleep(350);
  if (existsSync(TARGET_DIR)) {
    rmSync(TARGET_DIR, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
    console.log(`[uninstall] Removed ${TARGET_DIR}`);
  } else {
    console.log(`[uninstall] Not installed at ${TARGET_DIR}`);
  }
  process.exit(0);
}

const stopped = await requestShutdownRunningSidecar();
if (stopped) await sleep(350);
mkdirSync(PLUGINS_DIR, { recursive: true });
mkdirSync(TARGET_DIR, { recursive: true });

for (const rel of INCLUDE_PATHS) {
  const src = join(REPO_ROOT, rel);
  if (!existsSync(src)) continue;
  const dst = join(TARGET_DIR, rel);
  cpSync(src, dst, { recursive: true, force: true });
}

console.log(`[install] Installed ${PLUGIN_ID} v${PLUGIN_VERSION} -> ${TARGET_DIR}`);
console.log(`[install] Open Antigravity Customizations to verify it is enabled, or open: ${SIDECAR_URI}`);
