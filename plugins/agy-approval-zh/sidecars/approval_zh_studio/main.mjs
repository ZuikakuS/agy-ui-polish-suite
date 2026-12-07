#!/usr/bin/env node
// Standalone Sidecar backend for agy-approval-zh (v1.0.0).
// - Zero npm dependencies, zero app.asar modifications, React-safe bilingual overlay.
// - Pushes offline static dictionary + high-risk keyword badges via Zero-Enable Ephemeral CDP.
// - Optionally polls pending English risk warnings for async translation when dynamic provider != 'off'.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  BUILTIN_OPTION_RULES,
  BUILTIN_TITLE_RULES,
  RISK_RULES,
  getSerializableRulesPayload,
  sanitizeCustomDictionary,
} from '../../src/shared/dictionary.mjs';
import {
  CUSTOMIZATION_URI,
  DEFAULT_CONFIG,
  PLUGIN_ID,
  PLUGIN_VERSION,
  PROVIDER_IDS,
  SIDECAR_ID,
  SIDECAR_URI,
  STYLE_PRESETS,
  STYLE_PRESET_IDS,
  applyStylePresetPatch,
  buildApprovalZhCss,
  redactConfigForUi,
  sanitizeConfig,
} from '../../src/shared/schema.mjs';
import {
  evaluateTargetEphemeral,
  listCdpTargets,
  resolveActiveCdpEndpoint,
  selectHubTargets,
} from './cdp-bridge.mjs';
import { TranslationCache, translateRiskText } from './translator.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, '..', '..');
const INDEX_HTML_PATH = join(__dirname, 'index.html');
const INJECT_JS_PATH = join(PLUGIN_ROOT, 'src', 'host', 'approval-zh-inject.js');

function resolveDataDir(override = '') {
  if (override) return resolve(override);
  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    return resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
  }
  return join(homedir(), '.gemini', 'antigravity', 'sidecar_data', PLUGIN_ID, SIDECAR_ID, 'data');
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

