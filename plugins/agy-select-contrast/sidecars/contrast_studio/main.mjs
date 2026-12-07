#!/usr/bin/env node
// Standalone Sidecar backend for agy-select-contrast (v1.0.0).
// - Zero npm dependencies, zero app.asar modifications, zero agent token overhead.
// - Pushes high-specificity selection contrast styles into Antigravity via Zero-Enable Ephemeral CDP.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  CUSTOMIZATION_URI,
  DEFAULT_CONFIG,
  PLUGIN_ID,
  PLUGIN_VERSION,
  PRESETS,
  PRESET_IDS,
  SIDECAR_URI,
  applyPresetPatch,
  buildContrastCss,
  sanitizeConfig,
} from '../../src/shared/schema.mjs';
import {
  evaluateTargetEphemeral,
  listCdpTargets,
  resolveActiveCdpEndpoint,
  selectHubTargets,
} from './cdp-bridge.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, '..', '..');
const INDEX_HTML_PATH = join(__dirname, 'index.html');
const INJECT_JS_PATH = join(PLUGIN_ROOT, 'src', 'host', 'contrast-inject.js');

function resolveDataDir(override = '') {
  if (override) return resolve(override);
  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    return resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
  }
  return join(homedir(), '.gemini', 'antigravity', 'sidecar_data', PLUGIN_ID, 'contrast_studio', 'data');
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function writeJsonAtomic(filePath, obj, mode = 0o600) {
  const tmp = `${filePath}.tmp.${process.pid}.${randomBytes(4).toString('hex')}`;
  writeFileSync(tmp, `${JSON.stringify(obj, null, 2)}\n`, { encoding: 'utf8', mode });
  renameSync(tmp, filePath);
}

