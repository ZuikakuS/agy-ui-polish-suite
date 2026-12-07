// Shared configuration schema, style presets, project color palettes,
// deterministic project hashing, and (2, x, y) high-specificity CSS builder
// for agy-sidebar-craft (v1.0.0).

export const PLUGIN_ID = 'agy-sidebar-craft';
export const PLUGIN_DISPLAY_NAME = 'Sidebar Craft（側邊欄霓虹美化）';
export const PLUGIN_VERSION = '1.1.0';
export const CONFIG_SCHEMA_VERSION = 2;
export const SIDECAR_ID = 'sidebar_studio';
export const SIDECAR_URI = `sidecar://${PLUGIN_ID}/${SIDECAR_ID}/`;
export const CUSTOMIZATION_URI = `customization://${PLUGIN_ID}`;
export const DEFAULT_DEBUG_PORT = 9339;

export const DOM_IDS = Object.freeze({
  styleId: 'agy-sidebar-craft-css',
  rootAttr: 'data-agy-sb-enabled',
  presetAttr: 'data-agy-sb-preset',
  densityAttr: 'data-agy-sb-density',
  roleAttr: 'data-agy-sb-role',
  projectAttr: 'data-agy-sb-project',
  railWrapAttr: 'data-agy-sb-rail-wrap',
  groupStartAttr: 'data-agy-sb-group-start',
  groupEndAttr: 'data-agy-sb-group-end',
  sectionWrapAttr: 'data-agy-sb-section-wrap',
  globalKey: '__agySidebarCraft',
});

export const STYLE_PRESET_IDS = Object.freeze([
  'chromatic',
  'aurora-tree',
  'frosted-cards',
  'linear-clean',
  'crystal-prism',
]);

export const STYLE_PRESETS = Object.freeze({
  chromatic: Object.freeze({
    id: 'chromatic',
    code: '03',
    labelZh: '03 · 霓虹專案色帶',
    labelEn: 'Chromatic Project Rail',
    descZh: '專案專屬高飽和發光左色帶＋資料夾霓虹著色＋同色選中光暈（主力預設）',
    railWidth: 3,
    headerTintAlpha: 0.20,
    colorizeFolderIcons: true,
    vividGlow: true,
    selectedFollowProjectColor: true,
    selectedBgAlpha: 0.30,
    selectedBorderAlpha: 0.86,
    selectedGlowAlpha: 0.50,
    density: 'balanced',
  }),
  'aurora-tree': Object.freeze({
    id: 'aurora-tree',
    code: '01',
    labelZh: '01 · 現代樹狀星光',
    labelEn: 'Modern Aurora Tree',
    descZh: '無框明亮專案標頭＋細緻垂直樹狀導引線＋俐落圓角指示條',
    railWidth: 2,
    headerTintAlpha: 0.0,
    colorizeFolderIcons: true,
    selectedFollowProjectColor: false,
    selectedBgAlpha: 0.20,
    selectedBorderAlpha: 0.52,
    selectedGlowAlpha: 0.22,
    density: 'balanced',
  }),
  'frosted-cards': Object.freeze({
    id: 'frosted-cards',
    code: '02',
    labelZh: '02 · 分組玻璃卡片',
    labelEn: 'Frosted Group Cards',
    descZh: '專案與對話合包成獨立半透明浮雕卡片，分組歸屬感最強',
    railWidth: 2,
    headerTintAlpha: 0.08,
    colorizeFolderIcons: true,
    selectedFollowProjectColor: true,
    selectedBgAlpha: 0.22,
    selectedBorderAlpha: 0.56,
    selectedGlowAlpha: 0.18,
    density: 'comfortable',
  }),
  'linear-clean': Object.freeze({
    id: 'linear-clean',
    code: '04',
    labelZh: '04 · Linear 極簡工整',
    labelEn: 'Linear Ultra-Clean',
    descZh: '去框極致克制，靠精準字重層級與俐落玻璃選中膠囊呈現質感',
    railWidth: 0,
    headerTintAlpha: 0.0,
    colorizeFolderIcons: false,
    selectedFollowProjectColor: false,
    selectedBgAlpha: 0.14,
    selectedBorderAlpha: 0.28,
    selectedGlowAlpha: 0.0,
    density: 'compact',
  }),
  'crystal-prism': Object.freeze({
    id: 'crystal-prism',
    code: '09',
    labelZh: '09 · 水晶極光漸層',
    labelEn: 'Crystal Glass Prism',
    descZh: '通透鏡面高光描邊＋極光漸層選中膠囊，與動態桌布最協調',
    railWidth: 2,
    headerTintAlpha: 0.06,
    colorizeFolderIcons: true,
    selectedFollowProjectColor: true,
    selectedBgAlpha: 0.26,
    selectedBorderAlpha: 0.58,
    selectedGlowAlpha: 0.30,
    density: 'balanced',
  }),
});

