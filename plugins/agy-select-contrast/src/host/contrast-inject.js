// Self-contained ES2020 host injector for agy-select-contrast (v1.0.0).
// - Zero app.asar edits, zero text-node mutations (CN-L10n & React-reconciliation safe).
// - High-specificity CSS beats Wallpaper Prism's `!important` card rule regardless of style order.
// - Multi-tier option state classifier (ARIA/data -> Tailwind/class tokens -> zero-flicker
//   computed luminance diff + learned class signature cache for all-selected / none-selected).
// - Emergency strip hotkey: Ctrl+Alt+Shift+C.
//
// Exposes `window.__agySelectContrast = { version, applyPayload, rescan, inspect, destroy, status }`.
(function agySelectContrastMain() {
  'use strict';

  var VERSION = '1.0.0';
  var W = typeof window !== 'undefined' ? window : null;
  if (!W || !W.document) return { installed: false, reason: 'no-window' };
  try {
    if (W.top && W !== W.top) return { installed: false, reason: 'subframe' };
  } catch (_) {}

  var doc = W.document;
  var GLOBAL_KEY = '__agySelectContrast';
  var STYLE_ID = 'agy-select-contrast-css';
  var ROOT_ATTR = 'data-agy-sc-enabled';
  var STATE_ATTR = 'data-agy-sc-state';
  var SOURCE_ATTR = 'data-agy-sc-source';
  var OPTION_SEL = '[data-testid="ask-question-option"]';

  // Cleanly hand off if re-injected on hot reload.
  var prev = W[GLOBAL_KEY];
  if (prev && typeof prev === 'object' && prev.version === VERSION && typeof prev.applyPayload === 'function') {
    if (W.__AGY_SC_BOOT_PAYLOAD__) {
      try {
        prev.applyPayload(W.__AGY_SC_BOOT_PAYLOAD__);
      } catch (_) {}
    }
    return prev.status();
  }
  if (prev && typeof prev.destroy === 'function') {
    try {
      prev.destroy();
    } catch (_) {}
  }

  var state = {
    enabled: false,
    cssText: '',
    lastScanAt: 0,
    lastCount: 0,
    lastSelectedCount: 0,
    destroyed: false,
    learnedSelectedSig: null,
    learnedUnselectedSig: null,
  };

  var observer = null;
  var rafId = 0;
  var keyHandler = null;
  var interactHandler = null;

  // ---------------------------------------------------------------------------
  // Color & Class Helpers
  // ---------------------------------------------------------------------------
  function parseColor(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/i.exec(raw.trim());
    if (!m) return null;
    var a = m[4] === undefined ? 1 : m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return {
      r: Number(m[1]) || 0,
      g: Number(m[2]) || 0,
      b: Number(m[3]) || 0,
      a: Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1,
    };
  }

  function relLum(rgb) {
    if (!rgb) return 0;
    var ch = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map(function (c) {
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.722 * ch[2];
  }

  function isLightTheme() {
    var html = doc.documentElement;
    var body = doc.body;
    if (html && (html.classList.contains('light') || html.getAttribute('data-theme') === 'light')) return true;
    if (body && (body.classList.contains('light') || body.classList.contains('theme-light') || body.getAttribute('data-agy-theme') === 'light')) return true;
    return false;
  }

  var VARIANT_PREFIX_RE = /^(?:hover|focus|focus-visible|focus-within|active|group-hover|group-focus|disabled|placeholder|before|after):/i;
  var SELECTED_CLASS_RE = /^(?:(?:dark|light):)?(?:bg-primary(?:\/\d+)?|border-primary(?:\/\d+)?|ring-primary(?:\/\d+)?|bg-accent(?:\/\d+)?|border-accent(?:\/\d+)?|bg-selection(?:\/\d+)?|border-selection(?:\/\d+)?|bg-blue-\d+(?:\/\d+)?|border-blue-\d+(?:\/\d+)?|bg-indigo-\d+(?:\/\d+)?|border-indigo-\d+(?:\/\d+)?|is-selected|selected|option-selected)$/;
  var MUTED_TEXT_CLASS_RE = /^(?:(?:dark|light):)?(?:text-muted-foreground(?:\/\d+)?|text-muted|text-foreground\/(?:[1-7]\d)|text-secondary-foreground\/(?:[1-7]\d)|opacity-(?:[3-7]\d))$/;
  var BRIGHT_TEXT_CLASS_RE = /^(?:(?:dark|light):)?(?:text-foreground|text-primary|text-primary-foreground|text-white|font-medium|font-semibold)$/;

  function getNonVariantTokens(el) {
    if (!el || typeof el.className !== 'string') return [];
    var parts = el.className.trim().split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i += 1) {
      var tok = parts[i];
      if (!tok || VARIANT_PREFIX_RE.test(tok)) continue;
      out.push(tok);
    }
    return out;
  }

  function findPrimaryLabelNode(el) {
    if (!el) return el;
    // Prefer the longest visible text-carrying descendant (excluding tiny 1-char shortcut badges).
    var candidates = el.querySelectorAll('span, p, div');
    var best = null;
    var bestLen = 0;
    for (var i = 0; i < candidates.length; i += 1) {
      var node = candidates[i];
      if (node.children && node.children.length > 0) continue;
      var txt = String(node.textContent || '').trim();
      if (txt.length > bestLen) {
        bestLen = txt.length;
        best = node;
      }
    }
    return bestLen > 1 ? best : el;
  }

  function buildOptionSignature(el) {
    var rootCls = getNonVariantTokens(el).slice().sort().join(' ');
    var label = findPrimaryLabelNode(el);
    var labelCls = label && label !== el ? getNonVariantTokens(label).slice().sort().join(' ') : '';
    return rootCls + '||' + labelCls;
  }

  // ---------------------------------------------------------------------------
  // Multi-Tier Option State Classifier
  // ---------------------------------------------------------------------------
  function classifyExplicitAttr(el) {
    var truthyAttrs = ['aria-checked', 'aria-selected', 'aria-pressed', 'data-selected', 'data-checked', 'data-active'];
    var hasExplicitFalse = false;

    for (var i = 0; i < truthyAttrs.length; i += 1) {
      var attr = truthyAttrs[i];
      if (!el.hasAttribute(attr)) continue;
      var val = String(el.getAttribute(attr) || '').trim().toLowerCase();
      if (val === 'true' || (val === '' && (attr === 'data-selected' || attr === 'data-checked'))) {
        return { state: 'selected', source: 'attr:' + attr };
      }
      if (val === 'false') {
        hasExplicitFalse = true;
      }
    }

    if (el.hasAttribute('data-state')) {
      var ds = String(el.getAttribute('data-state') || '').trim().toLowerCase();
      if (ds === 'checked' || ds === 'on' || ds === 'selected' || ds === 'active') {
        return { state: 'selected', source: 'attr:data-state=' + ds };
      }
      if (ds === 'unchecked' || ds === 'off' || ds === 'unselected' || ds === 'inactive') {
        hasExplicitFalse = true;
      }
    }

    // Descendant checkbox / radio input or ARIA widget
    var checkedChild = el.querySelector(
      'input[type="checkbox"]:checked, input[type="radio"]:checked, [role="checkbox"][aria-checked="true"], [role="radio"][aria-checked="true"], [data-state="checked"]'
    );
    if (checkedChild) {
      return { state: 'selected', source: 'child:checked' };
    }
    var uncheckedChild = el.querySelector(
      'input[type="checkbox"]:not(:checked), input[type="radio"]:not(:checked), [role="checkbox"][aria-checked="false"], [role="radio"][aria-checked="false"], [data-state="unchecked"]'
    );
    if (uncheckedChild) {
      return { state: 'unselected', source: 'child:unchecked' };
    }

    if (hasExplicitFalse) {
      return { state: 'unselected', source: 'attr:false' };
    }
    return null;
  }

  function classifyByClasses(el) {
    var tokens = getNonVariantTokens(el);
    for (var i = 0; i < tokens.length; i += 1) {
      if (SELECTED_CLASS_RE.test(tokens[i])) {
        return { state: 'selected', source: 'class:' + tokens[i] };
      }
    }
    var label = findPrimaryLabelNode(el);
    var labelTokens = label && label !== el ? getNonVariantTokens(label) : [];
    var combined = tokens.concat(labelTokens);

    var hasMuted = false;
    var hasBright = false;
    for (var j = 0; j < combined.length; j += 1) {
      if (MUTED_TEXT_CLASS_RE.test(combined[j])) hasMuted = true;
      if (BRIGHT_TEXT_CLASS_RE.test(combined[j])) hasBright = true;
    }
    if (hasMuted && !hasBright) {
      return { state: 'unselected', source: 'class:muted-text' };
    }
    if (hasBright && !hasMuted) {
      return { state: 'bright-candidate', source: 'class:bright-text' };
    }
    return null;
  }

  function measureNativeTextLuminance(el) {
    var target = findPrimaryLabelNode(el);
    if (!target || typeof W.getComputedStyle !== 'function') return null;
    try {
      var elCs = W.getComputedStyle(el);
      var tCs = target === el ? elCs : W.getComputedStyle(target);
      var parsed = parseColor(tCs.color);
      var opEl = parseFloat(elCs.opacity);
      var opT = parseFloat(tCs.opacity);
      var effOpacity = (Number.isFinite(opEl) ? opEl : 1) * (Number.isFinite(opT) ? opT : 1);
      var lum = parsed ? relLum(parsed) : 0.5;
      var effAlpha = (parsed ? parsed.a : 1) * effOpacity;
      var fw = parseInt(tCs.fontWeight, 10) || 400;
      return {
        color: tCs.color || '',
        opacity: effOpacity,
        effLum: lum * effAlpha,
        fontWeight: fw,
      };
    } catch (_) {
      return null;
    }
  }

  function classifyOptionGroup(options) {
    var results = new Array(options.length);
    var unresolvedIndices = [];
    var brightCandidateIndices = [];
    var hasKnownUnselected = false;
    var hasKnownSelected = false;

    for (var i = 0; i < options.length; i += 1) {
      var el = options[i];
      var byAttr = classifyExplicitAttr(el);
      if (byAttr) {
        results[i] = byAttr;
        if (byAttr.state === 'selected') hasKnownSelected = true;
        else hasKnownUnselected = true;
        continue;
      }
      var byCls = classifyByClasses(el);
      if (byCls) {
        if (byCls.state === 'selected') {
          results[i] = byCls;
          hasKnownSelected = true;
        } else if (byCls.state === 'unselected') {
          results[i] = byCls;
          hasKnownUnselected = true;
        } else if (byCls.state === 'bright-candidate') {
          brightCandidateIndices.push(i);
          unresolvedIndices.push(i);
        }
        continue;
      }
      unresolvedIndices.push(i);
    }

    // If some rows had muted-text and others had bright-text, resolve bright candidates as selected!
    if (brightCandidateIndices.length > 0 && hasKnownUnselected) {
      for (var b = 0; b < brightCandidateIndices.length; b += 1) {
        var bi = brightCandidateIndices[b];
        results[bi] = { state: 'selected', source: 'class:bright-vs-muted' };
        hasKnownSelected = true;
      }
      unresolvedIndices = unresolvedIndices.filter(function (idx) {
        return !results[idx];
      });
    }

    // Tier 3: Zero-flicker synchronous native computed luminance comparison for unresolved groups.
    if (unresolvedIndices.length > 0) {
      var savedStates = new Array(options.length);
      for (var s = 0; s < options.length; s += 1) {
        savedStates[s] = options[s].getAttribute(STATE_ATTR);
        if (savedStates[s] !== null) options[s].removeAttribute(STATE_ATTR);
      }

      var metrics = new Array(options.length);
      var sigs = new Array(options.length);
      var minLum = Infinity;
      var maxLum = -Infinity;
      var minFw = Infinity;
      var maxFw = -Infinity;

      for (var m = 0; m < options.length; m += 1) {
        metrics[m] = measureNativeTextLuminance(options[m]);
        sigs[m] = buildOptionSignature(options[m]);
        if (metrics[m]) {
          if (metrics[m].effLum < minLum) minLum = metrics[m].effLum;
          if (metrics[m].effLum > maxLum) maxLum = metrics[m].effLum;
          if (metrics[m].fontWeight < minFw) minFw = metrics[m].fontWeight;
          if (metrics[m].fontWeight > maxFw) maxFw = metrics[m].fontWeight;
        }
      }

      // Restore before applying new states if anything throws.
      for (var r = 0; r < options.length; r += 1) {
        if (savedStates[r] !== null) options[r].setAttribute(STATE_ATTR, savedStates[r]);
      }

      var light = isLightTheme();
      var lumSpread = Number.isFinite(maxLum - minLum) ? maxLum - minLum : 0;
      var fwSpread = Number.isFinite(maxFw - minFw) ? maxFw - minFw : 0;

      if (lumSpread >= 0.12) {
        var midLum = (minLum + maxLum) * 0.5;
        for (var u = 0; u < unresolvedIndices.length; u += 1) {
          var idx = unresolvedIndices[u];
          var mt = metrics[idx];
          if (!mt) {
            results[idx] = { state: 'unselected', source: 'fallback:no-metric' };
            continue;
          }
          var isSel = light ? mt.effLum < midLum : mt.effLum > midLum;
          results[idx] = { state: isSel ? 'selected' : 'unselected', source: light ? 'luminance:light' : 'luminance:dark' };
          if (isSel) {
            state.learnedSelectedSig = sigs[idx];
            hasKnownSelected = true;
          } else {
            state.learnedUnselectedSig = sigs[idx];
            hasKnownUnselected = true;
          }
        }
      } else if (fwSpread >= 100) {
        var midFw = (minFw + maxFw) * 0.5;
        for (var w = 0; w < unresolvedIndices.length; w += 1) {
          var widx = unresolvedIndices[w];
          var wmt = metrics[widx];
          var wSel = Boolean(wmt && wmt.fontWeight > midFw);
          results[widx] = { state: wSel ? 'selected' : 'unselected', source: 'fontWeight' };
          if (wSel) state.learnedSelectedSig = sigs[widx];
          else state.learnedUnselectedSig = sigs[widx];
        }
      } else {
        // Uniform group (either 0 selected or all selected): consult learned class signatures if available.
        for (var k = 0; k < unresolvedIndices.length; k += 1) {
          var kidx = unresolvedIndices[k];
          var sig = sigs[kidx];
          if (state.learnedSelectedSig && state.learnedSelectedSig !== state.learnedUnselectedSig && sig === state.learnedSelectedSig) {
            results[kidx] = { state: 'selected', source: 'learned-sig' };
          } else if (state.learnedUnselectedSig && sig === state.learnedUnselectedSig) {
            results[kidx] = { state: 'unselected', source: 'learned-sig' };
          } else {
            results[kidx] = { state: 'unselected', source: 'uniform-default' };
          }
        }
      }
    }

    // Learn signatures whenever both selected and unselected exist in the same group.
    if (hasKnownSelected && hasKnownUnselected) {
      for (var c = 0; c < options.length; c += 1) {
        var cSig = buildOptionSignature(options[c]);
        if (results[c] && results[c].state === 'selected') state.learnedSelectedSig = cSig;
        if (results[c] && results[c].state === 'unselected') state.learnedUnselectedSig = cSig;
      }
    }

    return results;
  }

  function scanAndTagOptions() {
    if (state.destroyed) return { count: 0, selected: 0 };
    var all = doc.querySelectorAll(OPTION_SEL);
    if (!state.enabled) {
      for (var d = 0; d < all.length; d += 1) {
        all[d].removeAttribute(STATE_ATTR);
        all[d].removeAttribute(SOURCE_ATTR);
      }
      state.lastCount = all.length;
      state.lastSelectedCount = 0;
      state.lastScanAt = Date.now();
      return { count: all.length, selected: 0 };
    }

    // Group sibling options by parent container so independent question cards never mix.
    var groups = [];
    var groupParents = [];
    for (var i = 0; i < all.length; i += 1) {
      var el = all[i];
      var parent = el.parentElement || doc.body;
      var gi = groupParents.indexOf(parent);
      if (gi < 0) {
        gi = groupParents.length;
        groupParents.push(parent);
        groups.push([]);
      }
      groups[gi].push(el);
    }

    var selectedTotal = 0;
    for (var g = 0; g < groups.length; g += 1) {
      var grp = groups[g];
      var classified = classifyOptionGroup(grp);
      for (var j = 0; j < grp.length; j += 1) {
        var item = grp[j];
        var res = classified[j] || { state: 'unselected', source: 'default' };
        if (item.getAttribute(STATE_ATTR) !== res.state) {
          item.setAttribute(STATE_ATTR, res.state);
        }
        if (item.getAttribute(SOURCE_ATTR) !== res.source) {
          item.setAttribute(SOURCE_ATTR, res.source);
        }
        if (res.state === 'selected') selectedTotal += 1;
      }
    }

    state.lastCount = all.length;
    state.lastSelectedCount = selectedTotal;
    state.lastScanAt = Date.now();
    return { count: all.length, selected: selectedTotal };
  }

  function scheduleScan() {
    if (state.destroyed || rafId) return;
    rafId = W.requestAnimationFrame(function () {
      rafId = 0;
      scanAndTagOptions();
    });
  }

  // ---------------------------------------------------------------------------
  // Style Injection & Lifecycle
  // ---------------------------------------------------------------------------
  function applyStyleElement(enabled, cssText) {
    var existing = doc.getElementById(STYLE_ID);
    if (!enabled) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      if (doc.documentElement) doc.documentElement.removeAttribute(ROOT_ATTR);
      return;
    }
    if (!existing) {
      existing = doc.createElement('style');
      existing.id = STYLE_ID;
      existing.setAttribute('data-agy-sc-version', VERSION);
      (doc.head || doc.documentElement).appendChild(existing);
    }
    if (existing.textContent !== cssText) {
      existing.textContent = cssText;
    }
    if (doc.documentElement) {
      doc.documentElement.setAttribute(ROOT_ATTR, 'on');
    }
  }

  function ensureObservers() {
    if (state.destroyed) return;
    if (!observer && W.MutationObserver && doc.body) {
      observer = new W.MutationObserver(function (mutations) {
        if (!state.enabled) return;
        for (var i = 0; i < mutations.length; i += 1) {
          var m = mutations[i];
          if (m.type === 'attributes') {
            if (m.attributeName === STATE_ATTR || m.attributeName === SOURCE_ATTR) continue;
            var t = m.target;
            if (t && t.nodeType === 1 && (t.matches(OPTION_SEL) || (typeof t.closest === 'function' && t.closest(OPTION_SEL)))) {
              scheduleScan();
              return;
            }
          } else if (m.type === 'childList') {
            if (doc.querySelector(OPTION_SEL)) {
              scheduleScan();
              return;
            }
          }
        }
      });
      observer.observe(doc.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'aria-checked', 'aria-selected', 'aria-pressed', 'data-selected', 'data-checked', 'data-state', 'data-active', 'style'],
      });
    }

    if (!interactHandler) {
      interactHandler = function () {
        if (!state.enabled) return;
        if (doc.querySelector(OPTION_SEL)) {
          scheduleScan();
          // Secondary delayed rescan for async React state transitions.
          W.setTimeout(scheduleScan, 45);
        }
      };
      doc.addEventListener('click', interactHandler, true);
      doc.addEventListener('keydown', interactHandler, true);
    }

    if (!keyHandler) {
      keyHandler = function (ev) {
        if (ev && ev.ctrlKey && ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 'c') {
          api.destroy();
        }
      };
      W.addEventListener('keydown', keyHandler, true);
    }
  }

  function inspectCurrentOptions() {
    var all = doc.querySelectorAll(OPTION_SEL);
    var items = [];
    for (var i = 0; i < all.length; i += 1) {
      var el = all[i];
      var label = findPrimaryLabelNode(el);
      var cs = typeof W.getComputedStyle === 'function' ? W.getComputedStyle(el) : null;
      var lcs = label && typeof W.getComputedStyle === 'function' ? W.getComputedStyle(label) : cs;
      var attrs = {};
      var checkAttrs = ['role', 'aria-checked', 'aria-selected', 'aria-pressed', 'data-selected', 'data-checked', 'data-state', 'data-active'];
      for (var a = 0; a < checkAttrs.length; a += 1) {
        if (el.hasAttribute(checkAttrs[a])) attrs[checkAttrs[a]] = el.getAttribute(checkAttrs[a]);
      }
      items.push({
        index: i,
        tag: String(el.tagName || '').toLowerCase(),
        text: String(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        detectedState: el.getAttribute(STATE_ATTR) || 'none',
        detectionSource: el.getAttribute(SOURCE_ATTR) || 'none',
        attrs: attrs,
        className: typeof el.className === 'string' ? el.className.slice(0, 200) : '',
        labelClassName: label && label !== el && typeof label.className === 'string' ? label.className.slice(0, 160) : '',
        computedTextColor: lcs ? lcs.color : '',
        computedBgColor: cs ? cs.backgroundColor : '',
        computedBorderColor: cs ? cs.borderColor : '',
        computedOpacity: cs ? cs.opacity : '',
      });
    }
    return {
      ok: true,
      version: VERSION,
      enabled: state.enabled,
      theme: isLightTheme() ? 'light' : 'dark',
      prismDetected: Boolean(doc.getElementById('agy-prism-css') || (doc.documentElement && doc.documentElement.hasAttribute('data-agy-prism-skin'))),
      optionCount: items.length,
      selectedCount: items.filter(function (x) { return x.detectedState === 'selected'; }).length,
      learnedSelectedSig: state.learnedSelectedSig,
      learnedUnselectedSig: state.learnedUnselectedSig,
      items: items,
    };
  }

  var api = {
    version: VERSION,
    applyPayload: function (payload) {
      if (state.destroyed) return api.status();
      var p = payload && typeof payload === 'object' ? payload : {};
      state.enabled = Boolean(p.enabled);
      state.cssText = typeof p.cssText === 'string' ? p.cssText : '';
      applyStyleElement(state.enabled, state.cssText);
      ensureObservers();
      scanAndTagOptions();
      return api.status();
    },
    rescan: function () {
      return scanAndTagOptions();
    },
    inspect: function () {
      scanAndTagOptions();
      return inspectCurrentOptions();
    },
    status: function () {
      return {
        installed: true,
        version: VERSION,
        enabled: state.enabled,
        optionCount: state.lastCount,
        selectedCount: state.lastSelectedCount,
        lastScanAt: state.lastScanAt,
        prismDetected: Boolean(doc.getElementById('agy-prism-css') || (doc.documentElement && doc.documentElement.hasAttribute('data-agy-prism-skin'))),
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
      if (interactHandler) {
        try {
          doc.removeEventListener('click', interactHandler, true);
          doc.removeEventListener('keydown', interactHandler, true);
        } catch (_) {}
        interactHandler = null;
      }
      if (keyHandler) {
        try { W.removeEventListener('keydown', keyHandler, true); } catch (_) {}
        keyHandler = null;
      }
      applyStyleElement(false, '');
      var all = doc.querySelectorAll(OPTION_SEL);
      for (var i = 0; i < all.length; i += 1) {
        all[i].removeAttribute(STATE_ATTR);
        all[i].removeAttribute(SOURCE_ATTR);
      }
      if (W[GLOBAL_KEY] === api) {
        try { delete W[GLOBAL_KEY]; } catch (_) { W[GLOBAL_KEY] = null; }
      }
      return { destroyed: true };
    },
  };

  W[GLOBAL_KEY] = api;
  if (W.__AGY_SC_BOOT_PAYLOAD__) {
    api.applyPayload(W.__AGY_SC_BOOT_PAYLOAD__);
  }
  return api.status();
})();
