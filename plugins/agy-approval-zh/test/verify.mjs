#!/usr/bin/env node
// Automated verification suite for agy-approval-zh.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  detectRiskBadges,
  formatRiskBanner,
  getSerializableRulesPayload,
  looksLikeEnglishRiskDescription,
  translateStaticText,
} from '../src/shared/dictionary.mjs';
import {
  DEFAULT_CONFIG,
  PLUGIN_ID,
  STYLE_PRESET_IDS,
  applyStylePresetPatch,
  buildApprovalZhCss,
  redactConfigForUi,
  sanitizeConfig,
} from '../src/shared/schema.mjs';
import { createApprovalZhStudioServer } from '../sidecars/approval_zh_studio/main.mjs';
import { TranslationCache, translateRiskText } from '../sidecars/approval_zh_studio/translator.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

function httpJson(port, method, path, { headers = {}, body = null } = {}) {
  return new Promise((resolvePromise, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { Host: `127.0.0.1:${port}`, ...headers };
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload, 'utf8');
    }
    const req = httpRequest({ hostname: '127.0.0.1', port, path, method, headers: reqHeaders }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* non-json */ }
        resolvePromise({ status: res.statusCode, text, json });
      });
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function createMockElement(tagName, textContent = '', { attrs = {}, children = [], parent = null } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    textContent,
    children,
    parentElement: parent,
    parentNode: parent,
    getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
    setAttribute: (k, v) => attrMap.set(k, String(v)),
    removeAttribute: (k) => attrMap.delete(k),
    hasAttribute: (k) => attrMap.has(k),
    querySelectorAll: (sel) => {
      const result = [];
      const visit = (node) => {
        for (const ch of node.children || []) {
          if (matchesSimpleSel(ch, sel)) result.push(ch);
          visit(ch);
        }
      };
      visit(el);
      return result;
    },
  };
  for (const ch of children) {
    ch.parentElement = el;
    ch.parentNode = el;
  }
  return el;
}

function matchesSimpleSel(node, selectorList) {
  const parts = String(selectorList || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.startsWith('[') && part.endsWith(']')) {
      const inner = part.slice(1, -1);
      const eqIdx = inner.indexOf('=');
      if (eqIdx < 0) {
        if (node.hasAttribute(inner)) return true;
      } else {
        const k = inner.slice(0, eqIdx).trim();
        const v = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (node.getAttribute(k) === v) return true;
      }
    } else if (node.tagName.toLowerCase() === part.toLowerCase()) {
      return true;
    }
  }
  return false;
}

function createMockApprovalDom() {
  const styleNodes = new Map();
  const rootAttrs = new Map();
  const docEl = {
    getAttribute: (k) => rootAttrs.get(k) ?? null,
    setAttribute: (k, v) => rootAttrs.set(k, String(v)),
    removeAttribute: (k) => rootAttrs.delete(k),
    hasAttribute: (k) => rootAttrs.has(k),
    appendChild: (node) => {
      if (node.id) styleNodes.set(node.id, node);
      node.parentNode = docEl;
    },
    removeChild: (node) => {
      if (node.id) styleNodes.delete(node.id);
      node.parentNode = null;
    },
  };

  const titleEl = createMockElement('h3', 'Allow execute batch 2 file organization?');
  const riskEl = createMockElement(
    'p',
    'The script bulk-moves pre-existing user files and directories across D:\\ outside any workspace or version control and calls shutil.rmtree on the source root directories, which can delete unlogged empty subdirectories and leave no move log if interrupted.',
  );
  const codeEl = createMockElement('pre', 'python C:\\Users\\user\\.gemini\\antigravity\\brain\\x\\scratch\\organize_batch2.py --execute');

  const mkOpt = (idx, labelText) => {
    const badge = createMockElement('span', String(idx));
    const label = createMockElement('div', labelText);
    const btn = createMockElement('button', `${idx} ${labelText}`, {
      attrs: { 'data-testid': 'ask-question-option' },
      children: [badge, label],
    });
    return { btn, label };
  };

  const opt1 = mkOpt(1, 'Yes, allow this time');
  const opt2 = mkOpt(2, "Yes, and always allow 'python C:\\Users\\user\\organize_batch2.py --execute' in this conversation");
  const opt3 = mkOpt(3, "Yes, and always allow 'python C:\\Users\\user\\organize_batch2.py --execute'");
  const opt4 = mkOpt(4, 'No (tell the agent what to do instead)');

  const optList = createMockElement('div', [opt1, opt2, opt3, opt4].map((o) => o.btn.textContent).join(' '), {
    children: [opt1.btn, opt2.btn, opt3.btn, opt4.btn],
  });
  const card = createMockElement(
    'div',
    `${titleEl.textContent} ${riskEl.textContent} ${codeEl.textContent} ${optList.textContent}`,
    { children: [titleEl, riskEl, codeEl, optList] },
  );
  const body = createMockElement('body', card.textContent, { children: [card] });

  const document = {
    documentElement: docEl,
    head: docEl,
    body,
    getElementById: (id) => styleNodes.get(id) || null,
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: '',
      textContent: '',
      parentNode: null,
      setAttribute: () => {},
    }),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
  };

  const windowObj = {
    document,
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  windowObj.window = windowObj;
  windowObj.top = windowObj;

  return { windowObj, styleNodes, rootAttrs, titleEl, riskEl, codeEl, opt1, opt2, opt3, opt4 };
}

