#!/usr/bin/env node
// Automated verification suite for agy-sidebar-craft (v1.0.0).

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  DEFAULT_CONFIG,
  PALETTES,
  PALETTE_IDS,
  PLUGIN_ID,
  STYLE_PRESET_IDS,
  applyStylePreset,
  buildSidebarCss,
  cleanHexColor,
  migrateConfig,
  resolveProjectColor,
  sanitizeConfig,
} from '../src/shared/schema.mjs';
import { createSidebarStudioServer } from '../sidecars/sidebar_studio/main.mjs';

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

// Build a mock virtualized sidebar DOM (including recycled out-of-DOM-order `[data-index]` rows!)
function createMockSidebarDom() {
  const styleNodes = new Map();
  const rootAttrs = new Map();

  function makeStyleBag() {
    const map = new Map();
    return {
      getPropertyValue: (k) => map.get(k) || '',
      setProperty: (k, v) => map.set(k, String(v)),
      removeProperty: (k) => map.delete(k),
      _map: map,
    };
  }

  function makeNode({ tag = 'DIV', attrs = {}, className = '', text = '', top = 0, height = 30, width = 240, left = 8, paddingLeft = '8px', parent = null }) {
    const attrMap = new Map(Object.entries(attrs));
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      className,
      textContent: text,
      childNodes: text ? [{ nodeType: 3, nodeValue: text }] : [],
      parentElement: parent,
      style: makeStyleBag(),
      _paddingLeft: paddingLeft,
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      setAttribute: (k, v) => attrMap.set(k, String(v)),
      removeAttribute: (k) => attrMap.delete(k),
      hasAttribute: (k) => attrMap.has(k),
      getBoundingClientRect: () => ({ top, bottom: top + height, left, right: left + width, width, height }),
      matches: (sel) => {
        const s = String(sel || '');
        if (s.includes('[data-testid="section-header"]') && attrMap.get('data-testid') === 'section-header') return true;
        if (s.includes('[data-testid="project-header"]') && attrMap.get('data-testid') === 'project-header') return true;
        if (s.includes('[data-project-card="true"]') && attrMap.get('data-project-card') === 'true') return true;
        if (s.includes('.agy-sidebar-row') && className.includes('agy-sidebar-row')) return true;
        if (s.includes('[data-testid="conversation-row-sidebar"]') && attrMap.get('data-testid') === 'conversation-row-sidebar') return true;
        return false;
      },
      closest: (sel) => {
        let cur = node;
        while (cur) {
          if (sel.includes('[data-index]') && cur.hasAttribute && cur.hasAttribute('data-index')) return cur;
          if (sel.includes('[data-sidebar-section-drop-id]') && cur.hasAttribute && cur.hasAttribute('data-sidebar-section-drop-id')) return cur;
          if (sel.includes('[data-sidebar-section-id]') && cur.hasAttribute && cur.hasAttribute('data-sidebar-section-id')) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
    };
    return node;
  }

  const docEl = {
    classList: { contains: (c) => c === 'dark' },
    getAttribute: (k) => rootAttrs.get(k) ?? null,
    setAttribute: (k, v) => rootAttrs.set(k, String(v)),
    removeAttribute: (k) => rootAttrs.delete(k),
    hasAttribute: (k) => rootAttrs.has(k),
    appendChild: (node) => { if (node.id) styleNodes.set(node.id, node); node.parentNode = docEl; },
    removeChild: (node) => { if (node.id) styleNodes.delete(node.id); node.parentNode = null; },
  };

  const sidebar = makeNode({ tag: 'DIV', className: 'agy-sidebar', top: 0, height: 800, width: 260, left: 0 });
  const navCta = makeNode({ tag: 'BUTTON', text: '新增對話', top: 44, height: 34, width: 230, parent: sidebar });
  const navItem = makeNode({ tag: 'BUTTON', text: '排程自動化', top: 82, height: 30, width: 230, parent: sidebar });
  const footerBtn = makeNode({ tag: 'BUTTON', text: '設定', top: 750, height: 34, width: 230, parent: sidebar });

  const secProjectsWrap = makeNode({ tag: 'DIV', attrs: { 'data-sidebar-section-drop-id': 'projects' }, top: 140, height: 28, parent: sidebar });
  const secProjects = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'section-header' }, text: '專案', top: 140, height: 28, parent: secProjectsWrap });

  // Deliberately place virtualized rows in out-of-order DOM sequence to verify visual Y sorting!
  const projA = makeNode({ tag: 'BUTTON', attrs: { 'data-testid': 'project-header' }, text: 'Web 專案', top: 180, height: 32, parent: sidebar });
  const rowA1 = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' }, className: 'agy-sidebar-row pl-[30px]', text: '首頁互動調整', top: 214, height: 30, paddingLeft: '30px', parent: sidebar });
  const rowA2 = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'true' }, className: 'agy-sidebar-row pl-[30px]', text: '側邊欄美化規劃', top: 246, height: 30, paddingLeft: '30px', parent: sidebar });

  const projB = makeNode({ tag: 'BUTTON', attrs: { 'data-testid': 'project-header' }, text: '後端 API 服務', top: 290, height: 32, parent: sidebar });
  const rowB1 = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' }, className: 'agy-sidebar-row pl-[30px]', text: 'Auth Middleware Refactor', top: 324, height: 30, paddingLeft: '30px', parent: sidebar });

  const secChatsWrap = makeNode({ tag: 'DIV', attrs: { 'data-sidebar-section-drop-id': 'chats' }, top: 380, height: 28, parent: sidebar });
  const secChats = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'section-header' }, text: '對話', top: 380, height: 28, parent: secChatsWrap });
  const standaloneRow = makeNode({ tag: 'DIV', attrs: { 'data-testid': 'conversation-row-sidebar' }, className: 'agy-sidebar-row', text: 'Installed Plugins Summary', top: 414, height: 30, paddingLeft: '10px', parent: sidebar });

  // Recycled DOM order (rowA2 before projA!)
  const listNodes = [rowA2, secProjects, projB, rowB1, projA, rowA1, secChats, standaloneRow];
  const buttonNodes = [navItem, footerBtn, navCta, projA, projB];

  sidebar.querySelectorAll = (sel) => {
    if (sel.includes('[data-testid="section-header"]')) return listNodes;
    if (sel.includes('button, a, [role="button"]')) return buttonNodes;
    if (sel.includes('[data-selected="true"]')) return [rowA2];
    return [];
  };
  sidebar.addEventListener = () => {};
  sidebar.removeEventListener = () => {};

  const document = {
    documentElement: docEl,
    head: docEl,
    body: { classList: { contains: () => false }, getAttribute: () => 'dark' },
    getElementById: (id) => styleNodes.get(id) || null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), id: '', textContent: '', parentNode: null, setAttribute: () => {} }),
    querySelector: (sel) => (sel.includes('.agy-sidebar') ? sidebar : null),
    querySelectorAll: () => [],
  };

  const windowObj = {
    document,
    getComputedStyle: (el) => ({ position: 'relative', paddingLeft: el._paddingLeft || '8px' }),
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  windowObj.window = windowObj;
  windowObj.top = windowObj;

  return {
    windowObj,
    styleNodes,
    rootAttrs,
    nodes: { navCta, navItem, footerBtn, secProjectsWrap, secChatsWrap, projA, rowA1, rowA2, projB, rowB1, standaloneRow },
  };
}

