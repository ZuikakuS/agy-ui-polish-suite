# AGY優化 — Antigravity 多插件工具組（`agy-ui-polish-suite`）

本儲存庫收錄三款獨立的 Antigravity Sidecar / Rules 優化插件，皆遵循以下設計原則：
- **零外部 npm 依賴**（純 Node.js >=22 ESM）
- **零 `app.asar` 修改**（純 Ephemeral CDP 動態注入，可一鍵清除還原）
- **零 React 文字節點破壞**（安全共存，互不干擾，完整相容 Wallpaper Prism）

## 收錄插件

| 插件 ID | 顯示名稱 | 版本 | 功能摘要 | 路徑 |
| :--- | :--- | :--- | :--- | :--- |
| `agy-select-contrast` | Select Contrast（選項對比強化） | `v1.0.0` | 強化多選／選項選單已選與未選視覺對比，完整共存 Wallpaper Prism | `plugins/agy-select-contrast/` |
| `agy-approval-zh` | Approval ZH（權限繁中對照） | `v1.0.1` | 為 Antigravity 英文權限確認視窗加上繁體中文雙語附註、本地高危關鍵字標記、可選動態風險翻譯與繁中規則 | `plugins/agy-approval-zh/` |
| `agy-sidebar-craft` | Sidebar Craft（側邊欄霓虹美化） | `v1.1.0` | 為左側欄加上多彩專案色軌、資料夾著色、清晰層級與選中發光外框，支援每專案自訂色票 | `plugins/agy-sidebar-craft/` |

## 常用指令

```powershell
# 執行全部三款插件驗證測試
npm test

# 個別測試
npm run test:contrast
npm run test:approval-zh
npm run test:sidebar

# 安裝至本機 Antigravity 插件目錄 (~/.gemini/config/plugins/)
npm run install:all
npm run install:contrast
npm run install:approval-zh
npm run install:sidebar
```