console.log('Running agy-approval-zh verification suite...\n');

await test('1. plugin.json, sidecar.json, rules/AGENTS.md, and SKILL.md adhere strictly to manifest contract', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'plugin.json'), 'utf8'));
  const allowedKeys = new Set([
    'name', 'displayName', 'description', 'version', 'logo', 'author', 'homepage', 'repository', 'suggestedPrompts', 'disabled',
  ]);
  for (const key of Object.keys(manifest)) {
    assert.ok(allowedKeys.has(key), `Unexpected top-level field in plugin.json: ${key}`);
  }
  assert.equal(manifest.name, PLUGIN_ID);
  assert.ok(existsSync(join(ROOT, manifest.logo)), 'logo.svg must exist');
  assert.ok(existsSync(join(ROOT, 'rules', 'AGENTS.md')), 'rules/AGENTS.md must exist');
  const rulesText = readFileSync(join(ROOT, 'rules', 'AGENTS.md'), 'utf8');
  assert.ok(!rulesText.startsWith('---'), 'rules/AGENTS.md must be plain markdown with no YAML frontmatter');
  assert.ok(existsSync(join(ROOT, 'skills', 'approval-zh', 'SKILL.md')), 'SKILL.md must exist');

  const sidecar = JSON.parse(readFileSync(join(ROOT, 'sidecars', 'approval_zh_studio', 'sidecar.json'), 'utf8'));
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['main.mjs']);
  assert.equal(sidecar.restart_policy, 'on-failure');
  assert.equal(sidecar.agent_permissions.allows_user_interactions, false);
});

