// Built-in Traditional Chinese static dictionary, regex templates, and deterministic
// high-risk keyword detectors for agy-approval-zh v1.0.1 (Layer 2: 0ms offline engine).

export const BUILTIN_TITLE_RULES = Object.freeze([
  {
    id: 'title-allow-running',
    pattern: '^Allow\\s+(?:running|executing)\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許執行「$1」嗎？',
    compactReplacement: '允許執行「$1」嗎？',
  },
  {
    id: 'title-allow-access-to',
    pattern: '^Allow\\s+(?:access(?:ing)?\\s+to|accessing)\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許存取「$1」嗎？',
    compactReplacement: '允許存取「$1」嗎？',
  },
  {
    id: 'title-allow-reading',
    pattern: '^Allow\\s+reading\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許讀取「$1」嗎？',
    compactReplacement: '允許讀取「$1」嗎？',
  },
  {
    id: 'title-allow-writing',
    pattern: '^Allow\\s+(?:writing|editing|modifying|updating)\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許編輯／寫入「$1」嗎？',
    compactReplacement: '允許編輯／寫入「$1」嗎？',
  },
  {
    id: 'title-allow-deleting',
    pattern: '^Allow\\s+(?:deleting|removing)\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許刪除「$1」嗎？',
    compactReplacement: '允許刪除「$1」嗎？',
  },
  {
    id: 'title-allow-opening',
    pattern: '^Allow\\s+(?:opening|navigating\\s+to|visiting)\\s+(.+?)\\??$',
    flags: 'i',
    replacement: '允許開啟「$1」嗎？',
    compactReplacement: '允許開啟「$1」嗎？',
  },
  {
    id: 'title-run-command',
    pattern: '^(?:Allow|Run)\\s+(?:this\\s+)?command\\??$',
    flags: 'i',
    replacement: '允許執行此指令嗎？',
    compactReplacement: '允許執行此指令嗎？',
  },
  {
    id: 'title-file-access',
    pattern: '^Allow\\s+(?:non-workspace\\s+)?file\\s+access\\??$',
    flags: 'i',
    replacement: '允許檔案存取嗎？',
    compactReplacement: '允許檔案存取嗎？',
  },
  {
    id: 'title-network-access',
    pattern: '^Allow\\s+(?:network|internet)\\s+access\\??$',
    flags: 'i',
    replacement: '允許網路連線嗎？',
    compactReplacement: '允許網路連線嗎？',
  },
  {
    id: 'title-browser-access',
    pattern: '^Allow\\s+browser\\s+(?:access|action|control)\\??$',
    flags: 'i',
    replacement: '允許瀏覽器操作嗎？',
    compactReplacement: '允許瀏覽器操作嗎？',
  },
  {
    id: 'title-do-you-want',
    pattern: '^Do\\s+you\\s+want\\s+to\\s+(.+?)\\?$',
    flags: 'i',
    replacement: '是否要「$1」？',
    compactReplacement: '是否要「$1」？',
  },
  {
    id: 'title-confirm',
    pattern: '^Confirm\\s+(.+?)\\?$',
    flags: 'i',
    replacement: '確認「$1」嗎？',
    compactReplacement: '確認「$1」嗎？',
  },
  {
    id: 'title-approve',
    pattern: '^Approve\\s+(.+?)\\?$',
    flags: 'i',
    replacement: '核准「$1」嗎？',
    compactReplacement: '核准「$1」嗎？',
  },
  {
    id: 'title-permission-required',
    pattern: '^(?:Permission|Approval)\\s+required$',
    flags: 'i',
    replacement: '需要權限確認',
    compactReplacement: '需要權限確認',
  },
  {
    id: 'title-allow-generic',
    pattern: '^Allow\\s+(.+?)\\?$',
    flags: 'i',
    replacement: '允許「$1」嗎？',
    compactReplacement: '允許「$1」嗎？',
  },
]);

