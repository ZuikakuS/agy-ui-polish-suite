# Select Contrast (`agy-select-contrast`)

> 專為 Google Antigravity 2.x 打造的獨立輕量選單對比強化外掛（Sidecar Plugin）  
> **零修改 `app.asar`** · **零 Agent Token 消耗** · **與 `agy-wallpaper-prism` 完美共存**

## 解決的問題

當 Antigravity 彈出多選或單選卡片（`[data-testid="ask-question-option"]`）時，特別是在搭配 `agy-wallpaper-prism`（Wallpaper Prism）使用時，Prism 的卡片樣式會以 `!important` 統一覆蓋所有選項的背景與邊框，導致「已選」與「未選」項目只剩下微弱的文字亮度差，不容易一眼分辨。

本外掛透過獨立的輕量 Sidecar 進程與無侵入式 Zero-Enable Ephemeral CDP，在宿主視窗注入更高權重（`(1, x, y)`）的選項對比樣式，**不受 Wallpaper Prism 自更新影響**，也不會破壞中文漢化或 React 渲染。

## 核心功能

- **多層級狀態辨識引擎**（`src/host/contrast-inject.js`）：
  1. 優先讀取標準語義屬性（`aria-checked` / `aria-selected` / `aria-pressed` / `data-selected` / `data-state` 與內部 checkbox）。
  2. 次之辨識非 hover/focus 的 Tailwind/樣式 class（如 `bg-primary`、`border-primary`、`text-foreground` vs `text-muted-foreground`）。
  3. 最後以零閃爍同步亮度比對 + 狀態簽名記憶（解決「全選」或「全未選」邊界情況）作為備援。
- **4 套內建高對比預設**：`鮮明對比 Vivid`、`翡翠確認 Emerald`、`霓虹高顯 Neon`、`極簡清晰 Minimal`。
- **即時互動預覽與細部調校**：可連動 `--prism-accent` 或自訂色票、調整底色強度、邊框亮度、發光、左側色條寬度、未選項淡化透明度、右側 `✓` 勾選徽章、已選文字加粗，以及選配強化左側欄已選對話列。
- **內建即時 DOM 診斷器**：一鍵檢查當前視窗中所有 `[data-testid="ask-question-option"]` 的實際屬性、class 與辨識結果。
- **安全與緊急還原**：隨時在控制面板一鍵停用，或按 **`Ctrl+Alt+Shift+C`** 立即清除所有注入樣式。

## 安裝與使用

需求：Node.js `>= 22.0.0`，且 Antigravity 已透過 `--remote-debugging-port=9339` 啟動（若已使用 Wallpaper Prism 普通快捷方式自動載入，則已滿足條件）。

```powershell
# 1. 執行自動化測試
npm test

# 2. 以真實資料夾安裝至 ~/.gemini/config/plugins/agy-select-contrast
npm run install:local
```

安裝後，在 Antigravity 中開啟：
- 外掛管理頁：`customization://agy-select-contrast`
- 控制面板：`sidecar://agy-select-contrast/contrast_studio/`

如需移除：

```powershell
npm run uninstall:local
```