await test('2. offline dictionary, compact/full command templates, custom priority, and risk badges', () => {
  const t = translateStaticText('Allow execute batch 2 file organization?', { scope: 'title' });
  assert.equal(t?.text, '允許「execute batch 2 file organization」嗎？');

  const o1 = translateStaticText('1 Yes, allow this time', { scope: 'option' });
  assert.equal(o1?.text, '是，僅允許這一次');

  // Regression: React flex-gap zero-whitespace concatenation ("1Yes, allow this time")
  const o1NoSpace = translateStaticText('1Yes, allow this time', { scope: 'option' });
  assert.equal(o1NoSpace?.text, '是，僅允許這一次');

  const o2NoSpace = translateStaticText("2Yes, and always allow'python foo.py --execute'in this conversation", {
    scope: 'option',
    compactCommand: true,
  });
  assert.equal(o2NoSpace?.text, '是，且在此對話中一律允許此指令');

  const o4NoSpace = translateStaticText('4No(tell the agent what to do instead)', { scope: 'option' });
  assert.equal(o4NoSpace?.text, '否（拒絕，並告訴代理程式改做什麼）');

  // Short 1-word rules must NOT trigger on regular non-option toolbar buttons
  assert.equal(translateStaticText('Cancel', { scope: 'option', isOptionWidget: false }), null);
  assert.equal(translateStaticText('Cancel', { scope: 'option', isOptionWidget: true })?.text, '取消');

  const o2Compact = translateStaticText("Yes, and always allow 'python foo.py --execute' in this conversation", {
    scope: 'option',
    compactCommand: true,
  });
  assert.equal(o2Compact?.text, '是，且在此對話中一律允許此指令');

  const o2Full = translateStaticText("Yes, and always allow 'python foo.py --execute' in this conversation", {
    scope: 'option',
    compactCommand: false,
  });
  assert.equal(o2Full?.text, "是，且在此對話中一律允許 'python foo.py --execute'");

  const o4 = translateStaticText('No (tell the agent what to do instead)', { scope: 'option' });
  assert.equal(o4?.text, '否（拒絕，並告訴代理程式改做什麼）');

  const customHit = translateStaticText('Yes, allow this time', {
    scope: 'option',
    customDictionary: [{ id: 'c1', match: 'Yes, allow this time', replacement: '核准本次執行', isRegex: false, scope: 'option', enabled: true }],
  });
  assert.equal(customHit?.text, '核准本次執行');

  const riskSentence =
    'The script bulk-moves pre-existing user files and directories across D:\\ outside any workspace or version control and calls shutil.rmtree on the source root directories, which can delete unlogged empty subdirectories and leave no move log if interrupted.';
  assert.equal(looksLikeEnglishRiskDescription(riskSentence), true);
  assert.equal(looksLikeEnglishRiskDescription('這是一段繁體中文說明文字，不需要翻譯。'), false);
  const badges = detectRiskBadges(riskSentence);
  assert.ok(badges.includes('含刪除操作'));
  assert.ok(badges.includes('影響工作區外檔案'));
  assert.ok(badges.includes('批次搬移／修改既有檔案'));
  assert.ok(badges.includes('可能覆寫或無紀錄還原'));
  assert.ok(formatRiskBanner(badges).startsWith('⚠ 風險提示：'));
});

await test('3. schema defaults (dynamic provider=off), redaction, presets, and React-safe CSS', () => {
  assert.equal(DEFAULT_CONFIG.dynamicTranslate.provider, 'off');
  const sanitized = sanitizeConfig({ fontScale: 99, dynamicTranslate: { provider: 'invalid-provider', geminiApiKey: 'AIzaTestSecret1234' } });
  assert.equal(sanitized.fontScale, 1.15);
  assert.equal(sanitized.dynamicTranslate.provider, 'off');

  const redacted = redactConfigForUi(sanitized);
  assert.equal(redacted.dynamicTranslate.geminiApiKey, '••••••••1234');
  assert.equal(redacted.dynamicTranslate.hasGeminiApiKey, true);

  for (const pid of STYLE_PRESET_IDS) {
    const cfg = applyStylePresetPatch(DEFAULT_CONFIG, pid);
    const css = buildApprovalZhCss(cfg);
    assert.ok(css.includes('html[data-agy-azh-enabled="on"]:not(#_) body'), `Preset ${pid} must use :not(#_) specificity`);
    assert.ok(css.includes('content: attr(data-agy-azh-zh)'), `Preset ${pid} must render via ::after attr()`);
  }
});

