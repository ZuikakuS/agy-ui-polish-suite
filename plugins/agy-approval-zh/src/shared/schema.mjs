// Shared configuration schema, display presets, and React-safe CSS builder
// for agy-approval-zh (Traditional Chinese bilingual overlay for Antigravity approval dialogs).

import { sanitizeCustomDictionary } from './dictionary.mjs';

export const PLUGIN_ID = 'agy-approval-zh';
export const PLUGIN_DISPLAY_NAME = 'Approval ZH（權限繁中對照）';
export const PLUGIN_VERSION = '1.0.1';
export const SIDECAR_ID = 'approval_zh_studio';
export const SIDECAR_URI = `sidecar://${PLUGIN_ID}/${SIDECAR_ID}/`;
export const CUSTOMIZATION_URI = `customization://${PLUGIN_ID}`;
export const DEFAULT_DEBUG_PORT = 9339;

export const DOM_IDS = Object.freeze({
  styleId: 'agy-approval-zh-css',
  rootAttr: 'data-agy-azh-enabled',
  zhAttr: 'data-agy-azh-zh',
  kindAttr: 'data-agy-azh-kind',
  riskAttr: 'data-agy-azh-risk',
  hashAttr: 'data-agy-azh-hash',
  pendingAttr: 'data-agy-azh-pending',
  globalKey: '__agyApprovalZh',
});

export const STYLE_PRESET_IDS = Object.freeze(['subtle', 'card', 'vivid']);
export const PROVIDER_IDS = Object.freeze(['off', 'gemini', 'ollama', 'google-free']);

export const STYLE_PRESETS = Object.freeze({
  subtle: Object.freeze({
    id: 'subtle',
    labelZh: '柔和副標',
    labelEn: 'Subtle Subtitle',
    descZh: '在英文原文正下方顯示清晰繁中副標，低干擾且不破壞原生版面',
    accentColor: '#38BDF8',
    riskColor: '#FBBF24',
    fontScale: 0.86,
    showCardBg: false,
  }),
  card: Object.freeze({
    id: 'card',
    labelZh: '柔框對照',
    labelEn: 'Soft Card',
    descZh: '替中文附註加上柔和半透明底框與左側細條，深淺主題與玻璃背景皆清晰',
    accentColor: '#60A5FA',
    riskColor: '#F59E0B',
    fontScale: 0.88,
    showCardBg: true,
  }),
  vivid: Object.freeze({
    id: 'vivid',
    labelZh: '醒目提醒',
    labelEn: 'Vivid Focus',
    descZh: '高對比字級與醒目高危警示色，快速掃描指令權限不易看漏',
    accentColor: '#34D399',
    riskColor: '#FB7185',
    fontScale: 0.92,
    showCardBg: true,
  }),
});

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  stylePreset: 'card',
  cdpPort: DEFAULT_DEBUG_PORT,
  accentColor: '#60A5FA',
  riskColor: '#F59E0B',
  fontScale: 0.88,
  showCardBg: true,
  compactCommand: true,
  showRiskBadges: true,
  dynamicTranslate: Object.freeze({
    provider: 'off', // 'off' | 'gemini' | 'ollama' | 'google-free'
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash-lite',
    ollamaEndpoint: 'http://127.0.0.1:11434',
    ollamaModel: 'qwen2.5:3b',
    pollIntervalMs: 1000,
  }),
  customDictionary: Object.freeze([]),
});

function clamp(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function cleanHexColor(raw, fallback = '#60A5FA') {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (!m) return fallback;
  let hex = m[1].toUpperCase();
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  return `#${hex}`;
}

export function hexToRgbTriplet(hex) {
  const clean = cleanHexColor(hex, '#60A5FA').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function cleanHttpUrl(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (!s) return fallback;
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
    }
  } catch {
    /* fallback */
  }
  return fallback;
}