export const PALETTE_IDS = Object.freeze([
  'laser-prism',
  'idol-glow',
  'cyber-electric',
  'gaming-rgb',
  'neon',
  'pastel',
  'gemstone',
  'warm-earth',
]);

export const PALETTES = Object.freeze({
  'laser-prism': Object.freeze({
    id: 'laser-prism',
    code: 'P03',
    labelZh: 'P03 · 雷射光譜彩虹',
    labelEn: 'Laser Prism Spectrum',
    colors: Object.freeze([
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
    ]),
  }),
  'idol-glow': Object.freeze({
    id: 'idol-glow',
    code: 'P04',
    labelZh: 'P04 · VTuber 應援螢光棒',
    labelEn: 'Idol Glowstick',
    colors: Object.freeze([
      '#FF4D94',
      '#00C2FF',
      '#FFD000',
      '#B44CFF',
      '#00F2A9',
      '#FF6B35',
      '#FF2E54',
      '#7B61FF',
      '#84FF00',
      '#33E1FF',
    ]),
  }),
  'cyber-electric': Object.freeze({
    id: 'cyber-electric',
    code: 'P01',
    labelZh: 'P01 · 電光賽博 2077',
    labelEn: 'Cyber Electric',
    colors: Object.freeze([
      '#00F0FF',
      '#FF2A85',
      '#FFE600',
      '#A855F7',
      '#00FF94',
      '#FF5E1A',
      '#2979FF',
      '#FF00E5',
      '#CCFF00',
      '#00D4FF',
    ]),
  }),
  'gaming-rgb': Object.freeze({
    id: 'gaming-rgb',
    code: 'P07',
    labelZh: 'P07 · 電競 RGB 炫彩',
    labelEn: 'Gaming RGB Pro',
    colors: Object.freeze([
      '#FF003C',
      '#00F0FF',
      '#00FF41',
      '#BC13FE',
      '#FFF01F',
      '#0066FF',
      '#FF5F00',
      '#FF10F0',
      '#00FFB3',
      '#B0FF00',
    ]),
  }),
  neon: Object.freeze({
    id: 'neon',
    labelZh: '柔和霓虹（原版）',
    labelEn: 'Soft Neon',
    colors: Object.freeze([
      '#38BDF8',
      '#F59E0B',
      '#EC4899',
      '#60A5FA',
      '#A78BFA',
      '#34D399',
      '#FB7185',
      '#2DD4BF',
      '#818CF8',
      '#FBBF24',
    ]),
  }),
  pastel: Object.freeze({
    id: 'pastel',
    labelZh: '柔和馬卡龍',
    labelEn: 'Soft Pastel',
    colors: Object.freeze([
      '#7DD3FC',
      '#FCD34D',
      '#F9A8D4',
      '#93C5FD',
      '#C4B5FD',
      '#6EE7B7',
      '#FDA4AF',
      '#5EEAD4',
      '#A5B4FC',
      '#FDBA74',
    ]),
  }),
  gemstone: Object.freeze({
    id: 'gemstone',
    labelZh: '寶石深彩',
    labelEn: 'Deep Gemstone',
    colors: Object.freeze([
      '#0EA5E9',
      '#D97706',
      '#DB2777',
      '#3B82F6',
      '#8B5CF6',
      '#10B981',
      '#E11D48',
      '#14B8A6',
      '#6366F1',
      '#EA580C',
    ]),
  }),
  'warm-earth': Object.freeze({
    id: 'warm-earth',
    labelZh: '暖秋大地',
    labelEn: 'Warm Editorial',
    colors: Object.freeze([
      '#E07A5F',
      '#F2CC8F',
      '#81B29A',
      '#D97757',
      '#C9ADA7',
      '#E9C46A',
      '#F4A261',
      '#9A8C98',
      '#A3B18A',
      '#E76F51',
    ]),
  }),
});

export const DENSITY_IDS = Object.freeze(['compact', 'balanced', 'comfortable']);