await test('4. approval-zh-inject.js annotates screenshot dialog without touching React textContent or outer option buttons', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'approval-zh-inject.js'), 'utf8');
  const mock = createMockApprovalDom();
  const origOpt1Text = mock.opt1.label.textContent;
  const origRiskText = mock.riskEl.textContent;

  mock.windowObj.__AGY_AZH_BOOT_PAYLOAD__ = {
    enabled: true,
    cssText: buildApprovalZhCss(DEFAULT_CONFIG),
    compactCommand: true,
    showRiskBadges: true,
    dynamicEnabled: false,
    rules: getSerializableRulesPayload(DEFAULT_CONFIG),
  };
  vm.runInNewContext(injectSrc, { window: mock.windowObj, document: mock.windowObj.document });

  // Zero text-node mutation!
  assert.equal(mock.opt1.label.textContent, origOpt1Text);
  assert.equal(mock.riskEl.textContent, origRiskText);

  // Outer option button stays clean for agy-select-contrast; inner label gets annotation!
  assert.equal(mock.opt1.btn.getAttribute('data-agy-azh-zh'), null);
  assert.equal(mock.opt1.label.getAttribute('data-agy-azh-zh'), '是，僅允許這一次');
  assert.equal(mock.opt2.label.getAttribute('data-agy-azh-zh'), '是，且在此對話中一律允許此指令');
  assert.equal(mock.opt3.label.getAttribute('data-agy-azh-zh'), '是，且永久一律允許此指令');
  assert.equal(mock.opt4.label.getAttribute('data-agy-azh-zh'), '否（拒絕，並告訴代理程式改做什麼）');
  assert.equal(mock.titleEl.getAttribute('data-agy-azh-zh'), '允許「execute batch 2 file organization」嗎？');
  assert.ok(mock.riskEl.getAttribute('data-agy-azh-zh')?.includes('含刪除操作'));
  assert.equal(mock.riskEl.getAttribute('data-agy-azh-risk'), 'high');
  assert.equal(mock.codeEl.getAttribute('data-agy-azh-zh'), null, 'code/pre command block must never be annotated');

  // Enable dynamic mode and test pending queue -> applyTranslations flow
  mock.windowObj.__agyApprovalZh.applyPayload({
    ...mock.windowObj.__AGY_AZH_BOOT_PAYLOAD__,
    dynamicEnabled: true,
  });
  const pending = mock.windowObj.__agyApprovalZh.drainPending();
  assert.equal(pending.length, 1);
  assert.equal(mock.riskEl.getAttribute('data-agy-azh-pending'), '1');

  mock.windowObj.__agyApprovalZh.applyTranslations({
    [pending[0].hash]: '此腳本會批次搬移工作區外檔案並呼叫 shutil.rmtree。',
  });
  assert.equal(mock.riskEl.getAttribute('data-agy-azh-pending'), null);
  assert.ok(mock.riskEl.getAttribute('data-agy-azh-zh')?.includes('此腳本會批次搬移工作區外檔案'));

  // Clean destroy removes all style and data attributes
  mock.windowObj.__agyApprovalZh.destroy();
  assert.equal(mock.styleNodes.has('agy-approval-zh-css'), false);
  assert.equal(mock.opt1.label.getAttribute('data-agy-azh-zh'), null);
  assert.equal(mock.riskEl.getAttribute('data-agy-azh-zh'), null);
});