export function sanitizeConfig(raw = {}, base = DEFAULT_CONFIG) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const b = base && typeof base === 'object' ? base : DEFAULT_CONFIG;
  const bDyn = b.dynamicTranslate && typeof b.dynamicTranslate === 'object' ? b.dynamicTranslate : DEFAULT_CONFIG.dynamicTranslate;
  const sDyn = src.dynamicTranslate && typeof src.dynamicTranslate === 'object' ? src.dynamicTranslate : {};

  const stylePreset =
    typeof src.stylePreset === 'string' && STYLE_PRESET_IDS.includes(src.stylePreset)
      ? src.stylePreset
      : typeof b.stylePreset === 'string' && STYLE_PRESET_IDS.includes(b.stylePreset)
        ? b.stylePreset
        : DEFAULT_CONFIG.stylePreset;

  const provider =
    typeof sDyn.provider === 'string' && PROVIDER_IDS.includes(sDyn.provider)
      ? sDyn.provider
      : typeof bDyn.provider === 'string' && PROVIDER_IDS.includes(bDyn.provider)
        ? bDyn.provider
        : DEFAULT_CONFIG.dynamicTranslate.provider;

  const customDictionary =
    src.customDictionary !== undefined
      ? sanitizeCustomDictionary(src.customDictionary)
      : sanitizeCustomDictionary(b.customDictionary || []);

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : Boolean(b.enabled ?? DEFAULT_CONFIG.enabled),
    stylePreset,
    cdpPort: Math.round(clamp(src.cdpPort ?? b.cdpPort, 1024, 65535, DEFAULT_DEBUG_PORT)),
    accentColor: cleanHexColor(src.accentColor ?? b.accentColor, DEFAULT_CONFIG.accentColor),
    riskColor: cleanHexColor(src.riskColor ?? b.riskColor, DEFAULT_CONFIG.riskColor),
    fontScale: Number(clamp(src.fontScale ?? b.fontScale, 0.72, 1.15, DEFAULT_CONFIG.fontScale).toFixed(2)),
    showCardBg:
      typeof src.showCardBg === 'boolean' ? src.showCardBg : Boolean(b.showCardBg ?? DEFAULT_CONFIG.showCardBg),
    compactCommand:
      typeof src.compactCommand === 'boolean'
        ? src.compactCommand
        : Boolean(b.compactCommand ?? DEFAULT_CONFIG.compactCommand),
    showRiskBadges:
      typeof src.showRiskBadges === 'boolean'
        ? src.showRiskBadges
        : Boolean(b.showRiskBadges ?? DEFAULT_CONFIG.showRiskBadges),
    dynamicTranslate: {
      provider,
      geminiApiKey: String(sDyn.geminiApiKey ?? bDyn.geminiApiKey ?? '').trim().slice(0, 256),
      geminiModel:
        String(sDyn.geminiModel ?? bDyn.geminiModel ?? DEFAULT_CONFIG.dynamicTranslate.geminiModel)
          .trim()
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .slice(0, 64) || DEFAULT_CONFIG.dynamicTranslate.geminiModel,
      ollamaEndpoint: cleanHttpUrl(
        sDyn.ollamaEndpoint ?? bDyn.ollamaEndpoint,
        DEFAULT_CONFIG.dynamicTranslate.ollamaEndpoint,
      ),
      ollamaModel:
        String(sDyn.ollamaModel ?? bDyn.ollamaModel ?? DEFAULT_CONFIG.dynamicTranslate.ollamaModel)
          .trim()
          .slice(0, 80) || DEFAULT_CONFIG.dynamicTranslate.ollamaModel,
      pollIntervalMs: Math.round(
        clamp(sDyn.pollIntervalMs ?? bDyn.pollIntervalMs, 500, 5000, DEFAULT_CONFIG.dynamicTranslate.pollIntervalMs),
      ),
    },
    customDictionary,
  };
}

export function applyStylePresetPatch(currentConfig, presetId) {
  const p = STYLE_PRESETS[presetId];
  if (!p) return sanitizeConfig(currentConfig);
  return sanitizeConfig(
    {
      ...currentConfig,
      stylePreset: p.id,
      accentColor: p.accentColor,
      riskColor: p.riskColor,
      fontScale: p.fontScale,
      showCardBg: p.showCardBg,
    },
    currentConfig,
  );
}

export function redactConfigForUi(config) {
  const cfg = sanitizeConfig(config);
  const key = cfg.dynamicTranslate.geminiApiKey;
  return {
    ...cfg,
    dynamicTranslate: {
      ...cfg.dynamicTranslate,
      geminiApiKey: key ? `••••••••${key.slice(-4)}` : '',
      hasGeminiApiKey: Boolean(key || process.env.GEMINI_API_KEY),
      usingEnvGeminiKey: Boolean(!key && process.env.GEMINI_API_KEY),
    },
  };
}

/**
 * Build React-safe high-specificity CSS rendering Traditional Chinese annotations
 * strictly via `::after { content: attr(data-agy-azh-zh); }` with zero DOM/text mutation.
 * Coexists cleanly with agy-select-contrast and agy-wallpaper-prism.
 */