// Note: Regexes allow flexible whitespace (\s*) around inline code/quotes/parentheses
// so React flex-gap sibling spans without literal spaces still match cleanly.
export const BUILTIN_OPTION_RULES = Object.freeze([
  {
    id: 'opt-yes-this-time',
    pattern: '^Yes,\\s*allow\\s+(?:this\\s+time|once)$',
    flags: 'i',
    replacement: '是，僅允許這一次',
    compactReplacement: '是，僅允許這一次',
  },
  {
    id: 'opt-yes-always-in-convo',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s*(.+?)\\s*(?:in|for)\\s+this\\s+conversation$',
    flags: 'i',
    replacement: '是，且在此對話中一律允許 $1',
    compactReplacement: '是，且在此對話中一律允許此指令',
  },
  {
    id: 'opt-yes-always-in-workspace',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s*(.+?)\\s*(?:in|for)\\s+this\\s+workspace$',
    flags: 'i',
    replacement: '是，且在此工作區一律允許 $1',
    compactReplacement: '是，且在此工作區一律允許此項目',
  },
  {
    id: 'opt-yes-always-for-session',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s*(.+?)\\s*(?:for|in)\\s+this\\s+session$',
    flags: 'i',
    replacement: '是，且在此工作階段一律允許 $1',
    compactReplacement: '是，且在此工作階段一律允許此項目',
  },
  {
    id: 'opt-yes-always-in-convo-bare',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s+(?:in|for)\\s+this\\s+conversation$',
    flags: 'i',
    replacement: '是，且在此對話中一律允許',
    compactReplacement: '是，且在此對話中一律允許',
  },
  {
    id: 'opt-yes-always-in-workspace-bare',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s+(?:in|for)\\s+this\\s+workspace$',
    flags: 'i',
    replacement: '是，且在此工作區一律允許',
    compactReplacement: '是，且在此工作區一律允許',
  },
  {
    id: 'opt-yes-always-for-session-bare',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s+(?:for|in)\\s+this\\s+session$',
    flags: 'i',
    replacement: '是，且在此工作階段一律允許',
    compactReplacement: '是，且在此工作階段一律允許',
  },
  {
    id: 'opt-yes-always-global',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow\\s*(.+)$',
    flags: 'i',
    replacement: '是，且永久一律允許 $1',
    compactReplacement: '是，且永久一律允許此指令',
  },
  {
    id: 'opt-yes-always-bare',
    pattern: '^Yes,\\s*(?:and\\s+)?always\\s+allow$',
    flags: 'i',
    replacement: '是，永久一律允許',
    compactReplacement: '是，永久一律允許',
  },
  {
    id: 'opt-yes-allow-in-convo',
    pattern: '^Yes,\\s*allow\\s+(?:in|for)\\s+this\\s+conversation$',
    flags: 'i',
    replacement: '是，在此對話中允許',
    compactReplacement: '是，在此對話中允許',
  },
  {
    id: 'opt-yes-allow-in-workspace',
    pattern: '^Yes,\\s*allow\\s+(?:in|for)\\s+this\\s+workspace$',
    flags: 'i',
    replacement: '是，在此工作區允許',
    compactReplacement: '是，在此工作區允許',
  },
  {
    id: 'opt-yes-allow-for-session',
    pattern: '^Yes,\\s*allow\\s+(?:for|in)\\s+this\\s+session$',
    flags: 'i',
    replacement: '是，在此工作階段允許',
    compactReplacement: '是，在此工作階段允許',
  },
  {
    id: 'opt-yes-allow-target',
    pattern: '^Yes,\\s*allow\\s+(.+)$',
    flags: 'i',
    replacement: '是，允許 $1',
    compactReplacement: '是，允許此項目',
  },
  {
    id: 'opt-allow-once',
    pattern: '^Allow\\s+(?:once|this\\s+time)$',
    flags: 'i',
    replacement: '僅允許這一次',
    compactReplacement: '僅允許這一次',
  },
  {
    id: 'opt-allow-in-convo',
    pattern: '^(?:Always\\s+)?allow\\s+(?:in|for)\\s+this\\s+conversation$',
    flags: 'i',
    replacement: '在此對話中一律允許',
    compactReplacement: '在此對話中一律允許',
  },
  {
    id: 'opt-allow-in-workspace',
    pattern: '^(?:Always\\s+)?allow\\s+(?:in|for)\\s+this\\s+workspace$',
    flags: 'i',
    replacement: '在此工作區一律允許',
    compactReplacement: '在此工作區一律允許',
  },
  {
    id: 'opt-allow-for-session',
    pattern: '^(?:Always\\s+)?allow\\s+(?:for|in)\\s+this\\s+session$',
    flags: 'i',
    replacement: '在此工作階段一律允許',
    compactReplacement: '在此工作階段一律允許',
  },
  {
    id: 'opt-always-allow-target',
    pattern: '^Always\\s+allow\\s+(.+)$',
    flags: 'i',
    replacement: '一律允許 $1',
    compactReplacement: '一律允許此項目',
  },
  {
    id: 'opt-always-allow',
    pattern: '^Always\\s+allow$',
    flags: 'i',
    replacement: '一律允許',
    compactReplacement: '一律允許',
  },
  {
    id: 'opt-no-tell-agent',
    pattern: '^No\\s*\\(\\s*tell\\s+the\\s+agent\\s+what\\s+to\\s+do\\s+instead\\s*\\)$',
    flags: 'i',
    replacement: '否（拒絕，並告訴代理程式改做什麼）',
    compactReplacement: '否（拒絕，並告訴代理程式改做什麼）',
  },
  {
    id: 'opt-no-other-reason',
    pattern: '^No\\s*\\((.+?)\\)$',
    flags: 'i',
    replacement: '否（$1）',
    compactReplacement: '否（$1）',
  },
  {
    id: 'opt-allow-access',
    pattern: '^Allow\\s+access$',
    flags: 'i',
    replacement: '允許存取',
    compactReplacement: '允許存取',
  },
  {
    id: 'opt-deny-access',
    pattern: '^Deny\\s+access$',
    flags: 'i',
    replacement: '拒絕存取',
    compactReplacement: '拒絕存取',
  },
  {
    id: 'opt-dont-allow',
    pattern: "^(?:No,\\s*)?Do(?:n't|\\s+not)\\s+allow(?:\\s+this\\s+time)?$",
    flags: 'i',
    replacement: '不允許',
    compactReplacement: '不允許',
  },
  {
    id: 'opt-yes-proceed',
    pattern: '^Yes,\\s*(?:proceed|continue)$',
    flags: 'i',
    replacement: '是，繼續執行',
    compactReplacement: '是，繼續執行',
  },
  {
    id: 'opt-no-deny-explicit',
    pattern: '^No,\\s*(?:deny|reject|cancel|decline)$',
    flags: 'i',
    replacement: '否（拒絕）',
    compactReplacement: '否（拒絕）',
  },
  // Short 1-word labels only match inside explicit option widgets ([data-testid="ask-question-option"], role=option/radio)
  {
    id: 'opt-short-yes',
    pattern: '^Yes$',
    flags: 'i',
    replacement: '是（允許）',
    compactReplacement: '是（允許）',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-no',
    pattern: '^No$',
    flags: 'i',
    replacement: '否（拒絕）',
    compactReplacement: '否（拒絕）',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-allow',
    pattern: '^Allow$',
    flags: 'i',
    replacement: '允許',
    compactReplacement: '允許',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-approve',
    pattern: '^Approve$',
    flags: 'i',
    replacement: '核准',
    compactReplacement: '核准',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-deny',
    pattern: '^(?:Deny|Reject|Decline)$',
    flags: 'i',
    replacement: '拒絕',
    compactReplacement: '拒絕',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-proceed',
    pattern: '^(?:Proceed|Continue)$',
    flags: 'i',
    replacement: '繼續執行',
    compactReplacement: '繼續執行',
    optionWidgetOnly: true,
  },
  {
    id: 'opt-short-cancel',
    pattern: '^Cancel$',
    flags: 'i',
    replacement: '取消',
    compactReplacement: '取消',
    optionWidgetOnly: true,
  },
]);

