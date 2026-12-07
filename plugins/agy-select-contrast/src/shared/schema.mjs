// Shared configuration schema, presets, color math, and high-specificity CSS builder
// for agy-select-contrast (independent Antigravity UI contrast enhancer).

export const PLUGIN_ID = 'agy-select-contrast';
export const PLUGIN_DISPLAY_NAME = 'Select Contrast';
export const PLUGIN_VERSION = '1.0.0';
export const SIDECAR_ID = 'contrast_studio';
export const SIDECAR_URI = `sidecar://${PLUGIN_ID}/${SIDECAR_ID}/`;
export const CUSTOMIZATION_URI = `customization://${PLUGIN_ID}`;
export const DEFAULT_DEBUG_PORT = 9339;

export const DOM_IDS = Object.freeze({
  styleId: 'agy-select-contrast-css',
  rootAttr: 'data-agy-sc-enabled',
  stateAttr: 'data-agy-sc-state',
  sourceAttr: 'data-agy-sc-source',
  globalKey: '__agySelectContrast',
});

export const PRESET_IDS = Object.freeze(['vivid', 'emerald', 'neon', 'minimal']);

export const PRESETS = Object.freeze({
  vivid: Object.freeze({
    id: 'vivid',
    labelZh: '鮮明對比',
    labelEn: 'Vivid Contrast',
    descZh: '高辨識度強調色底 + 左側色條 + 勾選徽章，未選項適度弱化',
    accentColor: '#60A5FA',
    followPrismAccent: false,
    selectedBgAlpha: 0.24,
    selectedBorderAlpha: 0.88,
    selectedGlowAlpha: 0.16,
    leftBarWidth: 4,
    unselectedOpacity: 0.66,
    showCheckBadge: true,
    boldSelected: true,
    highlightShortcutBadge: true,
  }),
  emerald: Object.freeze({
    id: 'emerald',
    labelZh: '翡翠確認',
    labelEn: 'Emerald Check',
    descZh: '直覺綠色「已勾選」語義，與暗色未選項形成清晰綠燈對比',
    accentColor: '#34D399',
    followPrismAccent: false,
    selectedBgAlpha: 0.22,
    selectedBorderAlpha: 0.88,
    selectedGlowAlpha: 0.18,
    leftBarWidth: 4,
    unselectedOpacity: 0.64,
    showCheckBadge: true,
    boldSelected: true,
    highlightShortcutBadge: true,
  }),
  neon: Object.freeze({
    id: 'neon',
    labelZh: '霓虹高顯',
    labelEn: 'Neon High-Vis',
    descZh: '最強視覺拉差：高飽和底色、外發光與明顯淡化未選項',
    accentColor: '#38BDF8',
    followPrismAccent: false,
    selectedBgAlpha: 0.30,
    selectedBorderAlpha: 0.96,
    selectedGlowAlpha: 0.34,
    leftBarWidth: 5,
    unselectedOpacity: 0.56,
    showCheckBadge: true,
    boldSelected: true,
    highlightShortcutBadge: true,
  }),
  minimal: Object.freeze({
    id: 'minimal',
    labelZh: '極簡清晰',
    labelEn: 'Minimal Crisp',
    descZh: '低調細膩：細色條與微量著色底，不搶畫面又一眼分辨',
    accentColor: '#818CF8',
    followPrismAccent: true,
    selectedBgAlpha: 0.15,
    selectedBorderAlpha: 0.72,
    selectedGlowAlpha: 0.0,
    leftBarWidth: 3,
    unselectedOpacity: 0.76,
    showCheckBadge: true,
    boldSelected: true,
    highlightShortcutBadge: true,
  }),
});

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  preset: 'vivid',
  cdpPort: DEFAULT_DEBUG_PORT,
  accentColor: '#60A5FA',
  followPrismAccent: false,
  selectedBgAlpha: 0.24,
  selectedBorderAlpha: 0.88,
  selectedGlowAlpha: 0.16,
  leftBarWidth: 4,
  unselectedOpacity: 0.66,
  showCheckBadge: true,
  boldSelected: true,
  highlightShortcutBadge: true,
  enhanceSidebarSelected: false,
  customCss: '',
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
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  return `#${hex}`;
}

