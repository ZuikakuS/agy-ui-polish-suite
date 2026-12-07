#!/usr/bin/env node
// Standalone Sidecar backend for agy-sidebar-craft (v1.0.0).
// - Zero npm dependencies, zero app.asar modifications, zero agent token overhead.
// - Pushes chromatic sidebar polish and per-project color tokens via Zero-Enable Ephemeral CDP.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  CUSTOMIZATION_URI,
  DEFAULT_CONFIG,
  DENSITY_IDS,
  PALETTES,
  PALETTE_IDS,
  PLUGIN_ID,
  PLUGIN_VERSION,
  SIDECAR_URI,
  STYLE_PRESETS,
  STYLE_PRESET_IDS,
  applyStylePreset,
  buildSidebarCss,
  cleanHexColor,
  migrateConfig,
  normalizeProjectKey,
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
const INJECT_JS_PATH = join(PLUGIN_ROOT, 'src', 'host', 'sidebar-inject.js');

function resolveDataDir(override = '') {
  if (override) return resolve(override);
  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    return resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
  }
  return join(homedir(), '.gemini', 'antigravity', 'sidecar_data', PLUGIN_ID, 'sidebar_studio', 'data');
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

export async function createSidebarStudioServer(options = {}) {
  const dataDir = resolveDataDir(options.dataDir || '');
  mkdirSync(dataDir, { recursive: true });
  const configPath = join(dataDir, 'config.json');
  const serverInfoPath = join(dataDir, 'server_info.json');

  const loadConfig = () => {
    try {
      if (existsSync(configPath)) {
        const raw = JSON.parse(readFileSync(configPath, 'utf8'));
        const migrated = migrateConfig(raw);
        if (Number(raw?.schemaVersion || 1) < migrated.schemaVersion) {
          try {
            writeJsonAtomic(configPath, migrated, 0o600);
          } catch {
            /* ignore */
          }
        }
        return migrated;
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

  const buildHostPayload = (stripOnly = false) => {
    const palette = PALETTES[config.paletteId] || PALETTES['laser-prism'];
    return {
      enabled: stripOnly ? false : Boolean(config.enabled),
      cssText: stripOnly ? '' : buildSidebarCss(config),
      stylePreset: config.stylePreset,
      density: config.density,
      paletteColors: [...palette.colors],
      projectColors: { ...config.projectColors },
    };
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

    const payload = buildHostPayload(stripOnly);
    const injectSrc = getInjectScript();
    const expr = stripOnly
      ? `(function(){try{if(window.__agySidebarCraft&&typeof window.__agySidebarCraft.destroy==='function'){return window.__agySidebarCraft.destroy();}var s=document.getElementById('agy-sidebar-craft-css');if(s&&s.parentNode)s.parentNode.removeChild(s);document.documentElement.removeAttribute('data-agy-sb-enabled');return{destroyed:true};}catch(e){return{error:String(e)};}})()`
      : `(function(){try{var p=${safeJsonLiteral(payload)};window.__AGY_SB_BOOT_PAYLOAD__=p;if(window.__agySidebarCraft&&window.__agySidebarCraft.version===${JSON.stringify(PLUGIN_VERSION)}){return window.__agySidebarCraft.applyPayload(p);}return (function(){${injectSrc}})();}catch(e){return{error:String(e)};}})()`;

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

  const inspectHostSidebar = async () => {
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

    await pushToHost();
    const expr = `(function(){return window.__agySidebarCraft&&typeof window.__agySidebarCraft.inspect==='function'?window.__agySidebarCraft.inspect():{ok:false,error:'injector_not_mounted'};})()`;
    for (const t of targets) {
      try {
        const res = await evaluateTargetEphemeral(t.webSocketDebuggerUrl, expr, 4000);
        if (res && res.ok) {
          if (cdpState.hostStatus && Array.isArray(res.discoveredProjects)) {
            cdpState.hostStatus.discoveredProjects = res.discoveredProjects;
          }
          return res;
        }
      } catch {
        /* try next target */
      }
    }
    return { ok: false, error: '宿主側邊欄檢視失敗' };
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
          stylePresets: STYLE_PRESETS,
          stylePresetIds: STYLE_PRESET_IDS,
          palettes: PALETTES,
          paletteIds: PALETTE_IDS,
          densityIds: DENSITY_IDS,
          cdp: { ...cdpState },
        });
        return;
      }

      if (!isAuthorized(req, urlObj)) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        return;
      }

      if (method === 'POST' && path === '/api/config') {
        const body = await readJsonBody(req);
        saveConfig({ ...config, ...body });
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, config, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/preset') {
        const body = await readJsonBody(req);
        const presetId = String(body.preset || '').trim();
        if (!STYLE_PRESET_IDS.includes(presetId)) {
          sendJson(res, 400, { ok: false, error: `Unknown preset: ${presetId}` });
          return;
        }
        saveConfig(applyStylePreset(config, presetId));
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, config, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/project-color') {
        const body = await readJsonBody(req);
        const project = normalizeProjectKey(body.project || '');
        if (!project) {
          sendJson(res, 400, { ok: false, error: 'Project name is required' });
          return;
        }
        const nextColors = { ...config.projectColors };
        if (body.color === null || body.color === '' || body.reset === true) {
          delete nextColors[project];
        } else {
          const hex = cleanHexColor(String(body.color || ''), '');
          if (!hex) {
            sendJson(res, 400, { ok: false, error: 'Invalid hex color' });
            return;
          }
          nextColors[project] = hex;
        }
        saveConfig({ ...config, projectColors: nextColors });
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, config, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/push') {
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/inspect') {
        const report = await inspectHostSidebar();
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
  const instance = await createSidebarStudioServer();
  console.log(`[sidebar_studio] listening on ${instance.origin} (pid=${process.pid})`);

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