export const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: CONFIG_SCHEMA_VERSION,
  enabled: true,
  cdpPort: DEFAULT_DEBUG_PORT,
  stylePreset: 'chromatic',
  paletteId: 'laser-prism',
  projectColors: Object.freeze({}),
  railWidth: 3,
  headerTintAlpha: 0.20,
  colorizeFolderIcons: true,
  vividGlow: true,
  selectedFollowProjectColor: true,
  fixedAccentColor: '#00E5FF',
  followPrismAccent: false,
  selectedBgAlpha: 0.30,
  selectedBorderAlpha: 0.86,
  selectedGlowAlpha: 0.50,
  density: 'balanced',
  polishTopNav: true,
  polishSectionHeaders: true,
  polishFooter: true,
  tabularTimestamps: true,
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

export function normalizeProjectKey(name = '') {
  return String(name || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Deterministic FNV-1a 32-bit hash so a project always receives the same palette slot. */
export function fnv1aHash(str = '') {
  const s = normalizeProjectKey(str).toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function resolveProjectColor(projectName, paletteId = 'laser-prism', projectColors = {}) {
  const key = normalizeProjectKey(projectName);
  const palette = PALETTES[paletteId] || PALETTES['laser-prism'];
  const colors = palette.colors;
  const autoHex = colors[fnv1aHash(key) % colors.length] || '#60A5FA';

  if (key && projectColors && typeof projectColors === 'object') {
    const direct = projectColors[key];
    if (typeof direct === 'string' && direct.trim()) {
      const cleaned = cleanHexColor(direct, '');
      if (cleaned) {
        return { hex: cleaned, rgb: hexToRgbTriplet(cleaned), autoHex, isCustom: true };
      }
    }
  }
  return { hex: autoHex, rgb: hexToRgbTriplet(autoHex), autoHex, isCustom: false };
}

export function sanitizeProjectColors(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw).slice(0, 200);
  for (const [k, v] of entries) {
    const key = normalizeProjectKey(k).slice(0, 120);
    if (!key) continue;
    if (typeof v !== 'string') continue;
    const hex = cleanHexColor(v, '');
    if (hex) out[key] = hex;
  }
  return out;
}

export function sanitizeConfig(raw = {}, base = DEFAULT_CONFIG) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const b = base && typeof base === 'object' ? base : DEFAULT_CONFIG;

  const stylePreset =
    typeof src.stylePreset === 'string' && STYLE_PRESET_IDS.includes(src.stylePreset)
      ? src.stylePreset
      : typeof b.stylePreset === 'string' && STYLE_PRESET_IDS.includes(b.stylePreset)
        ? b.stylePreset
        : DEFAULT_CONFIG.stylePreset;

  const paletteId =
    typeof src.paletteId === 'string' && PALETTE_IDS.includes(src.paletteId)
      ? src.paletteId
      : typeof b.paletteId === 'string' && PALETTE_IDS.includes(b.paletteId)
        ? b.paletteId
        : DEFAULT_CONFIG.paletteId;

  const density =
    typeof src.density === 'string' && DENSITY_IDS.includes(src.density)
      ? src.density
      : typeof b.density === 'string' && DENSITY_IDS.includes(b.density)
        ? b.density
        : DEFAULT_CONFIG.density;

  const hasSrcProjColors = Object.prototype.hasOwnProperty.call(src, 'projectColors');
  const projectColors = sanitizeProjectColors(hasSrcProjColors ? src.projectColors : b.projectColors);

  const customCssRaw =
    typeof src.customCss === 'string'
      ? src.customCss
      : typeof b.customCss === 'string'
        ? b.customCss
        : '';

  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    enabled: typeof src.enabled === 'boolean' ? src.enabled : Boolean(b.enabled ?? DEFAULT_CONFIG.enabled),
    cdpPort: Math.round(clamp(src.cdpPort ?? b.cdpPort, 1024, 65535, DEFAULT_DEBUG_PORT)),
    stylePreset,
    paletteId,
    projectColors,
    railWidth: Math.round(clamp(src.railWidth ?? b.railWidth, 0, 5, DEFAULT_CONFIG.railWidth)),
    headerTintAlpha: Number(
      clamp(src.headerTintAlpha ?? b.headerTintAlpha, 0, 0.42, DEFAULT_CONFIG.headerTintAlpha).toFixed(3),
    ),
    colorizeFolderIcons:
      typeof src.colorizeFolderIcons === 'boolean'
        ? src.colorizeFolderIcons
        : Boolean(b.colorizeFolderIcons ?? DEFAULT_CONFIG.colorizeFolderIcons),
    vividGlow:
      typeof src.vividGlow === 'boolean' ? src.vividGlow : Boolean(b.vividGlow ?? DEFAULT_CONFIG.vividGlow),
    selectedFollowProjectColor:
      typeof src.selectedFollowProjectColor === 'boolean'
        ? src.selectedFollowProjectColor
        : Boolean(b.selectedFollowProjectColor ?? DEFAULT_CONFIG.selectedFollowProjectColor),
    fixedAccentColor: cleanHexColor(src.fixedAccentColor ?? b.fixedAccentColor, DEFAULT_CONFIG.fixedAccentColor),
    followPrismAccent:
      typeof src.followPrismAccent === 'boolean'
        ? src.followPrismAccent
        : Boolean(b.followPrismAccent ?? DEFAULT_CONFIG.followPrismAccent),
    selectedBgAlpha: Number(
      clamp(src.selectedBgAlpha ?? b.selectedBgAlpha, 0.05, 0.60, DEFAULT_CONFIG.selectedBgAlpha).toFixed(3),
    ),
    selectedBorderAlpha: Number(
      clamp(src.selectedBorderAlpha ?? b.selectedBorderAlpha, 0.1, 1, DEFAULT_CONFIG.selectedBorderAlpha).toFixed(3),
    ),
    selectedGlowAlpha: Number(
      clamp(src.selectedGlowAlpha ?? b.selectedGlowAlpha, 0, 0.85, DEFAULT_CONFIG.selectedGlowAlpha).toFixed(3),
    ),
    density,
    polishTopNav:
      typeof src.polishTopNav === 'boolean' ? src.polishTopNav : Boolean(b.polishTopNav ?? DEFAULT_CONFIG.polishTopNav),
    polishSectionHeaders:
      typeof src.polishSectionHeaders === 'boolean'
        ? src.polishSectionHeaders
        : Boolean(b.polishSectionHeaders ?? DEFAULT_CONFIG.polishSectionHeaders),
    polishFooter:
      typeof src.polishFooter === 'boolean' ? src.polishFooter : Boolean(b.polishFooter ?? DEFAULT_CONFIG.polishFooter),
    tabularTimestamps:
      typeof src.tabularTimestamps === 'boolean'
        ? src.tabularTimestamps
        : Boolean(b.tabularTimestamps ?? DEFAULT_CONFIG.tabularTimestamps),
    customCss: customCssRaw.slice(0, 8192),
  };
}