console.log('Running agy-sidebar-craft verification suite...\n');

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
    assert.ok(allowedKeys.has(key), `Unexpected top-level key in plugin.json: ${key}`);
  }
  assert.equal(manifest.name, PLUGIN_ID);
  assert.ok(existsSync(join(ROOT, manifest.logo)), 'assets/logo.svg must exist');
  assert.ok(existsSync(join(ROOT, 'skills', 'sidebar-craft', 'SKILL.md')), 'SKILL.md must exist');

  const sidecar = JSON.parse(readFileSync(join(ROOT, 'sidecars', 'sidebar_studio', 'sidecar.json'), 'utf8'));
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['main.mjs']);
  assert.equal(sidecar.restart_policy, 'on-failure');
  assert.equal(sidecar.agent_permissions.allows_user_interactions, false);
});

await test('2. schema sanitization, deterministic project hashing, custom overrides, and (2,x,y) CSS generation', () => {
  assert.equal(cleanHexColor('#0ef'), '#00EEFF');
  const s = sanitizeConfig({ railWidth: 99, headerTintAlpha: -1, fixedAccentColor: 'not-hex', projectColors: { 'Web 專案': '#38bdf8', '': '#fff' } });
  assert.equal(s.railWidth, 5);
  assert.equal(s.headerTintAlpha, 0);
  assert.equal(s.fixedAccentColor, DEFAULT_CONFIG.fixedAccentColor);
  assert.equal(s.projectColors['Web 專案'], '#38BDF8');

  const c1 = resolveProjectColor('Web 專案', 'neon', {});
  const c2 = resolveProjectColor('  web 專案 ', 'neon', {});
  assert.equal(c1.hex, c2.hex, 'Project hash must be deterministic & normalized');
  assert.equal(c1.isCustom, false);

  const custom = resolveProjectColor('Web 專案', 'neon', { 'Web 專案': '#EC4899' });
  assert.equal(custom.hex, '#EC4899');
  assert.equal(custom.isCustom, true);

  for (const pid of STYLE_PRESET_IDS) {
    const cfg = applyStylePreset(DEFAULT_CONFIG, pid);
    const css = buildSidebarCss(cfg);
    assert.ok(css.includes('html[data-agy-sb-enabled="on"]:not(#_):not(#__) body'), `Preset ${pid} must use (2,x,y) specificity`);
    assert.ok(css.includes('margin-right: 6px !important;'), `Preset ${pid} must protect right border from clipping`);
    // Must NEVER override outer sidebar backdrop carrier (.agy-sidebar::before)
    assert.ok(!css.includes('.agy-sidebar::before'), `Preset ${pid} must preserve Wallpaper Prism outer glass`);
  }

  for (const palId of PALETTE_IDS) {
    assert.equal(PALETTES[palId].colors.length, 10);
  }
  // Verify the 4 adopted vivid palettes are present and laser-prism (P03) is default
  assert.equal(DEFAULT_CONFIG.paletteId, 'laser-prism');
  for (const adopted of ['laser-prism', 'idol-glow', 'cyber-electric', 'gaming-rgb']) {
    assert.ok(PALETTE_IDS.includes(adopted), `Adopted palette ${adopted} must be registered`);
  }
  const migrated = migrateConfig({ paletteId: 'neon', headerTintAlpha: 0.13, projectColors: { 'Web 專案': '#00F0FF' } });
  assert.equal(migrated.paletteId, 'laser-prism');
  assert.equal(migrated.vividGlow, true);
  assert.equal(migrated.headerTintAlpha, DEFAULT_CONFIG.headerTintAlpha);
  assert.equal(migrated.projectColors['Web 專案'], '#00F0FF', 'Migration must preserve custom project colors');

  const vividCss = buildSidebarCss({ ...DEFAULT_CONFIG, vividGlow: true });
  assert.ok(vividCss.includes('box-shadow: -2px 0 10px -2px'), 'vividGlow must emit left chromatic rail glow');
});

