// Self-contained ES2020 host injector for agy-approval-zh (v1.0.1).
// - Zero app.asar edits, zero DOM child insertions, zero React text-node mutations.
// - Renders Traditional Chinese bilingual annotations via `data-agy-azh-zh` + CSS `::after`.
// - Handles React flex-gap text concatenation ("1Yes, allow this time", sibling spans/code).
// - Never collides with agy-select-contrast's ::after badge on [data-testid="ask-question-option"].
// - Emergency strip hotkey: Ctrl+Alt+Shift+Z.
//
// Exposes `window.__agyApprovalZh = { version, applyPayload, applyTranslations, drainPending, rescan, inspect, destroy, status }`.
(function agyApprovalZhMain() {
  'use strict';

  var VERSION = '1.0.1';
  var W = typeof window !== 'undefined' ? window : null;
  if (!W || !W.document) return { installed: false, reason: 'no-window' };
  try {
    if (W.top && W !== W.top) return { installed: false, reason: 'subframe' };
  } catch (_) {}

  var doc = W.document;
  var GLOBAL_KEY = '__agyApprovalZh';
  var STYLE_ID = 'agy-approval-zh-css';
  var ROOT_ATTR = 'data-agy-azh-enabled';
  var ZH_ATTR = 'data-agy-azh-zh';
  var KIND_ATTR = 'data-agy-azh-kind';
  var RISK_ATTR = 'data-agy-azh-risk';
  var HASH_ATTR = 'data-agy-azh-hash';
  var PENDING_ATTR = 'data-agy-azh-pending';
  var ASK_OPT_SEL = '[data-testid="ask-question-option"]';
  var OPTION_SEL = '[data-testid="ask-question-option"], [role="option"], [role="radio"], button';

  // Cleanly hand off on hot reload (different versions destroy old instance first).
  var prev = W[GLOBAL_KEY];
  if (prev && typeof prev === 'object' && prev.version === VERSION && typeof prev.applyPayload === 'function') {
    if (W.__AGY_AZH_BOOT_PAYLOAD__) {
      try {
        prev.applyPayload(W.__AGY_AZH_BOOT_PAYLOAD__);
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
    compactCommand: true,
    showRiskBadges: true,
    dynamicEnabled: false,
    titleRules: [],
    optionRules: [],
    riskRules: [],
    customDictionary: [],
    translations: Object.create(null), // hash -> zhText
    pendingMap: Object.create(null), // hash -> rawText
    lastScanAt: 0,
    lastAnnotatedCount: 0,
    lastCardCount: 0,
    destroyed: false,
  };

  var observer = null;
  var rafId = 0;
  var keyHandler = null;
  var interactHandler = null;

  // ---------------------------------------------------------------------------
  // Text Normalization, Spaced Extraction, Hash & Rule Matching
  // ---------------------------------------------------------------------------
  function normText(raw) {
    return String(raw || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Strips leading 1-2 digit shortcut badges even with zero whitespace ("1Yes, allow this time").
  function stripLeadingIndex(text) {
    return normText(text).replace(/^\d{1,2}(?:[.)、])?\s*(?=[A-Za-z])/, '').trim();
  }

  // Joins descendant text nodes with single spaces to recover logical word boundaries
  // across React flex-gap sibling spans/code elements without causing layout reflow.
  function extractSpacedText(el) {
    if (!el) return '';
    var parts = [];
    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        var tv = String(node.nodeValue || '').trim();
        if (tv) parts.push(tv);
        return;
      }
      var tag = String(node.tagName || '').toUpperCase();
      if (tag === 'SVG' || tag === 'PATH' || tag === 'STYLE' || tag === 'SCRIPT') return;
      if (node.childNodes && node.childNodes.length > 0) {
        for (var i = 0; i < node.childNodes.length; i += 1) {
          walk(node.childNodes[i]);
        }
        return;
      }
      if (node.children && node.children.length > 0) {
        for (var j = 0; j < node.children.length; j += 1) {
          walk(node.children[j]);
        }
        return;
      }
      var leaf = String(node.textContent || '').trim();
      if (leaf) parts.push(leaf);
    }
    walk(el);
    return parts.length > 0 ? normText(parts.join(' ')) : normText(el.textContent);
  }

  function fnv1aHash(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return 'h' + (h >>> 0).toString(16).padStart(8, '0') + '_' + str.length;
  }

  function compileRuleList(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i += 1) {
      var r = list[i];
      if (!r || !r.pattern) continue;
      try {
        out.push({
          id: r.id || 'r' + i,
          re: new RegExp(r.pattern, r.flags || 'i'),
          replacement: String(r.replacement || ''),
          compactReplacement: String(r.compactReplacement || r.replacement || ''),
          labelZh: String(r.labelZh || ''),
          optionWidgetOnly: Boolean(r.optionWidgetOnly),
        });
      } catch (_) {}
    }
    return out;
  }

  function compileCustomList(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i];
      if (!item || item.enabled === false || !item.match || !item.replacement) continue;
      var compiled = null;
      if (item.isRegex) {
        try {
          compiled = new RegExp(item.match, 'i');
        } catch (_) {
          continue;
        }
      }
      out.push({
        id: item.id || 'c' + i,
        scope: item.scope || 'all',
        isRegex: Boolean(item.isRegex),
        matchNorm: normText(item.match).toLowerCase(),
        re: compiled,
        replacement: String(item.replacement),
      });
    }
    return out;
  }

  function matchStatic(rawText, scope, isOptionWidget) {
    var text = scope === 'option' ? stripLeadingIndex(rawText) : normText(rawText);
    if (!text) return null;

    for (var c = 0; c < state.customDictionary.length; c += 1) {
      var ce = state.customDictionary[c];
      if (ce.scope !== 'all' && ce.scope !== scope) continue;
      if (ce.isRegex && ce.re) {
        if (ce.re.test(text)) {
          return { text: text.replace(ce.re, ce.replacement), source: 'custom:' + ce.id, matchedText: text };
        }
      } else if (ce.matchNorm === text.toLowerCase()) {
        return { text: ce.replacement, source: 'custom:' + ce.id, matchedText: text };
      }
    }

    var rules = scope === 'title' ? state.titleRules : state.optionRules;
    for (var i = 0; i < rules.length; i += 1) {
      var r = rules[i];
      if (r.optionWidgetOnly && !isOptionWidget) continue;
      if (r.re.test(text)) {
        var tpl = state.compactCommand ? r.compactReplacement : r.replacement;
        return { text: text.replace(r.re, tpl), source: 'builtin:' + r.id, matchedText: text };
      }
    }
    return null;
  }

  function isAskOptionWidget(el) {
    if (!el || typeof el.getAttribute !== 'function') return false;
    if (el.getAttribute('data-testid') === 'ask-question-option') return true;
    var role = String(el.getAttribute('role') || '').toLowerCase();
    return role === 'option' || role === 'radio';
  }

  function matchOptionElement(el) {
    var raw = normText(el.textContent);
    if (!raw || raw.length > 460) return null;
    var widget = isAskOptionWidget(el);
    var cleanRaw = stripLeadingIndex(raw);
    var m = matchStatic(cleanRaw, 'option', widget);
    if (m) return { match: m, cleanText: cleanRaw, rawText: raw, spacedText: cleanRaw };

    var spaced = extractSpacedText(el);
    var cleanSpaced = stripLeadingIndex(spaced);
    if (cleanSpaced && cleanSpaced !== cleanRaw) {
      var m2 = matchStatic(cleanSpaced, 'option', widget);
      if (m2) return { match: m2, cleanText: cleanSpaced, rawText: raw, spacedText: cleanSpaced };
    }
    return null;
  }

  function detectRiskBadges(rawText) {
    var text = normText(rawText);
    if (!text) return [];
    var hits = [];
    for (var i = 0; i < state.riskRules.length; i += 1) {
      var r = state.riskRules[i];
      if (r.re.test(text)) hits.push(r.labelZh);
    }
    return hits;
  }

  function looksLikeEnglishRisk(rawText) {
    var text = normText(rawText);
    if (text.length < 24 || text.length > 1200) return false;
    var cjk = text.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g);
    if (cjk && cjk.length >= 6) return false;
    var latin = text.match(/[A-Za-z]/g);
    if (!latin || latin.length < 18) return false;
    if (text.split(/\s+/).length < 4) return false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // DOM Targeting Helpers (React-Safe: Attributes Only, Zero Text/Child Edits)
  // ---------------------------------------------------------------------------
  function setAnnotation(el, zhText, kind, extra) {
    if (!el) return;
    if (el.getAttribute(ZH_ATTR) !== zhText) el.setAttribute(ZH_ATTR, zhText);
    if (el.getAttribute(KIND_ATTR) !== kind) el.setAttribute(KIND_ATTR, kind);
    if (extra && extra.risk) {
      if (el.getAttribute(RISK_ATTR) !== extra.risk) el.setAttribute(RISK_ATTR, extra.risk);
    } else if (el.hasAttribute(RISK_ATTR)) {
      el.removeAttribute(RISK_ATTR);
    }
    if (extra && extra.hash) {
      if (el.getAttribute(HASH_ATTR) !== extra.hash) el.setAttribute(HASH_ATTR, extra.hash);
    } else if (el.hasAttribute(HASH_ATTR)) {
      el.removeAttribute(HASH_ATTR);
    }
    if (extra && extra.pending) {
      if (el.getAttribute(PENDING_ATTR) !== '1') el.setAttribute(PENDING_ATTR, '1');
    } else if (el.hasAttribute(PENDING_ATTR)) {
      el.removeAttribute(PENDING_ATTR);
    }
  }

  function clearAnnotation(el) {
    if (!el) return;
    el.removeAttribute(ZH_ATTR);
    el.removeAttribute(KIND_ATTR);
    el.removeAttribute(RISK_ATTR);
    el.removeAttribute(HASH_ATTR);
    el.removeAttribute(PENDING_ATTR);
  }

  function clearAllAnnotations() {
    var tagged = doc.querySelectorAll('[' + ZH_ATTR + ']');
    for (var i = 0; i < tagged.length; i += 1) {
      clearAnnotation(tagged[i]);
    }
  }

  // Picks an inner text container so we NEVER collide with agy-select-contrast's
  // ::after check-circle badge on [data-testid="ask-question-option"].
  function findOptionTextTarget(optEl, expectedCleanText) {
    if (!optEl || typeof optEl.querySelectorAll !== 'function') return optEl;
    var candidates = optEl.querySelectorAll('div, span, p, label');
    var exactBest = null;
    var longestNonBadge = null;
    var longestLen = 0;

    for (var i = 0; i < candidates.length; i += 1) {
      var node = candidates[i];
      var raw = stripLeadingIndex(normText(node.textContent));
      var spaced = stripLeadingIndex(extractSpacedText(node));
      if (raw === expectedCleanText || spaced === expectedCleanText) {
        exactBest = node; // deeper matching child wins over outer wrapper
        continue;
      }
      var plain = normText(node.textContent);
      // Skip 1-2 digit shortcut badges like "1", "2", "4"
      if (!plain || /^\d{1,2}$/.test(plain)) continue;
      if (plain.length >= longestLen) {
        longestLen = plain.length;
        longestNonBadge = node;
      }
    }

    if (exactBest) return exactBest;
    if (longestNonBadge) return longestNonBadge;
    // Never attach directly to [data-testid="ask-question-option"] if avoidable
    if (typeof optEl.getAttribute === 'function' && optEl.getAttribute('data-testid') === 'ask-question-option') {
      return null;
    }
    return optEl;
  }

  function findEnclosingCard(optionElements) {
    if (!optionElements || optionElements.length === 0) return null;
    var cur = optionElements[0].parentElement;
    var best = cur;
    for (var depth = 0; depth < 6 && cur && cur !== doc.body && cur !== doc.documentElement; depth += 1) {
      best = cur;
      var textLen = normText(cur.textContent).length;
      if (textLen > 2800) break;
      var curText = extractSpacedText(cur);
      if (/\b(?:Allow|Confirm|Approve|Do\s+you\s+want\s+to)\s+.+?\?/i.test(curText)) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return best;
  }

  function isInsideAnyOption(el, optionSet) {
    var cur = el;
    while (cur && cur !== doc.body) {
      if (optionSet.indexOf(cur) >= 0) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function isCodeContainer(el) {
    var cur = el;
    while (cur && cur !== doc.body) {
      var tag = String(cur.tagName || '').toUpperCase();
      if (tag === 'CODE' || tag === 'PRE') return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function scanApprovalDialogs() {
    if (state.destroyed) return { cards: 0, annotated: 0 };
    if (!state.enabled) {
      clearAllAnnotations();
      state.lastCardCount = 0;
      state.lastAnnotatedCount = 0;
      state.lastScanAt = Date.now();
      return { cards: 0, annotated: 0 };
    }

    var activeNodes = [];
    var matchedOptions = [];
    var candidates = doc.querySelectorAll(OPTION_SEL);

    for (var i = 0; i < candidates.length; i += 1) {
      var el = candidates[i];
      var res = matchOptionElement(el);
      if (!res) continue;
      var target = findOptionTextTarget(el, res.cleanText);
      if (!target) continue;
      setAnnotation(target, res.match.text, 'option');
      if (activeNodes.indexOf(target) < 0) activeNodes.push(target);
      matchedOptions.push(el);
    }

    // Group options (including unmatched ask-question-option widgets so titles/risks still scan)
    var seedOptions = matchedOptions.slice();
    var allAskOpts = doc.querySelectorAll(ASK_OPT_SEL);
    for (var a = 0; a < allAskOpts.length; a += 1) {
      if (seedOptions.indexOf(allAskOpts[a]) < 0) {
        seedOptions.push(allAskOpts[a]);
      }
    }

    var groups = [];
    var groupParents = [];
    for (var g = 0; g < seedOptions.length; g += 1) {
      var p = seedOptions[g].parentElement || doc.body;
      var gi = groupParents.indexOf(p);
      if (gi < 0) {
        gi = groupParents.length;
        groupParents.push(p);
        groups.push([]);
      }
      groups[gi].push(seedOptions[g]);
    }

    var cardCount = 0;
    var scannedCards = [];
    for (var c = 0; c < groups.length; c += 1) {
      var card = findEnclosingCard(groups[c]);
      if (!card || typeof card.querySelectorAll !== 'function' || scannedCards.indexOf(card) >= 0) continue;
      scannedCards.push(card);

      var blocks = card.querySelectorAll('h1, h2, h3, h4, p, div, span');
      var titleAnnotated = false;
      var riskAnnotated = false;
      var cardHasApprovalSignal = matchedOptions.some(function (o) {
        return groups[c].indexOf(o) >= 0;
      });

      for (var b = 0; b < blocks.length; b += 1) {
        var node = blocks[b];
        if (isInsideAnyOption(node, groups[c]) || isCodeContainer(node)) continue;
        var nodeText = normText(node.textContent);
        if (!nodeText) continue;

        var hasSameTextChild = false;
        if (node.children && node.children.length > 0) {
          for (var ch = 0; ch < node.children.length; ch += 1) {
            if (normText(node.children[ch].textContent) === nodeText) {
              hasSameTextChild = true;
              break;
            }
          }
        }
        if (hasSameTextChild) continue;

        // 1. Title check
        if (!titleAnnotated && nodeText.length <= 200) {
          var spacedTitle = extractSpacedText(node);
          var tm = matchStatic(nodeText, 'title', false) || (spacedTitle !== nodeText ? matchStatic(spacedTitle, 'title', false) : null);
          if (tm) {
            setAnnotation(node, tm.text, 'title');
            if (activeNodes.indexOf(node) < 0) activeNodes.push(node);
            titleAnnotated = true;
            cardHasApprovalSignal = true;
            continue;
          }
        }

        // 2. Dynamic English risk description check (only when card is a confirmed approval dialog)
        if (cardHasApprovalSignal && !riskAnnotated && looksLikeEnglishRisk(nodeText)) {
          if (/^(?:python|node|npm|pnpm|git|powershell|cmd|bash|sh)\s+/i.test(nodeText)) continue;
          var badges = state.showRiskBadges ? detectRiskBadges(nodeText) : [];
          var badgeLine = badges.length > 0 ? '⚠ 風險提示：' + badges.join('、') : '';
          var hash = fnv1aHash(nodeText);

          if (state.dynamicEnabled) {
            var translated = state.translations[hash];
            if (translated) {
              var combined = badgeLine ? badgeLine + '\n' + translated : translated;
              setAnnotation(node, combined, 'risk', {
                risk: badges.length > 0 ? 'high' : '',
                hash: hash,
                pending: false,
              });
              if (activeNodes.indexOf(node) < 0) activeNodes.push(node);
              riskAnnotated = true;
            } else {
              state.pendingMap[hash] = nodeText;
              var pendingText = badgeLine ? badgeLine + '\n繁中翻譯中…' : '繁中翻譯中…';
              setAnnotation(node, pendingText, 'risk', {
                risk: badges.length > 0 ? 'high' : '',
                hash: hash,
                pending: true,
              });
              if (activeNodes.indexOf(node) < 0) activeNodes.push(node);
              riskAnnotated = true;
            }
          } else if (badgeLine) {
            setAnnotation(node, badgeLine, 'risk', { risk: 'high', hash: hash, pending: false });
            if (activeNodes.indexOf(node) < 0) activeNodes.push(node);
            riskAnnotated = true;
          }
        }
      }

      if (cardHasApprovalSignal) cardCount += 1;
    }

    // Remove stale annotations from nodes no longer matched
    var allTagged = doc.querySelectorAll('[' + ZH_ATTR + ']');
    for (var s = 0; s < allTagged.length; s += 1) {
      if (activeNodes.indexOf(allTagged[s]) < 0) {
        clearAnnotation(allTagged[s]);
      }
    }

    state.lastCardCount = cardCount;
    state.lastAnnotatedCount = activeNodes.length;
    state.lastScanAt = Date.now();
    return { cards: cardCount, annotated: activeNodes.length };
  }

  function scheduleScan() {
    if (state.destroyed || rafId) return;
    rafId = W.requestAnimationFrame(function () {
      rafId = 0;
      scanApprovalDialogs();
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
      existing.setAttribute('data-agy-azh-version', VERSION);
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
          if (m.type === 'characterData') {
            scheduleScan();
            return;
          }
          if (m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
            scheduleScan();
            return;
          }
        }
      });
      observer.observe(doc.body, { subtree: true, childList: true, characterData: true });
    }

    if (!interactHandler) {
      interactHandler = function () {
        if (!state.enabled) return;
        if (doc.querySelector && doc.querySelector(ASK_OPT_SEL)) {
          scheduleScan();
          if (typeof W.setTimeout === 'function') W.setTimeout(scheduleScan, 60);
        }
      };
      if (typeof doc.addEventListener === 'function') {
        doc.addEventListener('click', interactHandler, true);
        doc.addEventListener('keydown', interactHandler, true);
      }
    }

    if (!keyHandler) {
      keyHandler = function (ev) {
        if (ev && ev.ctrlKey && ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 'z') {
          api.destroy();
        }
      };
      W.addEventListener('keydown', keyHandler, true);
    }
  }

  function inspectLiveDom() {
    scanApprovalDialogs();
    var tagged = doc.querySelectorAll('[' + ZH_ATTR + ']');
    var items = [];
    for (var i = 0; i < tagged.length; i += 1) {
      var el = tagged[i];
      items.push({
        index: i,
        tag: String(el.tagName || '').toLowerCase(),
        kind: el.getAttribute(KIND_ATTR) || '',
        risk: el.getAttribute(RISK_ATTR) || '',
        pending: el.getAttribute(PENDING_ATTR) === '1',
        originalText: normText(el.textContent).slice(0, 140),
        zhText: String(el.getAttribute(ZH_ATTR) || '').slice(0, 180),
      });
    }

    // Also report every [data-testid="ask-question-option"] on screen (matched or unmatched)
    var rawAskOpts = doc.querySelectorAll(ASK_OPT_SEL);
    var askQuestionOptions = [];
    for (var k = 0; k < rawAskOpts.length; k += 1) {
      var opt = rawAskOpts[k];
      var raw = normText(opt.textContent);
      var spaced = extractSpacedText(opt);
      var matchedRes = matchOptionElement(opt);
      var target = matchedRes ? findOptionTextTarget(opt, matchedRes.cleanText) : null;
      askQuestionOptions.push({
        index: k,
        rawText: raw.slice(0, 140),
        spacedText: spaced.slice(0, 140),
        cleanText: stripLeadingIndex(spaced).slice(0, 140),
        matched: Boolean(matchedRes),
        matchedSource: matchedRes ? matchedRes.match.source : null,
        targetTag: target ? String(target.tagName || '').toLowerCase() : null,
        annotatedZh: target ? String(target.getAttribute(ZH_ATTR) || '').slice(0, 140) : '',
        childCount: opt.children ? opt.children.length : 0,
      });
    }

    return {
      ok: true,
      version: VERSION,
      enabled: state.enabled,
      dynamicEnabled: state.dynamicEnabled,
      cardCount: state.lastCardCount,
      annotatedCount: items.length,
      pendingCount: Object.keys(state.pendingMap).length,
      prismDetected: Boolean(doc.getElementById('agy-prism-css')),
      selectContrastDetected: Boolean(doc.getElementById('agy-select-contrast-css')),
      items: items,
      askQuestionOptions: askQuestionOptions,
    };
  }

  var api = {
    version: VERSION,
    applyPayload: function (payload) {
      if (state.destroyed) return api.status();
      var p = payload && typeof payload === 'object' ? payload : {};
      state.enabled = Boolean(p.enabled);
      state.cssText = typeof p.cssText === 'string' ? p.cssText : '';
      state.compactCommand = p.compactCommand !== false;
      state.showRiskBadges = p.showRiskBadges !== false;
      state.dynamicEnabled = Boolean(p.dynamicEnabled);
      if (p.rules && typeof p.rules === 'object') {
        state.titleRules = compileRuleList(p.rules.titleRules);
        state.optionRules = compileRuleList(p.rules.optionRules);
        state.riskRules = compileRuleList(p.rules.riskRules);
        state.customDictionary = compileCustomList(p.rules.customDictionary);
      }
      if (p.translations && typeof p.translations === 'object') {
        var keys = Object.keys(p.translations);
        for (var i = 0; i < keys.length; i += 1) {
          state.translations[keys[i]] = String(p.translations[keys[i]]);
          delete state.pendingMap[keys[i]];
        }
      }
      applyStyleElement(state.enabled, state.cssText);
      ensureObservers();
      scanApprovalDialogs();
      return api.status();
    },
    applyTranslations: function (map) {
      if (state.destroyed || !map || typeof map !== 'object') return api.status();
      var keys = Object.keys(map);
      for (var i = 0; i < keys.length; i += 1) {
        var k = keys[i];
        state.translations[k] = String(map[k]);
        delete state.pendingMap[k];
      }
      scanApprovalDialogs();
      return api.status();
    },
    drainPending: function () {
      var list = [];
      var keys = Object.keys(state.pendingMap);
      for (var i = 0; i < keys.length; i += 1) {
        var k = keys[i];
        list.push({ hash: k, text: state.pendingMap[k] });
        delete state.pendingMap[k];
      }
      return list;
    },
    rescan: function () {
      return scanApprovalDialogs();
    },
    inspect: function () {
      return inspectLiveDom();
    },
    status: function () {
      return {
        installed: true,
        version: VERSION,
        enabled: state.enabled,
        dynamicEnabled: state.dynamicEnabled,
        cardCount: state.lastCardCount,
        annotatedCount: state.lastAnnotatedCount,
        pendingCount: Object.keys(state.pendingMap).length,
        lastScanAt: state.lastScanAt,
        prismDetected: Boolean(doc.getElementById('agy-prism-css')),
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
      if (interactHandler && typeof doc.removeEventListener === 'function') {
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
      clearAllAnnotations();
      if (W[GLOBAL_KEY] === api) {
        try { delete W[GLOBAL_KEY]; } catch (_) { W[GLOBAL_KEY] = null; }
      }
      return { destroyed: true };
    },
  };

  W[GLOBAL_KEY] = api;
  if (W.__AGY_AZH_BOOT_PAYLOAD__) {
    api.applyPayload(W.__AGY_AZH_BOOT_PAYLOAD__);
  }
  return api.status();
})();