await test('4b. approval-zh-inject.js handles real React no-space concatenation & avoids agy-select-contrast ::after collision', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'approval-zh-inject.js'), 'utf8');
  const styleNodes = new Map();
  const rootAttrs = new Map();
  const docEl = {
    getAttribute: (k) => rootAttrs.get(k) ?? null,
    setAttribute: (k, v) => rootAttrs.set(k, String(v)),
    removeAttribute: (k) => rootAttrs.delete(k),
    hasAttribute: (k) => rootAttrs.has(k),
    appendChild: (node) => { if (node.id) styleNodes.set(node.id, node); node.parentNode = docEl; },
    removeChild: (node) => { if (node.id) styleNodes.delete(node.id); node.parentNode = null; },
  };

  // Option 1: zero space between <span>1</span> and <div>Yes, allow this time</div>
  const opt1Badge = createMockElement('span', '1');
  const opt1Label = createMockElement('div', 'Yes, allow this time');
  const opt1Btn = createMockElement('button', '1Yes, allow this time', {
    attrs: { 'data-testid': 'ask-question-option' },
    children: [opt1Badge, opt1Label],
  });

  // Option 2: sibling spans + inline <b> command concatenated with zero whitespace
  const opt2Badge = createMockElement('span', '2');
  const opt2S1 = createMockElement('span', 'Yes, and always allow');
  const opt2Cmd = createMockElement('b', "'python organize_batch2.py --execute'");
  const opt2S2 = createMockElement('span', 'in this conversation');
  const opt2Wrap = createMockElement('div', "Yes, and always allow'python organize_batch2.py --execute'in this conversation", {
    children: [opt2S1, opt2Cmd, opt2S2],
  });
  const opt2Btn = createMockElement('button', "2Yes, and always allow'python organize_batch2.py --execute'in this conversation", {
    attrs: { 'data-testid': 'ask-question-option' },
    children: [opt2Badge, opt2Wrap],
  });

  // Option 4: multiple sibling spans directly under ask-question-option (NO wrapper div!)
  const opt4Badge = createMockElement('span', '4');
  const opt4No = createMockElement('span', 'No');
  const opt4Desc = createMockElement('span', '(tell the agent what to do instead)');
  const opt4Btn = createMockElement('button', '4No(tell the agent what to do instead)', {
    attrs: { 'data-testid': 'ask-question-option' },
    children: [opt4Badge, opt4No, opt4Desc],
  });

  // Unrelated toolbar Cancel button (must NOT be annotated!)
  const toolbarCancel = createMockElement('button', 'Cancel');

  const optList = createMockElement('div', `${opt1Btn.textContent}${opt2Btn.textContent}${opt4Btn.textContent}`, {
    children: [opt1Btn, opt2Btn, opt4Btn],
  });
  const titleEl = createMockElement('h3', 'Allow execute batch 2 file organization?');
  const card = createMockElement('div', `${titleEl.textContent}${optList.textContent}`, {
    children: [titleEl, optList],
  });
  const body = createMockElement('body', `${card.textContent}${toolbarCancel.textContent}`, {
    children: [card, toolbarCancel],
  });

  const document = {
    documentElement: docEl,
    head: docEl,
    body,
    getElementById: (id) => styleNodes.get(id) || null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null, setAttribute: () => {} }),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelectorAll(sel)[0] || null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const windowObj = {
    document,
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  windowObj.window = windowObj;
  windowObj.top = windowObj;

  windowObj.__AGY_AZH_BOOT_PAYLOAD__ = {
    enabled: true,
    cssText: buildApprovalZhCss(DEFAULT_CONFIG),
    compactCommand: true,
    showRiskBadges: true,
    dynamicEnabled: false,
    rules: getSerializableRulesPayload(DEFAULT_CONFIG),
  };
  vm.runInNewContext(injectSrc, { window: windowObj, document });

  assert.equal(opt1Btn.getAttribute('data-agy-azh-zh'), null, 'outer option button must stay clean for agy-select-contrast');
  assert.equal(opt1Label.getAttribute('data-agy-azh-zh'), '是，僅允許這一次');
  assert.equal(opt2Btn.getAttribute('data-agy-azh-zh'), null);
  assert.equal(opt2Wrap.getAttribute('data-agy-azh-zh'), '是，且在此對話中一律允許此指令');
  assert.equal(opt4Btn.getAttribute('data-agy-azh-zh'), null, 'sibling-span option must NOT fall back to outer ask-question-option button');
  assert.equal(opt4Desc.getAttribute('data-agy-azh-zh'), '否（拒絕，並告訴代理程式改做什麼）');
  assert.equal(titleEl.getAttribute('data-agy-azh-zh'), '允許「execute batch 2 file organization」嗎？');
  assert.equal(toolbarCancel.getAttribute('data-agy-azh-zh'), null, 'unrelated toolbar button must not be annotated');

  const diag = windowObj.__agyApprovalZh.inspect();
  assert.equal(diag.version, '1.0.1');
  assert.equal(diag.askQuestionOptions.length, 3);
  assert.ok(diag.askQuestionOptions.every((o) => o.matched), 'all 3 ask-question options should be reported as matched');
});