export const RISK_RULES = Object.freeze([
  {
    id: 'delete',
    labelZh: '含刪除操作',
    pattern:
      '\\b(?:rm\\s+-rf|rmtree|unlink|rmdir|delete|deletes|deleting|deleted|remove|removes|removing|erase|wipe|truncate|drop\\s+table|Remove-Item)\\b',
    flags: 'i',
  },
  {
    id: 'outside-workspace',
    labelZh: '影響工作區外檔案',
    pattern:
      '\\b(?:outside\\s+(?:any\\s+|the\\s+)?workspace|outside\\s+(?:any\\s+)?(?:project|version\\s+control|repo|repository)|non-workspace|across\\s+[a-z]:\\\\)\\b',
    flags: 'i',
  },
  {
    id: 'bulk-move',
    labelZh: '批次搬移／修改既有檔案',
    pattern:
      '\\b(?:bulk[- ]?moves?|batch\\s+move|moves?\\s+pre-existing|renames?\\s+multiple|modif(?:y|ies)\\s+existing\\s+files)\\b',
    flags: 'i',
  },
  {
    id: 'overwrite',
    labelZh: '可能覆寫或無紀錄還原',
    pattern:
      '\\b(?:overwrite|overwrites|overwriting|clobber|force[- ]?push|reset\\s+--hard|irreversible|cannot\\s+be\\s+undone|no\\s+move\\s+log|unlogged)\\b',
    flags: 'i',
  },
  {
    id: 'sandbox-network',
    labelZh: '沙盒外／網路權限',
    pattern:
      '\\b(?:outside\\s+the\\s+sandbox|bypass\\s*sandbox|elevated|administrator|sudo|network\\s+access|external\\s+(?:request|network|host|url)|upload|exfiltrat)\\b',
    flags: 'i',
  },
]);