/** Gently upgrade untouched v1.0.0 configs to v1.1.0 vivid defaults while preserving custom project colors. */
export function migrateConfig(raw = {}) {
  if (!raw || typeof raw !== 'object') return sanitizeConfig(DEFAULT_CONFIG);
  const ver = Number(raw.schemaVersion || 1);
  if (ver >= CONFIG_SCHEMA_VERSION) return sanitizeConfig(raw);
  const upgraded = { ...raw, schemaVersion: CONFIG_SCHEMA_VERSION };
  if (raw.paletteId === 'neon' || !raw.paletteId) {
    upgraded.paletteId = 'laser-prism';
  }
  if (raw.headerTintAlpha === 0.13 || raw.headerTintAlpha === undefined) {
    upgraded.headerTintAlpha = DEFAULT_CONFIG.headerTintAlpha;
  }
  if (raw.selectedBgAlpha === 0.24 || raw.selectedBgAlpha === undefined) {
    upgraded.selectedBgAlpha = DEFAULT_CONFIG.selectedBgAlpha;
  }
  if (raw.selectedBorderAlpha === 0.68 || raw.selectedBorderAlpha === undefined) {
    upgraded.selectedBorderAlpha = DEFAULT_CONFIG.selectedBorderAlpha;
  }
  if (raw.selectedGlowAlpha === 0.36 || raw.selectedGlowAlpha === undefined) {
    upgraded.selectedGlowAlpha = DEFAULT_CONFIG.selectedGlowAlpha;
  }
  if (raw.vividGlow === undefined) {
    upgraded.vividGlow = true;
  }
  return sanitizeConfig(upgraded);
}

export function applyStylePreset(currentConfig, presetId) {
  const p = STYLE_PRESETS[presetId];
  if (!p) return sanitizeConfig(currentConfig);
  return sanitizeConfig(
    {
      ...currentConfig,
      stylePreset: p.id,
      railWidth: p.railWidth,
      headerTintAlpha: p.headerTintAlpha,
      colorizeFolderIcons: p.colorizeFolderIcons,
      vividGlow: typeof p.vividGlow === 'boolean' ? p.vividGlow : currentConfig.vividGlow,
      selectedFollowProjectColor: p.selectedFollowProjectColor,
      selectedBgAlpha: p.selectedBgAlpha,
      selectedBorderAlpha: p.selectedBorderAlpha,
      selectedGlowAlpha: p.selectedGlowAlpha,
      density: p.density,
    },
    currentConfig,
  );
}

