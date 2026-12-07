#!/usr/bin/env node
// Automated verification suite for agy-select-contrast.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  DEFAULT_CONFIG,
  PLUGIN_ID,
  PRESET_IDS,
  applyPresetPatch,
  buildContrastCss,
  cleanHexColor,
  hexToRgbTriplet,
  sanitizeConfig,
} from '../src/shared/schema.mjs';
import { createContrastStudioServer } from '../sidecars/contrast_studio/main.mjs';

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

// Minimal DOM harness to test src/host/contrast-inject.js multi-tier state classification
function createMockDom(optionsSpec = [], { theme = 'dark' } = {}) {
  const styleNodes = new Map();
  const rootAttrs = new Map();
  const docEl = {
    classList: { contains: (c) => (theme === 'light' ? c === 'light' : c === 'dark') },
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

  const parentContainer = { id: 'options-list' };
  const optionNodes = optionsSpec.map((spec) => {
    const attrs = new Map(Object.entries(spec.attrs || {}));
    const labelNode = {
      tagName: 'SPAN',
      className: spec.labelClassName || '',
      textContent: spec.text || 'Option item',
      children: [],
      _color: spec.color || 'rgb(242, 242, 245)',
      _opacity: spec.labelOpacity ?? '1',
      _fontWeight: spec.fontWeight ?? '400',
    };
    const el = {
      nodeType: 1,
      tagName: 'BUTTON',
      parentElement: parentContainer,
      className: spec.className || '',
      textContent: spec.text || 'Option item',
      _labelNode: labelNode,
      _color: spec.color || 'rgb(242, 242, 245)',
      _opacity: spec.opacity ?? '1',
      _fontWeight: spec.fontWeight ?? '400',
      _checkedChild: Boolean(spec.checkedChild),
      _uncheckedChild: Boolean(spec.uncheckedChild),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
      hasAttribute: (k) => attrs.has(k),
      matches: () => true,
      closest: () => null,
      querySelectorAll: (sel) => (sel.includes('span') ? [labelNode] : []),
      querySelector: (sel) => {
        if (sel.includes(':checked') && !sel.includes(':not(:checked)') && el._checkedChild) return { checked: true };
        if (sel.includes(':not(:checked)') && el._uncheckedChild) return { checked: false };
        return null;
      },
    };
    return el;
  });

  const document = {
    documentElement: docEl,
    head: docEl,
    body: {
      classList: { contains: (c) => (theme === 'light' ? c === 'light' : c === 'dark') },
      getAttribute: (k) => (k === 'data-agy-theme' ? theme : null),
    },
    getElementById: (id) => styleNodes.get(id) || null,
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: '',
      textContent: '',
      parentNode: null,
      setAttribute: () => {},
    }),
    querySelectorAll: (sel) => (sel === '[data-testid="ask-question-option"]' ? optionNodes : []),
    querySelector: (sel) => (sel === '[data-testid="ask-question-option"]' ? optionNodes[0] || null : null),
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const windowObj = {
    document,
    getComputedStyle: (el) => ({
      color: el._color || 'rgb(242, 242, 245)',
      opacity: el._opacity || '1',
      fontWeight: el._fontWeight || '400',
      backgroundColor: 'rgba(20, 20, 24, 0.72)',
      borderColor: 'rgba(255, 255, 255, 0.1)',
    }),
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  windowObj.window = windowObj;
  windowObj.top = windowObj;
  return { windowObj, optionNodes, styleNodes, rootAttrs };
}

console.log('Running agy-select-contrast verification suite...\n');

await test('1. plugin.json and sidecar.json adhere strictly to Antigravity manifest contract', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'plugin.json'), 'utf8'));
  const allowedKeys = new Set([
    'name',
    'displayName',
    'description',
    'version',
    'logo',
    'author',
    'homepage',
    'repository',
    'suggestedPrompts',
    'disabled',
  ]);
  for (const key of Object.keys(manifest)) {
    assert.ok(allowedKeys.has(key), `Unexpected top-level field in plugin.json: ${key}`);
  }
  assert.equal(manifest.name, PLUGIN_ID);
  assert.ok(existsSync(join(ROOT, manifest.logo)), 'logo.svg must exist');
  assert.ok(existsSync(join(ROOT, 'skills', 'select-contrast', 'SKILL.md')), 'SKILL.md must exist');

  const sidecar = JSON.parse(readFileSync(join(ROOT, 'sidecars', 'contrast_studio', 'sidecar.json'), 'utf8'));
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['main.mjs']);
  assert.equal(sidecar.restart_policy, 'on-failure');
  assert.equal(sidecar.agent_permissions.allows_user_interactions, false);
});

await test('2. schema sanitization, presets, and high-specificity CSS generation', () => {
  assert.equal(cleanHexColor('#0af'), '#00AAFF');
  assert.equal(hexToRgbTriplet('#60A5FA'), '96, 165, 250');

  const sanitized = sanitizeConfig({ selectedBgAlpha: 99, leftBarWidth: -5, accentColor: 'not-a-color' });
  assert.equal(sanitized.selectedBgAlpha, 0.65);
  assert.equal(sanitized.leftBarWidth, 0);
  assert.equal(sanitized.accentColor, DEFAULT_CONFIG.accentColor);

  for (const pid of PRESET_IDS) {
    const cfg = applyPresetPatch(DEFAULT_CONFIG, pid);
    const css = buildContrastCss(cfg);
    assert.ok(css.includes('html[data-agy-sc-enabled="on"]:not(#_) body'), `Preset ${pid} must use :not(#_) specificity`);
    assert.ok(css.includes('[data-testid="ask-question-option"]'), `Preset ${pid} must target ask-question-option`);
  }

  const prismCss = buildContrastCss({ ...DEFAULT_CONFIG, followPrismAccent: true, enhanceSidebarSelected: true });
  assert.ok(prismCss.includes('var(--prism-accent-rgb'), 'followPrismAccent must reference --prism-accent-rgb');
  assert.ok(prismCss.includes('conversation-row-sidebar'), 'enhanceSidebarSelected must style sidebar selected row');

  const disabledCss = buildContrastCss({ ...DEFAULT_CONFIG, enabled: false });
  assert.ok(disabledCss.includes('disabled'));
  assert.ok(!disabledCss.includes('!important'));
});