export function normalizePromptText(raw) {
  return String(raw || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

// Strips leading shortcut index even when React flex-gap renders no whitespace
// between `<span>1</span>` and `<div>Yes, allow this time</div>` ("1Yes, allow this time").
export function stripLeadingShortcutIndex(text) {
  const norm = normalizePromptText(text);
  return norm.replace(/^\d{1,2}(?:[.)、])?\s*(?=[A-Za-z])/, '').trim();
}

export function detectRiskBadges(rawText) {
  const text = normalizePromptText(rawText);
  if (!text) return [];
  const hits = [];
  for (const rule of RISK_RULES) {
    try {
      const re = new RegExp(rule.pattern, rule.flags || 'i');
      if (re.test(text)) hits.push(rule.labelZh);
    } catch {
      /* ignore invalid rule */
    }
  }
  return hits;
}

export function formatRiskBanner(badges) {
  if (!Array.isArray(badges) || badges.length === 0) return '';
  return `⚠ 風險提示：${badges.join('、')}`;
}

export function looksLikeEnglishRiskDescription(rawText) {
  const text = normalizePromptText(rawText);
  if (text.length < 24 || text.length > 1200) return false;
  const cjkMatches = text.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g);
  if (cjkMatches && cjkMatches.length >= 6) return false;
  const latinMatches = text.match(/[A-Za-z]/g);
  if (!latinMatches || latinMatches.length < 18) return false;
  const words = text.split(/\s+/);
  if (words.length < 4) return false;
  return true;
}

export function sanitizeCustomDictionary(entries) {
  if (!Array.isArray(entries)) return [];
  const out = [];
  const seen = new Set();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const match = String(item.match || '').trim().slice(0, 240);
    const replacement = String(item.replacement || '').trim().slice(0, 240);
    if (!match || !replacement) continue;
    const isRegex = Boolean(item.isRegex);
    if (isRegex) {
      try {
        new RegExp(match, 'i');
      } catch {
        continue;
      }
    }
    const scope = item.scope === 'title' || item.scope === 'option' ? item.scope : 'all';
    const enabled = item.enabled !== false;
    const id = String(item.id || `${scope}:${match}`).slice(0, 80);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, match, replacement, isRegex, scope, enabled });
    if (out.length >= 100) break;
  }
  return out;
}

export function translateStaticText(
  rawText,
  { scope = 'option', compactCommand = true, customDictionary = [], isOptionWidget = true } = {},
) {
  const text = scope === 'option' ? stripLeadingShortcutIndex(rawText) : normalizePromptText(rawText);
  if (!text) return null;

  for (const entry of customDictionary || []) {
    if (!entry || entry.enabled === false) continue;
    if (entry.scope !== 'all' && entry.scope !== scope) continue;
    if (entry.isRegex) {
      try {
        const re = new RegExp(entry.match, 'i');
        if (re.test(text)) {
          return { text: text.replace(re, entry.replacement), source: `custom:${entry.id}` };
        }
      } catch {
        /* ignore invalid regex */
      }
    } else if (normalizePromptText(entry.match).toLowerCase() === text.toLowerCase()) {
      return { text: entry.replacement, source: `custom:${entry.id}` };
    }
  }

  const rules = scope === 'title' ? BUILTIN_TITLE_RULES : BUILTIN_OPTION_RULES;
  for (const rule of rules) {
    if (rule.optionWidgetOnly && !isOptionWidget) continue;
    try {
      const re = new RegExp(rule.pattern, rule.flags || 'i');
      if (re.test(text)) {
        const tpl = compactCommand && rule.compactReplacement ? rule.compactReplacement : rule.replacement;
        return { text: text.replace(re, tpl), source: `builtin:${rule.id}` };
      }
    } catch {
      /* ignore */
    }
  }

  return null;
}

export function getSerializableRulesPayload(config = {}) {
  return {
    titleRules: BUILTIN_TITLE_RULES,
    optionRules: BUILTIN_OPTION_RULES,
    riskRules: RISK_RULES,
    customDictionary: sanitizeCustomDictionary(config.customDictionary || []),
  };
}