export async function createApprovalZhStudioServer(options = {}) {
  const dataDir = resolveDataDir(options.dataDir || '');
  mkdirSync(dataDir, { recursive: true });
  const configPath = join(dataDir, 'config.json');
  const serverInfoPath = join(dataDir, 'server_info.json');
  const cachePath = join(dataDir, 'translation-cache.json');

  const translationCache = new TranslationCache(cachePath, 500);
  const recentTranslations = [];
  const pushHistory = (entry) => {
    recentTranslations.unshift({ ...entry, at: new Date().toISOString() });
    if (recentTranslations.length > 20) recentTranslations.length = 20;
  };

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

  const buildHostPayload = (stripOnly = false) => ({
    enabled: stripOnly ? false : Boolean(config.enabled),
    cssText: stripOnly ? '' : buildApprovalZhCss(config),
    compactCommand: Boolean(config.compactCommand),
    showRiskBadges: Boolean(config.showRiskBadges),
    dynamicEnabled: !stripOnly && config.dynamicTranslate.provider !== 'off',
    rules: getSerializableRulesPayload(config),
  });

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
      ? `(function(){try{if(window.__agyApprovalZh&&typeof window.__agyApprovalZh.destroy==='function'){return window.__agyApprovalZh.destroy();}var s=document.getElementById('agy-approval-zh-css');if(s&&s.parentNode)s.parentNode.removeChild(s);document.documentElement.removeAttribute('data-agy-azh-enabled');return{destroyed:true};}catch(e){return{error:String(e)};}})()`
      : `(function(){try{var p=${safeJsonLiteral(payload)};window.__AGY_AZH_BOOT_PAYLOAD__=p;if(window.__agyApprovalZh&&window.__agyApprovalZh.version===${JSON.stringify(PLUGIN_VERSION)}){return window.__agyApprovalZh.applyPayload(p);}return (function(){${injectSrc}})();}catch(e){return{error:String(e)};}})()`;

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

  let pollingBusy = false;
  const pollPendingTranslations = async () => {
    if (pollingBusy || options.disableCdp || !config.enabled || config.dynamicTranslate.provider === 'off') {
      return;
    }
    pollingBusy = true;
    try {
      const ep = await resolveActiveCdpEndpoint(config.cdpPort);
      if (!ep.ok) return;
      const targets = selectHubTargets(await listCdpTargets(ep.port, ep.host));
      if (targets.length === 0) return;

      for (const t of targets) {
        let pending = [];
        try {
          const res = await evaluateTargetEphemeral(
            t.webSocketDebuggerUrl,
            `(function(){return window.__agyApprovalZh&&typeof window.__agyApprovalZh.drainPending==='function'?window.__agyApprovalZh.drainPending():[];})()`,
            2500,
          );
          if (Array.isArray(res)) pending = res;
        } catch {
          continue;
        }
        if (pending.length === 0) continue;

        const outMap = {};
        for (const item of pending) {
          if (!item || !item.hash || !item.text) continue;
          const cached = translationCache.get(item.text);
          if (cached) {
            outMap[item.hash] = cached.zh;
            pushHistory({ english: item.text, zh: cached.zh, provider: `${cached.provider} (cache)` });
            continue;
          }
          const res = await translateRiskText(item.text, config.dynamicTranslate, {
            fetchImpl: options.fetchImpl || globalThis.fetch,
          });
          if (res.ok && res.zh) {
            translationCache.set(item.text, res.zh, res.provider);
            outMap[item.hash] = res.zh;
            pushHistory({ english: item.text, zh: res.zh, provider: res.provider });
          } else {
            outMap[item.hash] = `（動態翻譯失敗：${res.error || res.reason || '未知錯誤'}）`;
          }
        }

        if (Object.keys(outMap).length > 0) {
          const applyExpr = `(function(){try{return window.__agyApprovalZh?window.__agyApprovalZh.applyTranslations(${safeJsonLiteral(outMap)}):null;}catch(e){return{error:String(e)};}})()`;
          try {
            await evaluateTargetEphemeral(t.webSocketDebuggerUrl, applyExpr, 3500);
          } catch {
            /* ignore */
          }
        }
      }
    } finally {
      pollingBusy = false;
    }
  };

  const inspectHostDialogs = async () => {
    if (options.disableCdp) return { ok: false, error: 'CDP disabled' };
    const ep = await resolveActiveCdpEndpoint(config.cdpPort);
    if (!ep.ok) {
      return { ok: false, error: `無法連線至 CDP 連接埠 ${ep.port}，請確認 Antigravity 已帶 --remote-debugging-port 啟動` };
    }
    const targets = selectHubTargets(await listCdpTargets(ep.port, ep.host));
    if (targets.length === 0) return { ok: false, error: '找不到 Antigravity 主視窗目標' };

    await pushToHost();
    const expr = `(function(){return window.__agyApprovalZh&&typeof window.__agyApprovalZh.inspect==='function'?window.__agyApprovalZh.inspect():{ok:false,error:'injector_not_mounted'};})()`;
    for (const t of targets) {
      try {
        const res = await evaluateTargetEphemeral(t.webSocketDebuggerUrl, expr, 4000);
        if (res && res.ok) return res;
      } catch {
        /* try next */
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
          config: redactConfigForUi(config),
          stylePresets: STYLE_PRESETS,
          stylePresetIds: STYLE_PRESET_IDS,
          providers: PROVIDER_IDS,
          builtinCounts: {
            titleRules: BUILTIN_TITLE_RULES.length,
            optionRules: BUILTIN_OPTION_RULES.length,
            riskRules: RISK_RULES.length,
          },
          cacheSize: translationCache.size(),
          recentTranslations,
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
        const merged = { ...config, ...body };
        if (body.dynamicTranslate && typeof body.dynamicTranslate === 'object') {
          const nextDyn = { ...config.dynamicTranslate, ...body.dynamicTranslate };
          // Keep stored API key if UI submitted masked placeholder or omitted it
          if (
            typeof body.dynamicTranslate.geminiApiKey === 'string' &&
            body.dynamicTranslate.geminiApiKey.startsWith('••••')
          ) {
            nextDyn.geminiApiKey = config.dynamicTranslate.geminiApiKey;
          }
          if (body.clearGeminiApiKey === true) {
            nextDyn.geminiApiKey = '';
          }
          merged.dynamicTranslate = nextDyn;
        }
        saveConfig(merged);
        const push = await pushToHost();
        sendJson(res, 200, {
          ok: true,
          config: redactConfigForUi(config),
          push,
          cdp: { ...cdpState },
        });
        return;
      }

      if (method === 'POST' && path === '/api/preset') {
        const body = await readJsonBody(req);
        const presetId = String(body.preset || '').trim();
        if (!STYLE_PRESET_IDS.includes(presetId)) {
          sendJson(res, 400, { ok: false, error: `Unknown preset: ${presetId}` });
          return;
        }
        saveConfig(applyStylePresetPatch(config, presetId));
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, config: redactConfigForUi(config), push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/dictionary') {
        const body = await readJsonBody(req);
        const action = String(body.action || 'add');
        let list = [...config.customDictionary];
        if (action === 'add') {
          const entry = {
            id: `u_${Date.now().toString(36)}_${randomBytes(2).toString('hex')}`,
            match: String(body.match || '').trim(),
            replacement: String(body.replacement || '').trim(),
            isRegex: Boolean(body.isRegex),
            scope: body.scope === 'title' || body.scope === 'option' ? body.scope : 'all',
            enabled: true,
          };
          if (!entry.match || !entry.replacement) {
            sendJson(res, 400, { ok: false, error: 'match 與 replacement 皆為必填' });
            return;
          }
          if (entry.isRegex) {
            try {
              new RegExp(entry.match, 'i');
            } catch (err) {
              sendJson(res, 400, { ok: false, error: `Regex 語法錯誤：${err.message}` });
              return;
            }
          }
          list = sanitizeCustomDictionary([entry, ...list]);
        } else if (action === 'delete') {
          const id = String(body.id || '');
          list = list.filter((x) => x.id !== id);
        } else if (action === 'toggle') {
          const id = String(body.id || '');
          list = list.map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x));
        } else {
          sendJson(res, 400, { ok: false, error: `Unknown action: ${action}` });
          return;
        }
        saveConfig({ ...config, customDictionary: list });
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, config: redactConfigForUi(config), push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/translate/test') {
        const body = await readJsonBody(req);
        const sample =
          String(body.text || '').trim() ||
          'The script bulk-moves pre-existing user files outside any workspace and calls shutil.rmtree.';
        const testDyn = body.dynamicTranslate
          ? {
              ...config.dynamicTranslate,
              ...body.dynamicTranslate,
              geminiApiKey:
                typeof body.dynamicTranslate.geminiApiKey === 'string' &&
                body.dynamicTranslate.geminiApiKey.startsWith('••••')
                  ? config.dynamicTranslate.geminiApiKey
                  : body.dynamicTranslate.geminiApiKey ?? config.dynamicTranslate.geminiApiKey,
            }
          : config.dynamicTranslate;
        const result = await translateRiskText(sample, testDyn, {
          fetchImpl: options.fetchImpl || globalThis.fetch,
        });
        sendJson(res, 200, { ok: Boolean(result.ok), sample, ...result });
        return;
      }

      if (method === 'POST' && path === '/api/cache/clear') {
        translationCache.clear();
        recentTranslations.length = 0;
        sendJson(res, 200, { ok: true, cacheSize: 0 });
        return;
      }

      if (method === 'POST' && path === '/api/push') {
        const push = await pushToHost();
        sendJson(res, 200, { ok: true, push, cdp: { ...cdpState } });
        return;
      }

      if (method === 'POST' && path === '/api/inspect') {
        const report = await inspectHostDialogs();
        sendJson(res, 200, report);
        return;
      }

      if (method === 'POST' && path === '/api/strip') {
        saveConfig({ ...config, enabled: false });
        const push = await pushToHost({ stripOnly: true });
        sendJson(res, 200, { ok: true, config: redactConfigForUi(config), push, cdp: { ...cdpState } });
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
  let pollTimer = null;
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

    pollTimer = setInterval(() => {
      if (config.enabled && config.dynamicTranslate.provider !== 'off') {
        void pollPendingTranslations().catch(() => {});
      }
    }, Math.max(500, config.dynamicTranslate.pollIntervalMs || 1000));
    pollTimer.unref?.();
  }

  let closed = false;
  const close = async ({ stripHost = false } = {}) => {
    if (closed) return;
    closed = true;
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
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

  return {
    server,
    port: actualPort,
    origin,
    token: authToken,
    close,
    getConfig: () => config,
    pushToHost,
    translationCache,
  };
}

function isMainEntry() {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isMainEntry()) {
  const instance = await createApprovalZhStudioServer();
  console.log(`[approval_zh_studio] listening on ${instance.origin} (pid=${process.pid})`);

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