await test('3. contrast-inject.js classifies ARIA attributes cleanly', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'contrast-inject.js'), 'utf8');
  const { windowObj, optionNodes, styleNodes } = createMockDom([
    { text: 'Item 1', attrs: { 'aria-checked': 'true' } },
    { text: 'Item 2', attrs: { 'aria-checked': 'false' } },
  ]);
  windowObj.__AGY_SC_BOOT_PAYLOAD__ = { enabled: true, cssText: buildContrastCss(DEFAULT_CONFIG) };
  vm.runInNewContext(injectSrc, { window: windowObj, document: windowObj.document });

  assert.equal(optionNodes[0].getAttribute('data-agy-sc-state'), 'selected');
  assert.equal(optionNodes[1].getAttribute('data-agy-sc-state'), 'unselected');
  assert.ok(styleNodes.has('agy-select-contrast-css'));

  windowObj.__agySelectContrast.destroy();
  assert.equal(styleNodes.has('agy-select-contrast-css'), false);
  assert.equal(optionNodes[0].getAttribute('data-agy-sc-state'), null);
});

await test('4. contrast-inject.js classifies Tailwind text-foreground vs text-muted-foreground (screenshot case)', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'contrast-inject.js'), 'utf8');
  const { windowObj, optionNodes } = createMockDom([
    { text: '前端應用\\元件庫設計', className: 'rounded-lg hover:bg-primary', labelClassName: 'text-foreground' },
    { text: '後端服務\\API 權限驗證', className: 'rounded-lg hover:bg-primary', labelClassName: 'text-muted-foreground' },
  ]);
  windowObj.__AGY_SC_BOOT_PAYLOAD__ = { enabled: true, cssText: buildContrastCss(DEFAULT_CONFIG) };
  vm.runInNewContext(injectSrc, { window: windowObj, document: windowObj.document });

  // Notice hover:bg-primary must NOT cause false positive on item 2!
  assert.equal(optionNodes[0].getAttribute('data-agy-sc-state'), 'selected');
  assert.equal(optionNodes[1].getAttribute('data-agy-sc-state'), 'unselected');
});

await test('5. contrast-inject.js luminance fallback + learned signature survives all-selected transition', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'contrast-inject.js'), 'utf8');
  const { windowObj, optionNodes } = createMockDom([
    { text: 'Selected row', className: 'opt-row opt-on', color: 'rgb(242, 242, 245)' },
    { text: 'Unselected row', className: 'opt-row opt-off', color: 'rgb(138, 138, 152)' },
  ]);
  windowObj.__AGY_SC_BOOT_PAYLOAD__ = { enabled: true, cssText: buildContrastCss(DEFAULT_CONFIG) };
  vm.runInNewContext(injectSrc, { window: windowObj, document: windowObj.document });

  assert.equal(optionNodes[0].getAttribute('data-agy-sc-state'), 'selected');
  assert.equal(optionNodes[1].getAttribute('data-agy-sc-state'), 'unselected');

  // Now toggle row 2 to also become selected -> both rows share 'opt-row opt-on' signature!
  optionNodes[1].className = 'opt-row opt-on';
  optionNodes[1]._color = 'rgb(242, 242, 245)';
  optionNodes[1]._labelNode._color = 'rgb(242, 242, 245)';
  windowObj.__agySelectContrast.rescan();
  assert.equal(optionNodes[0].getAttribute('data-agy-sc-state'), 'selected');
  assert.equal(optionNodes[1].getAttribute('data-agy-sc-state'), 'selected');

  const diag = windowObj.__agySelectContrast.inspect();
  assert.equal(diag.ok, true);
  assert.equal(diag.optionCount, 2);
  assert.equal(diag.selectedCount, 2);
});

await test('6. Sidecar HTTP server security, config persistence, and preset API', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'agy-sc-test-'));
  const srv = await createContrastStudioServer({ port: 0, dataDir: tempDir, disableCdp: true, exitOnShutdown: false });
  try {
    const htmlRes = await httpJson(srv.port, 'GET', '/');
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.text.includes('window.__SIDECAR_BOOT__'));

    const badHost = await httpJson(srv.port, 'GET', '/api/status', { headers: { Host: 'evil.example.com' } });
    assert.equal(badHost.status, 403);

    const unauth = await httpJson(srv.port, 'POST', '/api/config', { body: { leftBarWidth: 6 } });
    assert.equal(unauth.status, 401);

    const okUpdate = await httpJson(srv.port, 'POST', '/api/config', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { leftBarWidth: 6, accentColor: '#34D399' },
    });
    assert.equal(okUpdate.status, 200);
    assert.equal(okUpdate.json.config.leftBarWidth, 6);
    assert.equal(okUpdate.json.config.accentColor, '#34D399');

    const presetRes = await httpJson(srv.port, 'POST', '/api/preset', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { preset: 'emerald' },
    });
    assert.equal(presetRes.status, 200);
    assert.equal(presetRes.json.config.preset, 'emerald');

    const saved = JSON.parse(readFileSync(join(tempDir, 'config.json'), 'utf8'));
    assert.equal(saved.preset, 'emerald');
  } finally {
    await srv.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

console.log(`\nAll ${passed} checks passed!`);