/**
 * Build (2, x, y) high-specificity CSS for the left sidebar interior.
 * - Preserves Wallpaper Prism's outer frosted-glass sidebar carrier (`SB::before`).
 * - Cleanly overrides Prism's inner project-header / section-header pills (`0,4,1`)
 *   and Select Contrast's optional sidebar row rule (`1,3,2`).
 */
export function buildSidebarCss(rawConfig = DEFAULT_CONFIG) {
  const cfg = sanitizeConfig(rawConfig);
  if (!cfg.enabled) {
    return `/* ${PLUGIN_ID} v${PLUGIN_VERSION}: disabled */\n`;
  }

  const fixedRgb = hexToRgbTriplet(cfg.fixedAccentColor);
  const globalAccent = cfg.followPrismAccent ? `var(--prism-accent, ${cfg.fixedAccentColor})` : cfg.fixedAccentColor;
  const globalAccentRgb = cfg.followPrismAccent ? `var(--prism-accent-rgb, ${fixedRgb})` : fixedRgb;

  const root = `html[${DOM_IDS.rootAttr}="on"]:not(#_):not(#__) body`;
  const sbScope =
    ':is([data-testid="sidebar-split"] > div:first-child, .agy-sidebar, aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *))';
  const S = `${root} ${sbScope}`;

  const rowSel = ':is(.agy-sidebar-row, [data-testid="conversation-row-sidebar"])';
  const projHdrSel = ':is(button[data-testid="project-header"], [data-project-card="true"])';

  // Density tokens
  const densityMap = {
    compact: { projPy: '3.5px', rowPy: '3.5px', projFs: '12.5px', rowFs: '12px', groupGap: '3px', radius: '7px' },
    balanced: { projPy: '5px', rowPy: '5px', projFs: '13px', rowFs: '12.5px', groupGap: '6px', radius: '8px' },
    comfortable: { projPy: '6.5px', rowPy: '6.5px', projFs: '13.5px', rowFs: '13px', groupGap: '8px', radius: '9px' },
  };
  const d = densityMap[cfg.density] || densityMap.balanced;

  // Selected color expressions (project-row follows project color unless disabled)
  const projSelAccent = cfg.selectedFollowProjectColor
    ? `var(--sb-proj-accent, ${globalAccent})`
    : globalAccent;
  const projSelRgb = cfg.selectedFollowProjectColor
    ? `var(--sb-proj-accent-rgb, ${globalAccentRgb})`
    : globalAccentRgb;

  const hoverTintAlpha = Math.min(0.42, cfg.headerTintAlpha + 0.08).toFixed(3);
  const rowHoverAlpha = Math.min(0.24, Math.max(0.10, cfg.headerTintAlpha * 0.85)).toFixed(3);
  const selBgA = cfg.selectedBgAlpha.toFixed(3);
  const selBgFadeA = (cfg.selectedBgAlpha * 0.42).toFixed(3);
  const selBorderA = cfg.selectedBorderAlpha.toFixed(3);
  const selGlowA = cfg.selectedGlowAlpha.toFixed(3);

  const selBoxShadow = (rgbVar) => {
    const parts = ['inset 0 1px 0 rgba(255, 255, 255, 0.22)'];
    if (cfg.selectedGlowAlpha > 0.005) {
      parts.push(`0 0 ${cfg.vividGlow ? 16 : 12}px -2px rgba(${rgbVar}, ${selGlowA})`);
    }
    return parts.join(', ');
  };

  const hdrBorderAlpha = Math.min(0.85, cfg.vividGlow ? cfg.headerTintAlpha * 2.3 : cfg.headerTintAlpha * 1.45).toFixed(3);
  const railGlowCss = cfg.vividGlow
    ? `box-shadow: -2px 0 10px -2px rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), 0.52) !important;`
    : '';

  // Preset-specific rail & container styling
  let presetCss = '';
  if (cfg.stylePreset === 'chromatic') {
    presetCss = `
/* Preset 03 · Chromatic Project Rail */
${S} [${DOM_IDS.railWrapAttr}="project-header"],
${S} [${DOM_IDS.railWrapAttr}="project-row"] {
  ${cfg.railWidth > 0 ? `border-left: ${cfg.railWidth}px solid var(--sb-proj-accent, ${globalAccent}) !important;` : 'border-left: none !important;'}
  ${railGlowCss}
  margin-left: 6px !important;
  padding-left: 5px !important;
  box-sizing: border-box !important;
}
${S} [${DOM_IDS.railWrapAttr}="project-header"] {
  border-top-left-radius: 3px !important;
  margin-top: ${d.groupGap} !important;
}
${S} [${DOM_IDS.groupEndAttr}="true"] {
  border-bottom-left-radius: 3px !important;
  margin-bottom: ${d.groupGap} !important;
}
${S} ${projHdrSel}::before {
  background-color: rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${cfg.headerTintAlpha.toFixed(3)}) !important;
  background-image: ${cfg.vividGlow ? `linear-gradient(90deg, rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${Math.min(0.45, cfg.headerTintAlpha * 1.25).toFixed(3)}) 0%, rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${(cfg.headerTintAlpha * 0.45).toFixed(3)}) 100%)` : 'none'} !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border: 1px solid rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${hdrBorderAlpha}) !important;
  box-shadow: ${cfg.vividGlow ? `inset 0 1px 0 rgba(255, 255, 255, 0.14)` : 'none'} !important;
  border-radius: ${d.radius} !important;
}
${S} ${projHdrSel}:is(:hover, :focus-visible)::before {
  background-color: rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${hoverTintAlpha}) !important;
  border-color: rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${cfg.vividGlow ? '0.82' : '0.52'}) !important;
}`;
  } else if (cfg.stylePreset === 'aurora-tree') {
    presetCss = `
/* Preset 01 · Modern Aurora Tree */
${S} [${DOM_IDS.railWrapAttr}="project-header"] {
  margin-top: ${d.groupGap} !important;
}
${S} [${DOM_IDS.railWrapAttr}="project-row"] {
  ${cfg.railWidth > 0 ? `border-left: ${Math.max(1, Math.min(2, cfg.railWidth))}px solid rgba(var(--sb-proj-accent-rgb, 148, 163, 184), 0.34) !important;` : ''}
  margin-left: 15px !important;
  padding-left: 6px !important;
  box-sizing: border-box !important;
}
${S} ${projHdrSel}::before {
  background-color: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border: 1px solid transparent !important;
  box-shadow: none !important;
}
${S} ${projHdrSel}:is(:hover, :focus-visible)::before {
  background-color: rgba(255, 255, 255, 0.06) !important;
  border-color: rgba(255, 255, 255, 0.10) !important;
}`;
  } else if (cfg.stylePreset === 'frosted-cards') {
    presetCss = `
/* Preset 02 · Frosted Group Cards */
${S} [${DOM_IDS.railWrapAttr}="project-header"],
${S} [${DOM_IDS.railWrapAttr}="project-row"] {
  background-color: rgba(24, 27, 39, 0.52) !important;
  border-left: 1px solid rgba(255, 255, 255, 0.09) !important;
  border-right: 1px solid rgba(255, 255, 255, 0.09) !important;
  margin-left: 5px !important;
  margin-right: 5px !important;
  padding-left: 4px !important;
  padding-right: 4px !important;
  box-sizing: border-box !important;
}
${S} [${DOM_IDS.railWrapAttr}="project-header"] {
  margin-top: ${d.groupGap} !important;
  padding-top: 3px !important;
  border-top: 1px solid rgba(255, 255, 255, 0.11) !important;
  border-top-left-radius: 11px !important;
  border-top-right-radius: 11px !important;
}
${S} [${DOM_IDS.groupEndAttr}="true"] {
  margin-bottom: ${d.groupGap} !important;
  padding-bottom: 4px !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09) !important;
  border-bottom-left-radius: 11px !important;
  border-bottom-right-radius: 11px !important;
}
${S} ${projHdrSel}::before {
  background-color: rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${cfg.headerTintAlpha.toFixed(3)}) !important;
  background-image: none !important;
  border: none !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06) !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}`;
  } else if (cfg.stylePreset === 'linear-clean') {
    presetCss = `
/* Preset 04 · Linear Ultra-Clean */
${S} ${projHdrSel}::before {
  background-color: transparent !important;
  background-image: none !important;
  border: none !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
${S} ${projHdrSel}:is(:hover, :focus-visible)::before {
  background-color: rgba(255, 255, 255, 0.05) !important;
}`;
  } else if (cfg.stylePreset === 'crystal-prism') {
    presetCss = `
/* Preset 09 · Crystal Glass Prism */
${S} [${DOM_IDS.railWrapAttr}="project-row"] {
  ${cfg.railWidth > 0 ? `border-left: ${Math.max(1, Math.min(2, cfg.railWidth))}px solid rgba(255, 255, 255, 0.22) !important;` : ''}
  margin-left: 14px !important;
  padding-left: 6px !important;
  box-sizing: border-box !important;
}
${S} ${projHdrSel}::before {
  background-color: rgba(255, 255, 255, ${Math.max(0.03, cfg.headerTintAlpha * 0.6).toFixed(3)}) !important;
  background-image: linear-gradient(180deg, rgba(255,255,255,0.08), transparent) !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}`;
  }

  const folderIconCss = cfg.colorizeFolderIcons
    ? `
/* Project folder icon tinting */
${S} ${projHdrSel} svg {
  color: var(--sb-proj-accent, ${globalAccent}) !important;
  stroke: var(--sb-proj-accent, ${globalAccent}) !important;
  filter: drop-shadow(0 0 ${cfg.vividGlow ? '6px' : '4px'} rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${cfg.vividGlow ? '0.82' : '0.35'})) !important;
}`
    : '';

  const sectionHeadersCss = cfg.polishSectionHeaders
    ? `
/* Minimalist borderless section headers (專案 / 對話) */
${S} [${DOM_IDS.sectionWrapAttr}="true"],
${S} [${DOM_IDS.sectionWrapAttr}="true"]::before {
  background-color: transparent !important;
  background-image: none !important;
  border: none !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
${S} [data-testid="section-header"] {
  position: relative !important;
  padding-top: 6px !important;
  padding-bottom: 3px !important;
  gap: 8px !important;
}
${S} [data-testid="section-header"] h2 {
  font-size: 11px !important;
  font-weight: 700 !important;
  letter-spacing: 0.09em !important;
  color: rgba(148, 163, 184, 0.88) !important;
  opacity: 1 !important;
}
${S} [data-testid="section-header"]::after {
  content: "" !important;
  flex: 1 !important;
  height: 1px !important;
  margin-left: 6px !important;
  margin-right: 4px !important;
  background: linear-gradient(90deg, rgba(148, 163, 184, 0.28), transparent) !important;
  pointer-events: none !important;
}`
    : '';

  const topNavCss = cfg.polishTopNav
    ? `
/* Top navigation polish (+ 新增對話 CTA & quick links) */
${S} [${DOM_IDS.roleAttr}="nav-cta"] {
  background: linear-gradient(95deg, rgba(${globalAccentRgb}, 0.20) 0%, rgba(168, 85, 247, 0.16) 100%) !important;
  border: 1px solid rgba(${globalAccentRgb}, 0.44) !important;
  border-radius: 10px !important;
  color: #F8FAFC !important;
  font-weight: 600 !important;
  margin-right: 6px !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 2px 10px -4px rgba(${globalAccentRgb}, 0.35) !important;
  transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease !important;
}
${S} [${DOM_IDS.roleAttr}="nav-cta"]:is(:hover, :focus-visible) {
  background: linear-gradient(95deg, rgba(${globalAccentRgb}, 0.30) 0%, rgba(168, 85, 247, 0.24) 100%) !important;
  border-color: rgba(${globalAccentRgb}, 0.72) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 3px 14px -3px rgba(${globalAccentRgb}, 0.45) !important;
}
${S} [${DOM_IDS.roleAttr}="nav-item"] {
  border-radius: 8px !important;
  margin-right: 6px !important;
  transition: background-color 120ms ease, color 120ms ease !important;
}
${S} [${DOM_IDS.roleAttr}="nav-item"]:is(:hover, :focus-visible) {
  background-color: rgba(255, 255, 255, 0.07) !important;
  color: #F8FAFC !important;
}`
    : '';

  const footerCss = cfg.polishFooter
    ? `
/* Footer settings row subtle separator */
${S} [${DOM_IDS.roleAttr}="footer-settings"] {
  border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 8px !important;
  transition: background-color 120ms ease, color 120ms ease !important;
}
${S} [${DOM_IDS.roleAttr}="footer-settings"]:is(:hover, :focus-visible) {
  background-color: rgba(255, 255, 255, 0.07) !important;
  color: #FFFFFF !important;
}`
    : '';

  const timestampCss = cfg.tabularTimestamps
    ? `
/* Crisp tabular-nums timestamps */
${S} ${rowSel} .agy-row-status,
${S} ${rowSel} time,
${S} ${rowSel} > :last-child {
  font-variant-numeric: tabular-nums !important;
}`
    : '';

  const customBlock = cfg.customCss.trim()
    ? `\n/* User Custom Sidebar CSS */\n${cfg.customCss.trim()}\n`
    : '';

  return `/* ${PLUGIN_ID} v${PLUGIN_VERSION} — Left Sidebar Chromatic Polish Layer */
:root {
  --agy-sb-accent: ${globalAccent};
  --agy-sb-accent-rgb: ${globalAccentRgb};
}

/* Reverse inverted visual hierarchy: project headers brighter & bolder than chat rows */
${S} ${projHdrSel} {
  color: #F8FAFC !important;
  font-size: ${d.projFs} !important;
  font-weight: 650 !important;
  padding-top: ${d.projPy} !important;
  padding-bottom: ${d.projPy} !important;
  margin-right: 6px !important;
  width: calc(100% - 6px) !important;
  box-sizing: border-box !important;
  border-radius: ${d.radius} !important;
  transition: color 120ms ease, background-color 120ms ease !important;
}
${S} ${projHdrSel} :where(span, div, p) {
  color: inherit !important;
}
html.light ${sbScope} ${projHdrSel},
body.light ${sbScope} ${projHdrSel} {
  color: #0F172A !important;
}

/* Conversation rows base hierarchy + right-edge anti-clipping margin */
${S} ${rowSel} {
  position: relative !important;
  font-size: ${d.rowFs} !important;
  padding-top: ${d.rowPy} !important;
  padding-bottom: ${d.rowPy} !important;
  margin-right: 6px !important;
  width: calc(100% - 6px) !important;
  box-sizing: border-box !important;
  border-radius: ${d.radius} !important;
  border: 1px solid transparent !important;
  color: rgba(203, 213, 225, 0.84) !important;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease, box-shadow 120ms ease !important;
}
html.light ${sbScope} ${rowSel},
body.light ${sbScope} ${rowSel} {
  color: rgba(51, 65, 85, 0.88) !important;
}

/* Hover state for project child rows (tinted with project color) & standalone rows */
${S} ${rowSel}[${DOM_IDS.roleAttr}="project-row"]:not([data-selected="true"]):is(:hover, :focus-visible) {
  background-color: rgba(var(--sb-proj-accent-rgb, ${globalAccentRgb}), ${rowHoverAlpha}) !important;
  color: #F8FAFC !important;
}
${S} ${rowSel}[${DOM_IDS.roleAttr}="standalone-row"]:not([data-selected="true"]):is(:hover, :focus-visible),
${S} ${rowSel}:not([${DOM_IDS.roleAttr}]):not([data-selected="true"]):is(:hover, :focus-visible) {
  background-color: rgba(255, 255, 255, 0.065) !important;
  color: #F8FAFC !important;
}

/* Selected conversation row — project child rows */
${S} ${rowSel}[${DOM_IDS.roleAttr}="project-row"][data-selected="true"] {
  --row-bg: rgba(${projSelRgb}, ${selBgA}) !important;
  background-color: rgba(${projSelRgb}, ${selBgA}) !important;
  background-image: linear-gradient(90deg, rgba(${projSelRgb}, ${selBgA}) 0%, rgba(${projSelRgb}, ${selBgFadeA}) 100%) !important;
  border: 1px solid rgba(${projSelRgb}, ${selBorderA}) !important;
  box-shadow: ${selBoxShadow(projSelRgb)} !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
${S} ${rowSel}[${DOM_IDS.roleAttr}="project-row"][data-selected="true"]::before {
  content: "" !important;
  position: absolute !important;
  left: 3px !important;
  top: 5px !important;
  bottom: 5px !important;
  width: 3px !important;
  border-radius: 999px !important;
  background: ${projSelAccent} !important;
  box-shadow: 0 0 8px rgba(${projSelRgb}, 0.65) !important;
  pointer-events: none !important;
}

/* Selected conversation row — standalone rows under 對話 (or untagged fallback) */
${S} ${rowSel}:not([${DOM_IDS.roleAttr}="project-row"])[data-selected="true"] {
  --row-bg: rgba(${globalAccentRgb}, ${selBgA}) !important;
  background-color: rgba(${globalAccentRgb}, ${selBgA}) !important;
  background-image: linear-gradient(90deg, rgba(${globalAccentRgb}, ${selBgA}) 0%, rgba(${globalAccentRgb}, ${selBgFadeA}) 100%) !important;
  border: 1px solid rgba(${globalAccentRgb}, ${selBorderA}) !important;
  box-shadow: ${selBoxShadow(globalAccentRgb)} !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
${S} ${rowSel}:not([${DOM_IDS.roleAttr}="project-row"])[data-selected="true"]::before {
  content: "" !important;
  position: absolute !important;
  left: 3px !important;
  top: 5px !important;
  bottom: 5px !important;
  width: 3px !important;
  border-radius: 999px !important;
  background: ${globalAccent} !important;
  box-shadow: 0 0 8px rgba(${globalAccentRgb}, 0.65) !important;
  pointer-events: none !important;
}

${presetCss}
${folderIconCss}
${sectionHeadersCss}
${topNavCss}
${footerCss}
${timestampCss}
${customBlock}`;
}
