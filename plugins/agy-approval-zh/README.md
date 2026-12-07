# Approval ZH (`agy-approval-zh`)

Antigravity 權限與指令確認彈窗的**繁體中文雙語對照插件**（v1.0.1）。

## 核心特色

- **Layer 1 規則層（`rules/AGENTS.md`）**：隨插件啟用，自動引導 AI 在互動選擇題（`ask_question`）與工具任務摘要（`toolSummary`）一律使用繁體中文。
- **Layer 2 離線字典與高危標記（0ms、100% 離線）**：自動將 `Allow ...?`、`Yes, allow this time`、`Yes, and always allow ...`、`No (tell the agent what to do instead)` 等系統選項加上繁體中文副標，並對 `rmtree`、`outside workspace`、`overwrite` 等高風險關鍵字自動加上 `⚠ 風險提示`。
- **Layer 3 動態風險說明翻譯（預設 `off`，可選開啟）**：需要時可於控制面板開啟 `gemini`、`ollama` 或 `google-free` 後端，非同步翻譯動態英文安全說明並自動快取。
- **React 安全與完整共存**：不修改 `app.asar`、不改寫任何 React 文字節點，以 `data-agy-azh-zh` + CSS `::after` 呈現，與 `agy-select-contrast` 及 `agy-wallpaper-prism` 完美共存。
- **緊急還原快捷鍵**：於 Antigravity 主視窗按 `Ctrl+Alt+Shift+Z` 可立即清除全部注入樣式與屬性。

## 指令

```powershell
# 執行自動化驗證
npm test

# 安裝至 ~/.gemini/config/plugins/agy-approval-zh
npm run install:local

# 移除本機安裝
npm run uninstall:local
```

安裝後可於 Antigravity 對話中開啟 [Approval ZH 控制面板](sidecar://agy-approval-zh/approval_zh_studio/) 或前往 [外掛管理頁面](customization://agy-approval-zh)。