export function buildApprovalZhCss(rawConfig = DEFAULT_CONFIG) {
  const cfg = sanitizeConfig(rawConfig);
  if (!cfg.enabled) {
    return `/* ${PLUGIN_ID} v${PLUGIN_VERSION}: disabled */\n`;
  }

  const accentRgb = hexToRgbTriplet(cfg.accentColor);
  const riskRgb = hexToRgbTriplet(cfg.riskColor);
  const root = `html[${DOM_IDS.rootAttr}="on"]:not(#_) body`;
  const zh = `[${DOM_IDS.zhAttr}]`;
  const titleSel = `[${DOM_IDS.zhAttr}][${DOM_IDS.kindAttr}="title"]`;
  const optSel = `[${DOM_IDS.zhAttr}][${DOM_IDS.kindAttr}="option"]`;
  const riskSel = `[${DOM_IDS.zhAttr}][${DOM_IDS.kindAttr}="risk"]`;
  const highRiskSel = `[${DOM_IDS.zhAttr}][${DOM_IDS.riskAttr}="high"]`;
  const pendingSel = `[${DOM_IDS.zhAttr}][${DOM_IDS.pendingAttr}="1"]`;

  const cardSurfaceCss = cfg.showCardBg
    ? `
  background-color: rgba(${accentRgb}, 0.10) !important;
  border-left: 2.5px solid rgba(${accentRgb}, 0.85) !important;
  border-radius: 5px !important;
  padding: 3px 8px !important;
  margin-top: 4px !important;`
    : `
  background-color: transparent !important;
  border-left: 2px solid rgba(${accentRgb}, 0.65) !important;
  padding: 1px 0 1px 7px !important;
  margin-top: 3px !important;`;

  const riskSurfaceCss = cfg.showCardBg
    ? `
  background-color: rgba(${riskRgb}, 0.13) !important;
  border-left: 3px solid rgba(${riskRgb}, 0.92) !important;
  border-radius: 6px !important;
  padding: 5px 9px !important;
  margin-top: 6px !important;`
    : `
  border-left: 2.5px solid rgba(${riskRgb}, 0.90) !important;
  padding: 2px 0 2px 8px !important;
  margin-top: 5px !important;`;

  return `/* ${PLUGIN_ID} v${PLUGIN_VERSION} — React-Safe Bilingual Overlay */
:root {
  --agy-azh-accent: ${cfg.accentColor};
  --agy-azh-accent-rgb: ${accentRgb};
  --agy-azh-risk: ${cfg.riskColor};
  --agy-azh-risk-rgb: ${riskRgb};
}

${root} ${zh}::after {
  content: attr(${DOM_IDS.zhAttr}) !important;
  display: block !important;
  font-family: 'Microsoft YaHei UI', 'Noto Sans TC', 'Segoe UI', system-ui, sans-serif !important;
  font-size: ${cfg.fontScale}em !important;
  font-weight: 500 !important;
  line-height: 1.45 !important;
  letter-spacing: 0.01em !important;
  color: rgba(226, 232, 240, 0.92) !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  pointer-events: none !important;
  user-select: none !important;
  text-align: left !important;
  ${cardSurfaceCss}
}

${root} ${titleSel}::after {
  color: ${cfg.accentColor} !important;
  font-weight: 600 !important;
  font-size: ${Math.min(1.05, Number((cfg.fontScale + 0.04).toFixed(2)))}em !important;
}

${root} ${optSel} {
  flex-wrap: wrap !important;
}

${root} ${optSel}::after {
  color: rgba(226, 232, 240, 0.88) !important;
  flex-basis: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
}

${root} ${riskSel}::after {
  color: rgba(241, 245, 249, 0.94) !important;
  ${riskSurfaceCss}
}

${root} ${highRiskSel}::after {
  color: ${cfg.riskColor} !important;
  font-weight: 600 !important;
  ${riskSurfaceCss}
}

${root} ${pendingSel}::after {
  opacity: 0.72 !important;
  font-style: italic !important;
}

/* Light theme readability adjustments */
html.light[${DOM_IDS.rootAttr}="on"]:not(#_) body ${zh}::after,
html[${DOM_IDS.rootAttr}="on"]:not(#_) body.light ${zh}::after {
  color: #1E293B !important;
}

html.light[${DOM_IDS.rootAttr}="on"]:not(#_) body ${highRiskSel}::after,
html[${DOM_IDS.rootAttr}="on"]:not(#_) body.light ${highRiskSel}::after {
  color: #B45309 !important;
}
`;
}