export function hexToRgbTriplet(hex) {
  const clean = cleanHexColor(hex, '#60A5FA').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function pickContrastFgForHex(hex) {
  const clean = cleanHexColor(hex, '#60A5FA').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.42 ? '#0B1120' : '#F8FAFC';
}

export function sanitizeConfig(raw = {}, base = DEFAULT_CONFIG) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const b = base && typeof base === 'object' ? base : DEFAULT_CONFIG;
  const preset =
    typeof src.preset === 'string' && PRESET_IDS.includes(src.preset)
      ? src.preset
      : typeof b.preset === 'string' && PRESET_IDS.includes(b.preset)
        ? b.preset
        : DEFAULT_CONFIG.preset;

  const portNum = Math.round(clamp(src.cdpPort ?? b.cdpPort, 1024, 65535, DEFAULT_DEBUG_PORT));
  const customCssRaw = typeof src.customCss === 'string' ? src.customCss : typeof b.customCss === 'string' ? b.customCss : '';
  const customCss = customCssRaw.slice(0, 8192);

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : Boolean(b.enabled ?? DEFAULT_CONFIG.enabled),
    preset,
    cdpPort: portNum,
    accentColor: cleanHexColor(src.accentColor ?? b.accentColor, DEFAULT_CONFIG.accentColor),
    followPrismAccent:
      typeof src.followPrismAccent === 'boolean'
        ? src.followPrismAccent
        : Boolean(b.followPrismAccent ?? DEFAULT_CONFIG.followPrismAccent),
    selectedBgAlpha: Number(clamp(src.selectedBgAlpha ?? b.selectedBgAlpha, 0, 0.65, DEFAULT_CONFIG.selectedBgAlpha).toFixed(3)),
    selectedBorderAlpha: Number(
      clamp(src.selectedBorderAlpha ?? b.selectedBorderAlpha, 0.1, 1, DEFAULT_CONFIG.selectedBorderAlpha).toFixed(3),
    ),
    selectedGlowAlpha: Number(
      clamp(src.selectedGlowAlpha ?? b.selectedGlowAlpha, 0, 0.6, DEFAULT_CONFIG.selectedGlowAlpha).toFixed(3),
    ),
    leftBarWidth: Math.round(clamp(src.leftBarWidth ?? b.leftBarWidth, 0, 8, DEFAULT_CONFIG.leftBarWidth)),
    unselectedOpacity: Number(
      clamp(src.unselectedOpacity ?? b.unselectedOpacity, 0.35, 1, DEFAULT_CONFIG.unselectedOpacity).toFixed(3),
    ),
    showCheckBadge:
      typeof src.showCheckBadge === 'boolean'
        ? src.showCheckBadge
        : Boolean(b.showCheckBadge ?? DEFAULT_CONFIG.showCheckBadge),
    boldSelected:
      typeof src.boldSelected === 'boolean'
        ? src.boldSelected
        : Boolean(b.boldSelected ?? DEFAULT_CONFIG.boldSelected),
    highlightShortcutBadge:
      typeof src.highlightShortcutBadge === 'boolean'
        ? src.highlightShortcutBadge
        : Boolean(b.highlightShortcutBadge ?? DEFAULT_CONFIG.highlightShortcutBadge),
    enhanceSidebarSelected:
      typeof src.enhanceSidebarSelected === 'boolean'
        ? src.enhanceSidebarSelected
        : Boolean(b.enhanceSidebarSelected ?? DEFAULT_CONFIG.enhanceSidebarSelected),
    customCss,
  };
}

