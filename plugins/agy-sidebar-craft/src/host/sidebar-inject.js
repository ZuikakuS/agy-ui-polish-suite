// Self-contained ES2020 host injector for agy-sidebar-craft (v1.1.0).
// - Zero app.asar edits, zero text-node mutations (React & Antigravity-Chinese-Localization safe).
// - Preserves Wallpaper Prism's outer frosted-glass sidebar backdrop while upgrading inner elements.
// - Supports both nested project wrappers and virtualized `[data-index]` flat lists.
// - Deterministic FNV-1a project color assignment + per-project custom overrides.
// - Emergency strip hotkey: Ctrl+Alt+Shift+S.
//
// Exposes `window.__agySidebarCraft = { version, applyPayload, rescan, inspect, destroy, status }`.
(function agySidebarCraftMain() {
  'use strict';

  var VERSION = '1.1.0';
  var W = typeof window !== 'undefined' ? window : null;
  if (!W || !W.document) return { installed: false, reason: 'no-window' };
  try {
    if (W.top && W !== W.top) return { installed: false, reason: 'subframe' };
  } catch (_) {}

  var doc = W.document;
  var GLOBAL_KEY = '__agySidebarCraft';
  var STYLE_ID = 'agy-sidebar-craft-css';
  var ROOT_ATTR = 'data-agy-sb-enabled';
  var PRESET_ATTR = 'data-agy-sb-preset';
  var DENSITY_ATTR = 'data-agy-sb-density';
  var ROLE_ATTR = 'data-agy-sb-role';
  var PROJECT_ATTR = 'data-agy-sb-project';
  var RAIL_WRAP_ATTR = 'data-agy-sb-rail-wrap';
  var GROUP_START_ATTR = 'data-agy-sb-group-start';
  var GROUP_END_ATTR = 'data-agy-sb-group-end';
  var SECTION_WRAP_ATTR = 'data-agy-sb-section-wrap';

  var ALL_MANAGED_ATTRS = [
    ROLE_ATTR,
    PROJECT_ATTR,
    RAIL_WRAP_ATTR,
    GROUP_START_ATTR,
    GROUP_END_ATTR,
    SECTION_WRAP_ATTR,
  ];

  // Clean re-entrancy for hot updates
  var prev = W[GLOBAL_KEY];
  if (prev && typeof prev === 'object' && prev.version === VERSION && typeof prev.applyPayload === 'function') {
    if (W.__AGY_SB_BOOT_PAYLOAD__) {
      try {
        prev.applyPayload(W.__AGY_SB_BOOT_PAYLOAD__);
      } catch (_) {}
    }
    return prev.status();
  }
  if (prev && typeof prev.destroy === 'function') {
    try {
      prev.destroy();
    } catch (_) {}
  }

  var DEFAULT_PALETTE = [
    '#FF1744',
    '#FF6D00',
    '#FFD600',
    '#00E676',
    '#00E5FF',
    '#2979FF',
    '#651FFF',
    '#D500F9',
    '#F50057',
    '#76FF03',
  ];

  var state = {
    enabled: false,
    cssText: '',
    stylePreset: 'chromatic',
    density: 'balanced',
    paletteColors: DEFAULT_PALETTE.slice(),
    projectColors: {},
    destroyed: false,
    lastScanAt: 0,
    discoveredProjects: [],
    stats: { projectHeaders: 0, projectRows: 0, standaloneRows: 0, sectionHeaders: 0 },
  };

  var observer = null;
  var rafId = 0;
  var scrollBoundEl = null;
  var scrollHandler = null;
  var keyHandler = null;
  var mutatingSelf = false;
  var taggedNodes = [];

  // ---------------------------------------------------------------------------
  // Utilities & Deterministic Hashing
  // ---------------------------------------------------------------------------
  function normalizeName(raw) {
    return String(raw || '').replace(/\s+/g, ' ').trim();
  }

  function cleanHex(raw) {
    if (typeof raw !== 'string') return '';
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim());
    if (!m) return '';
    var h = m[1].toUpperCase();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return '#' + h;
  }

  function hexToRgb(hex) {
    var c = cleanHex(hex) || '#60A5FA';
    var h = c.slice(1);
    return (
      parseInt(h.slice(0, 2), 16) +
      ', ' +
      parseInt(h.slice(2, 4), 16) +
      ', ' +
      parseInt(h.slice(4, 6), 16)
    );
  }

  function fnv1a(str) {
    var s = normalizeName(str).toLowerCase();
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function resolveColorForProject(name) {
    var key = normalizeName(name);
    var colors = Array.isArray(state.paletteColors) && state.paletteColors.length > 0 ? state.paletteColors : DEFAULT_PALETTE;
    var autoHex = colors[fnv1a(key) % colors.length] || '#60A5FA';
    var customHex = '';
    if (key && state.projectColors && typeof state.projectColors === 'object') {
      customHex = cleanHex(state.projectColors[key]);
    }
    var effectiveHex = customHex || autoHex;
    return {
      hex: effectiveHex,
      rgb: hexToRgb(effectiveHex),
      autoHex: autoHex,
      isCustom: Boolean(customHex),
    };
  }

  function safeClosest(el, sel) {
    if (!el || typeof el.closest !== 'function') return null;
    try {
      return el.closest(sel);
    } catch (_) {
      return null;
    }
  }

  function safeMatches(el, sel) {
    if (!el || typeof el.matches !== 'function') return false;
    try {
      return el.matches(sel);
    } catch (_) {
      return false;
    }
  }

  function getRect(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    try {
      return el.getBoundingClientRect();
    } catch (_) {
      return null;
    }
  }

  function findLeftSidebarRoot() {
    var selectors = [
      '[data-testid="sidebar-split"] > div:first-child',
      '.agy-sidebar',
      'aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *)',
      '[data-testid="conversation-list-sidebar"]',
    ];
    for (var i = 0; i < selectors.length; i += 1) {
      try {
        var el = doc.querySelector(selectors[i]);
        if (el) return el;
      } catch (_) {}
    }
    return null;
  }

  function extractProjectName(hdrEl) {
    if (!hdrEl) return '';
    // Collect visible text excluding nested action buttons & tooltips
    var parts = [];
    var walker = function (node) {
      if (!node) return;
      if (node.nodeType === 3) {
        var t = String(node.nodeValue || '').trim();
        if (t) parts.push(t);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node !== hdrEl && (node.tagName === 'BUTTON' || node.tagName === 'SVG' || node.tagName === 'svg')) return;
      if (node !== hdrEl && safeMatches(node, '.agy-row-actions, [role="tooltip"], [aria-hidden="true"]')) return;
      var children = node.childNodes || [];
      for (var i = 0; i < children.length; i += 1) {
        walker(children[i]);
      }
    };
    walker(hdrEl);
    var joined = normalizeName(parts.join(' '));
    if (joined) return joined.slice(0, 120);
    return normalizeName(hdrEl.textContent || '').slice(0, 120);
  }

  function setAttrIfDiff(el, name, value) {
    if (!el) return;
    if (value === null || value === undefined || value === '') {
      if (el.hasAttribute(name)) el.removeAttribute(name);
    } else if (el.getAttribute(name) !== String(value)) {
      el.setAttribute(name, String(value));
    }
  }

  function setProjectVars(el, colorInfo) {
    if (!el || !el.style) return;
    if (!colorInfo) {
      if (el.style.getPropertyValue('--sb-proj-accent')) el.style.removeProperty('--sb-proj-accent');
      if (el.style.getPropertyValue('--sb-proj-accent-rgb')) el.style.removeProperty('--sb-proj-accent-rgb');
      return;
    }
    if (el.style.getPropertyValue('--sb-proj-accent') !== colorInfo.hex) {
      el.style.setProperty('--sb-proj-accent', colorInfo.hex);
    }
    if (el.style.getPropertyValue('--sb-proj-accent-rgb') !== colorInfo.rgb) {
      el.style.setProperty('--sb-proj-accent-rgb', colorInfo.rgb);
    }
  }

  function rememberTagged(el) {
    if (el && taggedNodes.indexOf(el) < 0) taggedNodes.push(el);
  }

  function clearAllTags() {
    mutatingSelf = true;
    try {
      var list = taggedNodes.slice();
      taggedNodes = [];
      for (var i = 0; i < list.length; i += 1) {
        var el = list[i];
        if (!el) continue;
        for (var a = 0; a < ALL_MANAGED_ATTRS.length; a += 1) {
          if (el.hasAttribute && el.hasAttribute(ALL_MANAGED_ATTRS[a])) {
            el.removeAttribute(ALL_MANAGED_ATTRS[a]);
          }
        }
        setProjectVars(el, null);
      }
      // Also sweep any leftover attributes if nodes were replaced
      var leftover = doc.querySelectorAll(
        '[' + ROLE_ATTR + '], [' + RAIL_WRAP_ATTR + '], [' + SECTION_WRAP_ATTR + '], [' + GROUP_START_ATTR + '], [' + GROUP_END_ATTR + ']'
      );
      for (var j = 0; j < leftover.length; j += 1) {
        var n = leftover[j];
        for (var b = 0; b < ALL_MANAGED_ATTRS.length; b += 1) {
          if (n.hasAttribute(ALL_MANAGED_ATTRS[b])) n.removeAttribute(ALL_MANAGED_ATTRS[b]);
        }
        setProjectVars(n, null);
      }
    } finally {
      mutatingSelf = false;
    }
  }

  // Choose a safe rail wrapper that NEVER adds margin-left to a `position: absolute; width: 100%` virtualized slot.
  function resolveSafeRailWrapper(el, kind) {
    if (!el) return el;
    if (kind === 'project-header') {
      var grpHdr = safeClosest(el, '.group\\/header');
      if (grpHdr && grpHdr !== el) {
        var cs = typeof W.getComputedStyle === 'function' ? W.getComputedStyle(grpHdr) : null;
        if (!cs || cs.position !== 'absolute') return grpHdr;
      }
    }
    var parent = el.parentElement;
    if (parent && parent.hasAttribute && parent.hasAttribute('data-index')) {
      var pcs = typeof W.getComputedStyle === 'function' ? W.getComputedStyle(parent) : null;
      if (pcs && pcs.position === 'absolute') {
        return el;
      }
    }
    return el;
  }

  function isRowIndentedForProject(rowEl, currentProjectRect) {
    if (!rowEl) return false;
    var cls = typeof rowEl.className === 'string' ? rowEl.className : '';
    if (/\bpl-(?:\[30px\]|\[28px\]|\[26px\]|\[24px\]|5|6|7|8)\b/.test(cls)) return true;
    var secWrap = safeClosest(rowEl, '[data-sidebar-section-id]');
    if (secWrap) {
      var sid = String(secWrap.getAttribute('data-sidebar-section-id') || '');
      if (sid && sid !== 'main-section-header' && !/conversation|standalone|chat/i.test(sid)) {
        return true;
      }
    }
    if (currentProjectRect) {
      var rr = getRect(rowEl);
      if (rr && rr.width > 0) {
        var pl = 0;
        try {
          pl = parseFloat((typeof W.getComputedStyle === 'function' && W.getComputedStyle(rowEl).paddingLeft) || '0') || 0;
        } catch (_) {}
        if (pl >= 18 || rr.left - currentProjectRect.left >= 8) return true;
      }
    }
    return false;
  }

  function sortItemsVisually(items) {
    return items
      .map(function (el, domIdx) {
        var rect = getRect(el);
        var hasRect = Boolean(rect && (rect.height > 0 || rect.width > 0));
        var idxNode = safeClosest(el, '[data-index]');
        var vIdx = idxNode ? Number(idxNode.getAttribute('data-index')) : NaN;
        return {
          el: el,
          domIdx: domIdx,
          top: hasRect ? rect.top : NaN,
          vIdx: Number.isFinite(vIdx) ? vIdx : NaN,
        };
      })
      .sort(function (a, b) {
        if (Number.isFinite(a.top) && Number.isFinite(b.top) && Math.abs(a.top - b.top) > 1) {
          return a.top - b.top;
        }
        if (Number.isFinite(a.vIdx) && Number.isFinite(b.vIdx) && a.vIdx !== b.vIdx) {
          return a.vIdx - b.vIdx;
        }
        return a.domIdx - b.domIdx;
      })
      .map(function (x) {
        return x.el;
      });
  }

  // ---------------------------------------------------------------------------
  // Main Sidebar Classification Pass
  // ---------------------------------------------------------------------------
  function scanSidebar() {
    if (state.destroyed) return state.stats;
    if (!state.enabled) {
      clearAllTags();
      state.stats = { projectHeaders: 0, projectRows: 0, standaloneRows: 0, sectionHeaders: 0 };
      state.lastScanAt = Date.now();
      return state.stats;
    }

    var sidebar = findLeftSidebarRoot();
    if (!sidebar) {
      state.lastScanAt = Date.now();
      return state.stats;
    }

    mutatingSelf = true;
    try {
      var activeTagged = new Set();
      var mark = function (el, attr, val) {
        if (!el) return;
        setAttrIfDiff(el, attr, val);
        activeTagged.add(el);
        rememberTagged(el);
      };

      // 1. Collect core list items in visual top-to-bottom order
      var rawNodes = sidebar.querySelectorAll(
        '[data-testid="section-header"], button[data-testid="project-header"], [data-project-card="true"], .agy-sidebar-row, [data-testid="conversation-row-sidebar"]'
      );
      var ordered = sortItemsVisually(Array.prototype.slice.call(rawNodes));

      var currentProject = null; // { name, color, headerRect, lastRailEl, sectionId }
      var projectMap = Object.create(null);
      var projectOrder = [];
      var counts = { projectHeaders: 0, projectRows: 0, standaloneRows: 0, sectionHeaders: 0 };
      var firstSectionTop = Infinity;

      var finalizeGroup = function () {
        if (currentProject && currentProject.lastRailEl) {
          mark(currentProject.lastRailEl, GROUP_END_ATTR, 'true');
        }
        currentProject = null;
      };

      for (var i = 0; i < ordered.length; i += 1) {
        var el = ordered[i];
        var elRect = getRect(el);
        if (elRect && elRect.height > 0 && elRect.top < firstSectionTop) {
          if (safeMatches(el, '[data-testid="section-header"], button[data-testid="project-header"], [data-project-card="true"]')) {
            firstSectionTop = elRect.top;
          }
        }

        if (safeMatches(el, '[data-testid="section-header"]')) {
          finalizeGroup();
          counts.sectionHeaders += 1;
          mark(el, ROLE_ATTR, 'section-header');
          var secWrap =
            safeClosest(el, '[data-sidebar-section-drop-id], .sticky, [style*="sticky"]') ||
            el.parentElement;
          if (secWrap && secWrap !== sidebar && secWrap !== doc.body) {
            mark(secWrap, SECTION_WRAP_ATTR, 'true');
          }
          continue;
        }

        if (safeMatches(el, 'button[data-testid="project-header"], [data-project-card="true"]')) {
          finalizeGroup();
          counts.projectHeaders += 1;
          var pname = extractProjectName(el) || 'Project ' + counts.projectHeaders;
          var pcol = resolveColorForProject(pname);
          var railEl = resolveSafeRailWrapper(el, 'project-header');
          var pSecEl = safeClosest(el, '[data-sidebar-section-id]');
          var pSecId = pSecEl ? String(pSecEl.getAttribute('data-sidebar-section-id') || '') : '';

          mark(el, ROLE_ATTR, 'project-header');
          mark(el, PROJECT_ATTR, pname);
          setProjectVars(el, pcol);

          mark(railEl, RAIL_WRAP_ATTR, 'project-header');
          mark(railEl, GROUP_START_ATTR, 'true');
          mark(railEl, PROJECT_ATTR, pname);
          setProjectVars(railEl, pcol);

          if (!projectMap[pname]) {
            projectMap[pname] = {
              name: pname,
              autoColor: pcol.autoHex,
              effectiveColor: pcol.hex,
              isCustom: pcol.isCustom,
              childCount: 0,
            };
            projectOrder.push(pname);
          }

          currentProject = {
            name: pname,
            color: pcol,
            headerRect: elRect,
            lastRailEl: railEl,
            sectionId: pSecId,
          };
          continue;
        }

        if (safeMatches(el, '.agy-sidebar-row, [data-testid="conversation-row-sidebar"]')) {
          // Determine whether this row belongs to currentProject or is a standalone chat row
          var belongs = false;
          if (currentProject) {
            var rSecEl = safeClosest(el, '[data-sidebar-section-id]');
            var rSecId = rSecEl ? String(rSecEl.getAttribute('data-sidebar-section-id') || '') : '';
            if (currentProject.sectionId && rSecId && currentProject.sectionId === rSecId) {
              belongs = true;
            } else if (isRowIndentedForProject(el, currentProject.headerRect)) {
              belongs = true;
            }
          }

          if (belongs && currentProject) {
            counts.projectRows += 1;
            var rowRail = resolveSafeRailWrapper(el, 'project-row');
            mark(el, ROLE_ATTR, 'project-row');
            mark(el, PROJECT_ATTR, currentProject.name);
            setProjectVars(el, currentProject.color);

            mark(rowRail, RAIL_WRAP_ATTR, 'project-row');
            mark(rowRail, PROJECT_ATTR, currentProject.name);
            setProjectVars(rowRail, currentProject.color);
            setAttrIfDiff(rowRail, GROUP_END_ATTR, null);

            currentProject.lastRailEl = rowRail;
            if (projectMap[currentProject.name]) {
              projectMap[currentProject.name].childCount += 1;
            }
          } else {
            finalizeGroup();
            counts.standaloneRows += 1;
            mark(el, ROLE_ATTR, 'standalone-row');
            setAttrIfDiff(el, PROJECT_ATTR, null);
            setProjectVars(el, null);
          }
        }
      }
      finalizeGroup();

      // 2. Tag Top Nav CTA (+ 新增對話), Top Nav Links, and Bottom Settings Footer structurally
      var sbRect = getRect(sidebar);
      var buttons = sidebar.querySelectorAll('button, a, [role="button"]');
      var topNavCandidates = [];
      var footerCandidates = [];

      for (var k = 0; k < buttons.length; k += 1) {
        var btn = buttons[k];
        if (
          safeMatches(
            btn,
            'button[data-testid="project-header"], [data-project-card="true"], .agy-sidebar-row, [data-testid="conversation-row-sidebar"]'
          )
        ) {
          continue;
        }
        if (
          safeClosest(
            btn,
            '[data-testid="title-menu-bar"], [data-testid="section-header"], .agy-row-actions, .group\\/header > div.absolute, [data-testid="conversation-list-sidebar"]'
          )
        ) {
          continue;
        }
        var br = getRect(btn);
        if (!br || br.width < 110 || br.height < 22 || br.height > 54) continue;
        if (br.top < firstSectionTop - 4 && (!sbRect || br.top < sbRect.top + 260)) {
          topNavCandidates.push({ el: btn, top: br.top });
        } else if (sbRect && br.bottom >= sbRect.bottom - 72 && br.top > sbRect.top + 200) {
          footerCandidates.push({ el: btn, top: br.top });
        }
      }

      topNavCandidates.sort(function (a, b) { return a.top - b.top; });
      for (var t = 0; t < topNavCandidates.length; t += 1) {
        mark(topNavCandidates[t].el, ROLE_ATTR, t === 0 ? 'nav-cta' : 'nav-item');
      }

      footerCandidates.sort(function (a, b) { return b.top - a.top; });
      if (footerCandidates.length > 0) {
        mark(footerCandidates[0].el, ROLE_ATTR, 'footer-settings');
      }

      // 3. Clean stale attributes on nodes that dropped out of activeTagged
      var nextTagged = [];
      for (var s = 0; s < taggedNodes.length; s += 1) {
        var tn = taggedNodes[s];
        if (!tn) continue;
        if (activeTagged.has(tn)) {
          nextTagged.push(tn);
        } else {
          for (var ma = 0; ma < ALL_MANAGED_ATTRS.length; ma += 1) {
            if (tn.hasAttribute && tn.hasAttribute(ALL_MANAGED_ATTRS[ma])) {
              tn.removeAttribute(ALL_MANAGED_ATTRS[ma]);
            }
          }
          setProjectVars(tn, null);
        }
      }
      taggedNodes = nextTagged;

      state.discoveredProjects = projectOrder.map(function (name) {
        return projectMap[name];
      });
      state.stats = counts;
      state.lastScanAt = Date.now();
      return counts;
    } finally {
      mutatingSelf = false;
    }
  }

  function scheduleScan() {
    if (state.destroyed || rafId) return;
    rafId = W.requestAnimationFrame(function () {
      rafId = 0;
      scanSidebar();
    });
  }

  // ---------------------------------------------------------------------------
  // Style Element & Lifecycle Observers
  // ---------------------------------------------------------------------------
  function applyStyleElement(enabled, cssText) {
    var existing = doc.getElementById(STYLE_ID);
    var html = doc.documentElement;
    if (!enabled) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      if (html) {
        html.removeAttribute(ROOT_ATTR);
        html.removeAttribute(PRESET_ATTR);
        html.removeAttribute(DENSITY_ATTR);
      }
      return;
    }
    if (!existing) {
      existing = doc.createElement('style');
      existing.id = STYLE_ID;
      existing.setAttribute('data-agy-sb-version', VERSION);
      (doc.head || html).appendChild(existing);
    }
    if (existing.textContent !== cssText) {
      existing.textContent = cssText;
    }
    if (html) {
      html.setAttribute(ROOT_ATTR, 'on');
      html.setAttribute(PRESET_ATTR, state.stylePreset);
      html.setAttribute(DENSITY_ATTR, state.density);
    }
  }

  function ensureObservers() {
    if (state.destroyed) return;
    var sidebar = findLeftSidebarRoot();
    if (!observer && W.MutationObserver && doc.body) {
      observer = new W.MutationObserver(function (mutations) {
        if (!state.enabled || mutatingSelf) return;
        for (var i = 0; i < mutations.length; i += 1) {
          var m = mutations[i];
          if (m.type === 'attributes') {
            if (ALL_MANAGED_ATTRS.indexOf(m.attributeName) >= 0) continue;
            if (m.attributeName === 'style' && m.target && m.target.hasAttribute && m.target.hasAttribute(PROJECT_ATTR)) {
              continue;
            }
          }
          scheduleScan();
          return;
        }
      });
      observer.observe(sidebar || doc.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-selected', 'aria-expanded', 'data-sidebar-section-collapsed', 'class'],
      });
    }

    if (sidebar && scrollBoundEl !== sidebar) {
      if (scrollBoundEl && scrollHandler) {
        try { scrollBoundEl.removeEventListener('scroll', scrollHandler, true); } catch (_) {}
      }
      scrollHandler = function () {
        if (state.enabled) scheduleScan();
      };
      sidebar.addEventListener('scroll', scrollHandler, { capture: true, passive: true });
      scrollBoundEl = sidebar;
    }

    if (!keyHandler) {
      keyHandler = function (ev) {
        if (ev && ev.ctrlKey && ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 's') {
          api.destroy();
        }
      };
      W.addEventListener('keydown', keyHandler, true);
    }
  }

  function inspectSidebar() {
    scanSidebar();
    var sidebar = findLeftSidebarRoot();
    var prismDetected = Boolean(
      doc.getElementById('agy-prism-css') ||
        (doc.documentElement && doc.documentElement.hasAttribute('data-agy-prism-skin'))
    );
    var selectContrastDetected = Boolean(doc.getElementById('agy-select-contrast-css'));
    var selectedRows = sidebar
      ? Array.prototype.slice
          .call(sidebar.querySelectorAll('.agy-sidebar-row[data-selected="true"], [data-testid="conversation-row-sidebar"][data-selected="true"]'))
          .map(function (el) {
            return {
              text: normalizeName(el.textContent || '').slice(0, 60),
              role: el.getAttribute(ROLE_ATTR) || 'none',
              project: el.getAttribute(PROJECT_ATTR) || '',
              accent: el.style ? el.style.getPropertyValue('--sb-proj-accent') : '',
            };
          })
      : [];

    return {
      ok: true,
      version: VERSION,
      enabled: state.enabled,
      stylePreset: state.stylePreset,
      density: state.density,
      sidebarFound: Boolean(sidebar),
      prismDetected: prismDetected,
      selectContrastDetected: selectContrastDetected,
      stats: state.stats,
      discoveredProjects: state.discoveredProjects,
      selectedRows: selectedRows,
    };
  }

  var api = {
    version: VERSION,
    applyPayload: function (payload) {
      if (state.destroyed) return api.status();
      var p = payload && typeof payload === 'object' ? payload : {};
      state.enabled = Boolean(p.enabled);
      state.cssText = typeof p.cssText === 'string' ? p.cssText : '';
      if (typeof p.stylePreset === 'string') state.stylePreset = p.stylePreset;
      if (typeof p.density === 'string') state.density = p.density;
      if (Array.isArray(p.paletteColors) && p.paletteColors.length > 0) {
        state.paletteColors = p.paletteColors.slice();
      }
      if (p.projectColors && typeof p.projectColors === 'object') {
        state.projectColors = p.projectColors;
      }
      applyStyleElement(state.enabled, state.cssText);
      ensureObservers();
      scanSidebar();
      return api.status();
    },
    rescan: function () {
      return scanSidebar();
    },
    inspect: function () {
      return inspectSidebar();
    },
    status: function () {
      return {
        installed: true,
        version: VERSION,
        enabled: state.enabled,
        stylePreset: state.stylePreset,
        density: state.density,
        stats: state.stats,
        discoveredProjects: state.discoveredProjects,
        lastScanAt: state.lastScanAt,
        prismDetected: Boolean(
          doc.getElementById('agy-prism-css') ||
            (doc.documentElement && doc.documentElement.hasAttribute('data-agy-prism-skin'))
        ),
        selectContrastDetected: Boolean(doc.getElementById('agy-select-contrast-css')),
      };
    },
    destroy: function () {
      state.destroyed = true;
      state.enabled = false;
      if (rafId) {
        W.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (observer) {
        try { observer.disconnect(); } catch (_) {}
        observer = null;
      }
      if (scrollBoundEl && scrollHandler) {
        try { scrollBoundEl.removeEventListener('scroll', scrollHandler, true); } catch (_) {}
        scrollBoundEl = null;
        scrollHandler = null;
      }
      if (keyHandler) {
        try { W.removeEventListener('keydown', keyHandler, true); } catch (_) {}
        keyHandler = null;
      }
      applyStyleElement(false, '');
      clearAllTags();
      if (W[GLOBAL_KEY] === api) {
        try { delete W[GLOBAL_KEY]; } catch (_) { W[GLOBAL_KEY] = null; }
      }
      return { destroyed: true };
    },
  };

  W[GLOBAL_KEY] = api;
  if (W.__AGY_SB_BOOT_PAYLOAD__) {
    api.applyPayload(W.__AGY_SB_BOOT_PAYLOAD__);
  }
  return api.status();
})();