await test('3. sidebar-inject.js handles virtualized out-of-order rows, project rails, standalone rows, and clean destroy()', () => {
  const injectSrc = readFileSync(join(ROOT, 'src', 'host', 'sidebar-inject.js'), 'utf8');
  const { windowObj, styleNodes, nodes } = createMockSidebarDom();
  const cfg = sanitizeConfig({ projectColors: { 'Web 專案': '#FF00AA' } });
  windowObj.__AGY_SB_BOOT_PAYLOAD__ = {
    enabled: true,
    cssText: buildSidebarCss(cfg),
    stylePreset: cfg.stylePreset,
    density: cfg.density,
    paletteColors: [...PALETTES.neon.colors],
    projectColors: cfg.projectColors,
  };

  vm.runInNewContext(injectSrc, { window: windowObj, document: windowObj.document });

  assert.ok(styleNodes.has('agy-sidebar-craft-css'));
  // Project A got custom #FF00AA and propagated to BOTH child rows even though rowA2 was before projA in DOM!
  assert.equal(nodes.projA.getAttribute('data-agy-sb-role'), 'project-header');
  assert.equal(nodes.projA.style.getPropertyValue('--sb-proj-accent'), '#FF00AA');
  assert.equal(nodes.rowA1.getAttribute('data-agy-sb-role'), 'project-row');
  assert.equal(nodes.rowA1.getAttribute('data-agy-sb-project'), 'Web 專案');
  assert.equal(nodes.rowA2.getAttribute('data-agy-sb-role'), 'project-row');
  assert.equal(nodes.rowA2.style.getPropertyValue('--sb-proj-accent'), '#FF00AA');
  assert.equal(nodes.rowA2.getAttribute('data-agy-sb-group-end'), 'true');

  // Project B got its own auto color and rowB1 inherited it
  assert.equal(nodes.projB.getAttribute('data-agy-sb-project'), '後端 API 服務');
  assert.equal(nodes.rowB1.getAttribute('data-agy-sb-project'), '後端 API 服務');
  assert.equal(nodes.rowB1.style.getPropertyValue('--sb-proj-accent'), nodes.projB.style.getPropertyValue('--sb-proj-accent'));

  // Standalone row under 對話 must NOT inherit Project B's color!
  assert.equal(nodes.standaloneRow.getAttribute('data-agy-sb-role'), 'standalone-row');
  assert.equal(nodes.standaloneRow.getAttribute('data-agy-sb-project'), null);
  assert.equal(nodes.standaloneRow.style.getPropertyValue('--sb-proj-accent'), '');

  // Structural nav/section/footer roles
  assert.equal(nodes.navCta.getAttribute('data-agy-sb-role'), 'nav-cta');
  assert.equal(nodes.navItem.getAttribute('data-agy-sb-role'), 'nav-item');
  assert.equal(nodes.footerBtn.getAttribute('data-agy-sb-role'), 'footer-settings');
  assert.equal(nodes.secProjectsWrap.getAttribute('data-agy-sb-section-wrap'), 'true');
  assert.equal(nodes.secChatsWrap.getAttribute('data-agy-sb-section-wrap'), 'true');

  // Inspect API reports discovered projects accurately
  const report = windowObj.__agySidebarCraft.inspect();
  assert.equal(report.ok, true);
  assert.equal(report.discoveredProjects.length, 2);
  assert.equal(report.discoveredProjects[0].name, 'Web 專案');
  assert.equal(report.discoveredProjects[0].childCount, 2);
  assert.equal(report.discoveredProjects[0].isCustom, true);

  // Clean destroy() removes all traces
  windowObj.__agySidebarCraft.destroy();
  assert.equal(styleNodes.has('agy-sidebar-craft-css'), false);
  assert.equal(nodes.projA.getAttribute('data-agy-sb-role'), null);
  assert.equal(nodes.rowA2.style.getPropertyValue('--sb-proj-accent'), '');
});