function safeJsonLiteral(value) {
  return JSON.stringify(value).replace(/[\u2028\u2029<]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function tokenMatches(expected, provided) {
  const a = Buffer.from(String(expected || ''), 'utf8');
  const b = Buffer.from(String(provided || ''), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isLoopbackHostHeader(hostHeader = '') {
  const h = String(hostHeader || '').trim().toLowerCase();
  if (!h) return false;
  return (
    h === 'localhost' ||
    h.startsWith('localhost:') ||
    h === '127.0.0.1' ||
    h.startsWith('127.0.0.1:') ||
    h === '[::1]' ||
    h.startsWith('[::1]:')
  );
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolvePromise({});
      try {
        resolvePromise(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

export async function createContrastStudioServer(options = {}) {
  const dataDir = resolveDataDir(options.dataDir || '');
  mkdirSync(dataDir, { recursive: true });
  const configPath = join(dataDir, 'config.json');
  const serverInfoPath = join(dataDir, 'server_info.json');

  const loadConfig = () => {
    try {
      if (existsSync(configPath)) {
        const raw = JSON.parse(readFileSync(configPath, 'utf8'));
        return sanitizeConfig(raw);
      }
    } catch {
      /* fallback to defaults */
    }
    return sanitizeConfig(DEFAULT_CONFIG);
  };

  let config = loadConfig();
  const saveConfig = (next) => {
    config = sanitizeConfig(next, config);
    try {
      writeJsonAtomic(configPath, config, 0o600);
    } catch {
      /* ignore write errors in read-only tests */
    }
    return config;
  };

  const envPort = parseInt(
    process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ||
      process.env.ANTIGRAVITY_SIDECAR_PORT ||
      process.env.PORT ||
      '',
    10,
  );
  const listenPort = options.port !== undefined ? Number(options.port) : Number.isFinite(envPort) ? envPort : 0;

  const envAuthToken = String(
    process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ||
      process.env.ANTIGRAVITY_SIDECAR_AUTH_TOKEN ||
      process.env.ANTIGRAVITY_SIDECAR_WEB_TOKEN ||
      '',
  ).trim();
  const authToken = String(options.token || envAuthToken || randomBytes(24).toString('hex'));

  let cachedInjectScript = '';
  const getInjectScript = () => {
    if (!cachedInjectScript) {
      cachedInjectScript = readFileSync(INJECT_JS_PATH, 'utf8');
    }
    return cachedInjectScript;
  };

  const cdpState = {
    reachable: false,
    port: config.cdpPort,
    targetCount: 0,
    lastPushAt: 0,
    lastError: '',
    hostStatus: null,
  };

  const pushToHost = async ({ stripOnly = false } = {}) => {
    if (options.disableCdp) {
      return { ok: false, skipped: true, reason: 'cdp_disabled_in_options' };
    }
    const ep = await resolveActiveCdpEndpoint(config.cdpPort);
    if (!ep.ok) {
      cdpState.reachable = false;
      cdpState.port = ep.port;
      cdpState.targetCount = 0;
      cdpState.lastError = ep.error || 'CDP unreachable';
      return { ok: false, cdp: { ...cdpState } };
    }

    let targets = [];
    try {
      const all = await listCdpTargets(ep.port, ep.host);
      targets = selectHubTargets(all);
    } catch (err) {
      cdpState.reachable = false;
      cdpState.lastError = err?.message || 'Failed to list CDP targets';
      return { ok: false, cdp: { ...cdpState } };
    }

    cdpState.reachable = true;
    cdpState.port = ep.port;
    cdpState.targetCount = targets.length;
    if (targets.length === 0) {
      cdpState.lastError = 'No Antigravity page target found';
      return { ok: false, cdp: { ...cdpState } };
    }

    const payload = {
      enabled: stripOnly ? false : Boolean(config.enabled),
      cssText: stripOnly ? '' : buildContrastCss(config),
    };
    const injectSrc = getInjectScript();
    const expr = stripOnly
      ? `(function(){try{if(window.__agySelectContrast&&typeof window.__agySelectContrast.destroy==='function'){return window.__agySelectContrast.destroy();}var s=document.getElementById('agy-select-contrast-css');if(s&&s.parentNode)s.parentNode.removeChild(s);document.documentElement.removeAttribute('data-agy-sc-enabled');return{destroyed:true};}catch(e){return{error:String(e)};}})()`
      : `(function(){try{var p=${safeJsonLiteral(payload)};window.__AGY_SC_BOOT_PAYLOAD__=p;if(window.__agySelectContrast&&window.__agySelectContrast.version===${JSON.stringify(PLUGIN_VERSION)}){return window.__agySelectContrast.applyPayload(p);}return (function(){${injectSrc}})();}catch(e){return{error:String(e)};}})()`;

    let lastStatus = null;
    let okCount = 0;
    let lastErr = '';
    for (const t of targets) {
      try {
        const res = await evaluateTargetEphemeral(t.webSocketDebuggerUrl, expr, 4500);
        if (res && !res.error) {
          okCount += 1;
          lastStatus = res;
        } else if (res?.error) {
          lastErr = res.error;
        }
      } catch (err) {
        lastErr = err?.message || String(err);
      }
    }

    cdpState.lastPushAt = Date.now();
    cdpState.lastError = okCount > 0 ? '' : lastErr;
    cdpState.hostStatus = lastStatus;
    return { ok: okCount > 0, pushedTargets: okCount, cdp: { ...cdpState } };
  };

  const inspectHostOptions = async () => {
    if (options.disableCdp) {
      return { ok: false, error: 'CDP disabled' };
    }
    const ep = await resolveActiveCdpEndpoint(config.cdpPort);
    if (!ep.ok) {
      return { ok: false, error: `無法連線至 CDP 連接埠 ${ep.port}，請確認 Antigravity 已帶 --remote-debugging-port 啟動` };
    }
    const all = await listCdpTargets(ep.port, ep.host);
    const targets = selectHubTargets(all);
    if (targets.length === 0) {
      return { ok: false, error: '找不到 Antigravity 主視窗目標' };
    }

    // Ensure injector exists before inspecting
    await pushToHost();
    const expr = `(function(){return window.__agySelectContrast&&typeof window.__agySelectContrast.inspect==='function'?window.__agySelectContrast.inspect():{ok:false,error:'injector_not_mounted'};})()`;
    for (const t of targets) {
      try {
        const res = await evaluateTargetEphemeral(t.webSocketDebuggerUrl, expr, 4000);
        if (res && res.ok) return res;
      } catch {
        /* try next target */
      }
    }
    return { ok: false, error: '宿主視窗檢視失敗' };
  };

  const renderIndexHtml = () => {
    const raw = readFileSync(INDEX_HTML_PATH, 'utf8');
    const bootScript = `<script>window.__SIDECAR_BOOT__=${safeJsonLiteral({
      token: authToken,
      pluginId: PLUGIN_ID,
      version: PLUGIN_VERSION,
      sidecarUri: SIDECAR_URI,
      customizationUri: CUSTOMIZATION_URI,
    })};</script>`;
    return raw.replace('<!-- __SIDECAR_BOOT__ -->', bootScript);
  };

  const isAuthorized = (req, urlObj) => {
    const hdr = req.headers['x-sidecar-token'];
    const q = urlObj.searchParams.get('token');
    return tokenMatches(authToken, hdr) || tokenMatches(authToken, q);
  };

  const server = createServer(async (req, res) => {
    try {
      if (!isLoopbackHostHeader(req.headers.host)) {
        sendJson(res, 403, { ok: false, error: 'Forbidden host' });
        return;
      }

      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      const path = urlObj.pathname;
      const method = String(req.method || 'GET').toUpperCase();

      if (method === 'GET' && (path === '/' || path === '/index.html')) {
        const html = renderIndexHtml();
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(html);
        return;
      }

      if (method === 'GET' && path === '/api/healthz') {
        sendJson(res, 200, { ok: true, plugin: PLUGIN_ID, version: PLUGIN_VERSION, pid: process.pid });
        return;
      }

      if (method === 'GET' && path === '/api/status') {
        sendJson(res, 200, {
          ok: true,
          plugin: PLUGIN_ID,
          version: PLUGIN_VERSION,
          pid: process.pid,
          config,
          presets: PRESETS,
          presetIds: PRESET_IDS,
          cssPreview: buildContrastCss(config),
          cdp: { ...cdpState },
        });
        return;
      }

      // Mutating routes require X-Sidecar-Token
      if (!isAuthorized(req, urlObj)) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        return;
      }

      if (method === 'POST' && path === '/api/config') {
        const body = await readJsonBody(req);
        saveConfig({ ...config, ...body });
        const push = await pushToHost();
        sendJson(res, 200, {
          ok: true,
          config,
          cssPreview: buildContrastCss(config),
          push,
          cdp: { ...cdpState },
        });
        return;
      }

      if (method === 'POST' && path === '/api/preset') {
        const body = await readJsonBody(req);
        const presetId = String(body.preset || '').trim();
        if (!PRESET_IDS.includes(presetId)) {
          sendJson(res, 400, { ok: false, error: `Unknown preset: ${presetId}` });
          return;
        }
        saveConfig(applyPresetPatch(config, presetId));
        const push = await pushToHost();
        sendJson(res, 200, {
          ok: true,
          config,
          cssPreview: buildContrastCss(config),
          push,
          cdp: { ...cdpState },
        });
        return;
      }

      if (method === 'POST' && path === '/api/push') {
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/inspect') {
        const report = await inspectHostOptions();
        sendJson(res, 200, report);
        return;
      }

      if (method === 'POST' && path === '/api/strip') {
        saveConfig({ ...config, enabled: false });
        const push = await pushToHost({ stripOnly: true });
        sendJson(res, 200, { ok: true, config, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/shutdown') {
        sendJson(res, 200, { ok: true, shuttingDown: true });
        setTimeout(() => {
          void close({ stripHost: false }).finally(() => {
            if (options.exitOnShutdown !== false) process.exit(0);
          });
        }, 40);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || String(err) });
    }
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(listenPort, '127.0.0.1', () => {
      server.off('error', rejectListen);
      resolveListen();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
  const origin = `http://127.0.0.1:${actualPort}`;

  try {
    writeJsonAtomic(
      serverInfoPath,
      {
        plugin: PLUGIN_ID,
        version: PLUGIN_VERSION,
        pid: process.pid,
        port: actualPort,
        origin,
        token: authToken,
        startedAt: new Date().toISOString(),
      },
      0o600,
    );
  } catch {
    /* ignore */
  }

  let syncTimer = null;
  if (!options.disableCdp) {
    // Initial gentle boot attach after 1.2s + periodic self-heal reconcile every 15s
    const bootTimer = setTimeout(() => {
      void pushToHost().catch(() => {});
    }, 1200);
    bootTimer.unref?.();

    syncTimer = setInterval(() => {
      if (config.enabled) {
        void pushToHost().catch(() => {});
      }
    }, 15000);
    syncTimer.unref?.();
  }

  let closed = false;
  const close = async ({ stripHost = false } = {}) => {
    if (closed) return;
    closed = true;
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    if (stripHost && !options.disableCdp) {
      try {
        await pushToHost({ stripOnly: true });
      } catch {
        /* ignore */
      }
    }
    try {
      if (existsSync(serverInfoPath)) {
        const info = JSON.parse(readFileSync(serverInfoPath, 'utf8'));
        if (Number(info?.pid) === process.pid) rmSync(serverInfoPath, { force: true });
      }
    } catch {
      /* ignore */
    }
    await new Promise((r) => server.close(() => r()));
  };

  return { server, port: actualPort, origin, token: authToken, close, getConfig: () => config, pushToHost };
}

function isMainEntry() {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isMainEntry()) {
  const instance = await createContrastStudioServer();
  console.log(`[contrast_studio] listening on ${instance.origin} (pid=${process.pid})`);

  const initialPpid = Number(process.ppid);
  const managed = Boolean(
    process.env.ANTIGRAVITY_SIDECAR_WEB_PORT ||
      process.env.ANTIGRAVITY_SIDECAR_PORT ||
      process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR,
  );
  let orphanTimer = null;
  if (managed && Number.isInteger(initialPpid) && initialPpid > 1 && isPidAlive(initialPpid)) {
    orphanTimer = setInterval(() => {
      if (process.ppid !== initialPpid || !isPidAlive(initialPpid)) {
        clearInterval(orphanTimer);
        void instance.close({ stripHost: false }).finally(() => process.exit(0));
      }
    }, 5000);
    orphanTimer.unref?.();
  }

  const onSignal = () => {
    if (orphanTimer) clearInterval(orphanTimer);
    void instance.close({ stripHost: false }).finally(() => process.exit(0));
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
}