export function applyPresetPatch(currentConfig, presetId) {
  const p = PRESETS[presetId];
  if (!p) return sanitizeConfig(currentConfig);
  return sanitizeConfig(
    {
      ...currentConfig,
      preset: p.id,
      accentColor: p.accentColor,
      followPrismAccent: p.followPrismAccent,
      selectedBgAlpha: p.selectedBgAlpha,
      selectedBorderAlpha: p.selectedBorderAlpha,
      selectedGlowAlpha: p.selectedGlowAlpha,
      leftBarWidth: p.leftBarWidth,
      unselectedOpacity: p.unselectedOpacity,
      showCheckBadge: p.showCheckBadge,
      boldSelected: p.boldSelected,
      highlightShortcutBadge: p.highlightShortcutBadge,
    },
    currentConfig,
  );
}

/**
 * Build high-specificity host CSS that cleanly beats agy-wallpaper-prism's
 * `(0, 4, 1)` / `(0, 5, 1)` `!important` rules on `[data-testid="ask-question-option"]`
 * via `:not(#_)` -> `(1, x, y)` specificity, regardless of `<style>` order.
 */
export function buildContrastCss(rawConfig = DEFAULT_CONFIG) {
  const cfg = sanitizeConfig(rawConfig);
  if (!cfg.enabled) {
    return `/* ${PLUGIN_ID} v${PLUGIN_VERSION}: disabled */\n`;
  }

  const rgb = hexToRgbTriplet(cfg.accentColor);
  const badgeFg = pickContrastFgForHex(cfg.accentColor);
  const accentRgbExpr = cfg.followPrismAccent ? `var(--prism-accent-rgb, ${rgb})` : rgb;
  const accentColorExpr = cfg.followPrismAccent ? `var(--prism-accent, ${cfg.accentColor})` : cfg.accentColor;

  const hoverBgAlpha = Math.min(0.75, cfg.selectedBgAlpha + 0.08).toFixed(3);
  const unselHoverOpacity = Math.min(1, Math.max(0.92, cfg.unselectedOpacity + 0.26)).toFixed(3);

  const root = `html[${DOM_IDS.rootAttr}="on"]:not(#_) body`;
  const opt = `[data-testid="ask-question-option"]`;
  const selAttr = `[${DOM_IDS.stateAttr}="selected"]`;
  const unselAttr = `[${DOM_IDS.stateAttr}="unselected"]`;
  const nativeSel = `:is(${selAttr}, [aria-checked="true"], [aria-selected="true"], [aria-pressed="true"], [data-selected="true"], [data-checked="true"], [data-state="checked"], [data-state="on"])`;

  const shadowParts = [];
  if (cfg.leftBarWidth > 0) {
    shadowParts.push(`inset ${cfg.leftBarWidth}px 0 0 0 rgba(${accentRgbExpr}, 0.96)`);
  }
  shadowParts.push(`inset 0 1px 0 rgba(255, 255, 255, 0.14)`);
  if (cfg.selectedGlowAlpha > 0.005) {
    shadowParts.push(`0 0 0 1px rgba(${accentRgbExpr}, ${(cfg.selectedBorderAlpha * 0.35).toFixed(3)})`);
    shadowParts.push(`0 4px 16px -2px rgba(${accentRgbExpr}, ${cfg.selectedGlowAlpha.toFixed(3)})`);
  }
  const selectedShadow = shadowParts.join(', ');

  const checkBadgeCss = cfg.showCheckBadge
    ? `
${root} ${opt}${nativeSel} {
  padding-right: 38px !important;
}
${root} ${opt}${nativeSel}::after {
  content: "\\2713";
  position: absolute !important;
  right: 11px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 20px !important;
  height: 20px !important;
  border-radius: 9999px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  font-size: 12px !important;
  font-weight: 800 !important;
  line-height: 1 !important;
  color: ${badgeFg} !important;
  background-color: ${accentColorExpr} !important;
  box-shadow: 0 1px 6px rgba(${accentRgbExpr}, 0.45) !important;
  pointer-events: none !important;
}
${root} ${opt}${unselAttr}::after {
  content: "" !important;
  position: absolute !important;
  right: 13px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 16px !important;
  height: 16px !important;
  border-radius: 9999px !important;
  border: 1.5px solid rgba(255, 255, 255, 0.22) !important;
  background-color: transparent !important;
  pointer-events: none !important;
}
html.light ${opt}${unselAttr}::after,
body.light ${opt}${unselAttr}::after {
  border-color: rgba(15, 23, 42, 0.26) !important;
}`
    : '';

  const shortcutBadgeCss = cfg.highlightShortcutBadge
    ? `
${root} ${opt}${nativeSel} :is(kbd, [data-shortcut], span:first-child, div:first-child > span:first-child) {
  border-color: rgba(${accentRgbExpr}, 0.65) !important;
}
${root} ${opt}${nativeSel} > :first-child {
  color: #FFFFFF !important;
}
html.light ${opt}${nativeSel} > :first-child,
body.light ${opt}${nativeSel} > :first-child {
  color: #0F172A !important;
}`
    : '';

  const sidebarCss = cfg.enhanceSidebarSelected
    ? `
/* Optional: Sidebar selected conversation row contrast boost */
${root} :is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"])[data-selected="true"] {
  background-color: rgba(${accentRgbExpr}, ${Math.min(0.32, cfg.selectedBgAlpha * 0.9).toFixed(3)}) !important;
  border: 1px solid rgba(${accentRgbExpr}, ${(cfg.selectedBorderAlpha * 0.72).toFixed(3)}) !important;
  box-shadow: ${cfg.leftBarWidth > 0 ? `inset ${Math.min(4, cfg.leftBarWidth)}px 0 0 0 ${accentColorExpr}` : 'none'} !important;
}`
    : '';

  const customBlock = cfg.customCss.trim()
    ? `\n/* User Custom CSS */\n${cfg.customCss.trim()}\n`
    : '';

  return `/* ${PLUGIN_ID} v${PLUGIN_VERSION} — High-Contrast Selection Layer */
:root {
  --agy-sc-accent: ${accentColorExpr};
  --agy-sc-accent-rgb: ${accentRgbExpr};
}

${root} ${opt} {
  position: relative !important;
  transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease, box-shadow 120ms ease !important;
}

/* Selected option state */
${root} ${opt}${nativeSel} {
  background-color: rgba(${accentRgbExpr}, ${cfg.selectedBgAlpha.toFixed(3)}) !important;
  background-image: linear-gradient(90deg, rgba(${accentRgbExpr}, ${(cfg.selectedBgAlpha * 0.85).toFixed(3)}) 0%, rgba(${accentRgbExpr}, ${(cfg.selectedBgAlpha * 0.25).toFixed(3)}) 100%) !important;
  border-color: rgba(${accentRgbExpr}, ${cfg.selectedBorderAlpha.toFixed(3)}) !important;
  box-shadow: ${selectedShadow} !important;
  opacity: 1 !important;
  ${cfg.boldSelected ? 'font-weight: 600 !important;' : ''}
}

${root} ${opt}${nativeSel}:is(:hover, :focus-visible) {
  background-color: rgba(${accentRgbExpr}, ${hoverBgAlpha}) !important;
  border-color: rgba(${accentRgbExpr}, 1) !important;
}

${root} ${opt}${nativeSel},
${root} ${opt}${nativeSel} :where(span, p, div) {
  ${cfg.boldSelected ? 'font-weight: 600;' : ''}
}

/* Unselected option state */
${root} ${opt}${unselAttr} {
  opacity: ${cfg.unselectedOpacity.toFixed(3)} !important;
  background-image: none !important;
  box-shadow: none !important;
}

${root} ${opt}${unselAttr}:is(:hover, :focus-visible) {
  opacity: ${unselHoverOpacity} !important;
  border-color: rgba(${accentRgbExpr}, 0.55) !important;
  background-color: rgba(${accentRgbExpr}, 0.08) !important;
}
${checkBadgeCss}
${shortcutBadgeCss}
${sidebarCss}
${customBlock}`;
}