await test('4. Sidecar HTTP server security, per-project color API, presets, and persistence', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'agy-sb-test-'));
  const srv = await createSidebarStudioServer({ port: 0, dataDir: tempDir, disableCdp: true, exitOnShutdown: false });
  try {
    const htmlRes = await httpJson(srv.port, 'GET', '/');
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.text.includes('window.__SIDECAR_BOOT__'));

    const badHost = await httpJson(srv.port, 'GET', '/api/status', { headers: { Host: 'evil.example.com' } });
    assert.equal(badHost.status, 403);

    const unauth = await httpJson(srv.port, 'POST', '/api/config', { body: { railWidth: 4 } });
    assert.equal(unauth.status, 401);

    const setCol = await httpJson(srv.port, 'POST', '/api/project-color', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { project: 'Web 專案', color: '#34d399' },
    });
    assert.equal(setCol.status, 200);
    assert.equal(setCol.json.config.projectColors['Web 專案'], '#34D399');

    const presetRes = await httpJson(srv.port, 'POST', '/api/preset', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { preset: 'frosted-cards' },
    });
    assert.equal(presetRes.status, 200);
    assert.equal(presetRes.json.config.stylePreset, 'frosted-cards');

    const resetCol = await httpJson(srv.port, 'POST', '/api/project-color', {
      headers: { 'X-Sidecar-Token': srv.token },
      body: { project: 'Web 專案', reset: true },
    });
    assert.equal(resetCol.status, 200);
    assert.equal(resetCol.json.config.projectColors['Web 專案'], undefined);

    const saved = JSON.parse(readFileSync(join(tempDir, 'config.json'), 'utf8'));
    assert.equal(saved.stylePreset, 'frosted-cards');
  } finally {
    await srv.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});

console.log(`\nAll ${passed} checks passed!`);