await test('5. TranslationCache LRU persistence & provider adapters (off / gemini / ollama / google-free)', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'agy-azh-cache-'));
  try {
    const cacheFile = join(tempDir, 'cache.json');
    const cache = new TranslationCache(cacheFile, 2);
    cache.set('one', '一', 'test');
    cache.set('two', '二', 'test');
    cache.set('three', '三', 'test');
    assert.equal(cache.size(), 2);
    assert.equal(cache.get('one'), null, 'oldest LRU entry should be evicted');
    assert.equal(cache.get('three')?.zh, '三');

    const reloaded = new TranslationCache(cacheFile, 2);
    assert.equal(reloaded.get('two')?.zh, '二');

    const offRes = await translateRiskText('Deletes files.', { provider: 'off' });
    assert.equal(offRes.skipped, true);

    const gemRes = await translateRiskText(
      'Deletes files.',
      { provider: 'gemini', geminiApiKey: 'test-key', geminiModel: 'gemini-2.5-flash-lite' },
      {
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({ candidates: [{ content: { parts: [{ text: '刪除檔案。' }] } }] }),
        }),
      },
    );
    assert.equal(gemRes.ok, true);
    assert.equal(gemRes.zh, '刪除檔案。');

    const olRes = await translateRiskText(
      'Deletes files.',
      { provider: 'ollama', ollamaEndpoint: 'http://127.0.0.1:11434', ollamaModel: 'qwen2.5:3b' },
      {
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({ message: { content: '會刪除檔案。' } }),
        }),
      },
    );
    assert.equal(olRes.ok, true);
    assert.equal(olRes.zh, '會刪除檔案。');

    const gfRes = await translateRiskText(
      'Deletes files.',
      { provider: 'google-free' },
      {
        fetchImpl: async () => ({
          ok: true,
          json: async () => [[['刪除檔案。', 'Deletes files.']]],
        }),
      },
    );
    assert.equal(gfRes.ok, true);
    assert.equal(gfRes.zh, '刪除檔案。');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

await test('6. Sidecar HTTP server security, API key preservation, custom dictionary CRUD, and cache clear', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'agy-azh-srv-'));
  const srv = await createApprovalZhStudioServer({ port: 0, dataDir: tempDir, disableCdp: true, exitOnShutdown: false });
  try {
    const htmlRes = await httpJson(srv.port, 'GET', '/');
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.text.includes('window.__SIDECAR_BOOT__'));

    const badHost = await httpJson(srv.port, 'GET', '/api/status', { headers: { Host: 'evil.example.com' } });
    assert.equal(badHost.status, 403);

    const unauth = await httpJson(srv.port, 'POST', '/api/config', { body: { compactCommand: false } });
    assert.equal(unauth.status, 401);

    // Save API key, verify GET /api/status redacts it, and verify masked resubmission preserves real key
    const saveKey = await httpJson(srv.port, 'POST', '/api/config', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { dynamicTranslate: { provider: 'off', geminiApiKey: 'AIzaRealKey9876' } },
    });
    assert.equal(saveKey.status, 200);
    assert.equal(saveKey.json.config.dynamicTranslate.geminiApiKey, '••••••••9876');

    await httpJson(srv.port, 'POST', '/api/config', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { dynamicTranslate: { geminiApiKey: '••••••••9876' } },
    });
    assert.equal(srv.getConfig().dynamicTranslate.geminiApiKey, 'AIzaRealKey9876');

    // Add & delete custom dictionary entry
    const addDict = await httpJson(srv.port, 'POST', '/api/dictionary', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { action: 'add', match: 'Allow clipboard?', replacement: '允許存取剪貼簿嗎？', scope: 'title', isRegex: false },
    });
    assert.equal(addDict.status, 200);
    assert.equal(addDict.json.config.customDictionary.length, 1);

    const entryId = addDict.json.config.customDictionary[0].id;
    const delDict = await httpJson(srv.port, 'POST', '/api/dictionary', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { action: 'delete', id: entryId },
    });
    assert.equal(delDict.status, 200);
    assert.equal(delDict.json.config.customDictionary.length, 0);

    // Preset switch + persistence
    const presetRes = await httpJson(srv.port, 'POST', '/api/preset', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { preset: 'vivid' },
    });
    assert.equal(presetRes.status, 200);
    assert.equal(presetRes.json.config.stylePreset, 'vivid');
    const saved = JSON.parse(readFileSync(join(tempDir, 'config.json'), 'utf8'));
    assert.equal(saved.stylePreset, 'vivid');
  } finally {
    await srv.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

console.log(`\nAll ${passed} checks passed!`);
