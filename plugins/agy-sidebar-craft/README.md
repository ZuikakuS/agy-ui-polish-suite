# Sidebar Craft (`agy-sidebar-craft`)

> 專為 Google Antigravity 2.x 打造的獨立左側邊欄霓虹美化外掛（Sidecar Plugin）  
> **Version `1.1.0`** · **MIT License** · **零外部依賴** · **零修改 `app.asar`** · **零 Agent Token 消耗** · **保留 Wallpaper Prism 毛玻璃背景**

## 核心亮點

- **主力風格 `03 · 霓虹專案色帶`**：為每個專案群組加上專屬高飽和發光左側色帶、資料夾 SVG 霓虹著色、提亮加粗專案標題（解決「專案比對話暗」的主從倒置），並讓選中對話列呈現同專案色柔光暈。
- **8 套 10 色調色盤（含 4 套超鮮豔霓虹首選）＋ 個別專案自訂色票**：
  - 高飽和鮮豔首選：**`P03 · 雷射光譜彩虹`**（預設）、**`P04 · VTuber 應援螢光棒`**、**`P01 · 電光賽博 2077`**、**`P07 · 電競 RGB 炫彩`**
  - 另附 4 套柔和／質感調色盤（柔和霓虹、柔和馬卡龍、寶石深彩、暖秋大地）
  - 採用 FNV-1a 穩定雜湊（重啟與排序不跳色），並可於控制面板針對任何已偵測專案指定專屬色票。
- **5 款精選風格即時切換**：`03 · 霓虹專案色帶`、`01 · 現代樹狀星光`、`02 · 分組玻璃卡片`、`04 · Linear 極簡工整`、`09 · 水晶極光漸層`。
- **全區域一體化美化（可分區開關）**：美化頂部 `+ 新增對話` 漸層強調按鈕、去框化 `專案`／`對話` 區段標題（極簡小標＋漸層細線）、等寬時間標記、三段行距密度、超鮮豔發光開關（`vividGlow`）與底部 `設定` 分隔列。
- **零衝突共存與緊急還原**：保留 `agy-wallpaper-prism` 最外層毛玻璃與動態桌布透光、支援與 `agy-select-contrast` 共存、零文字節點改動（相容中文漢化），並內建緊急還原快捷鍵 **`Ctrl+Alt+Shift+S`**。

## 安裝與使用

需求：Node.js `>= 22.0.0`，且 Antigravity 已透過 `--remote-debugging-port=9339` 啟動。

```powershell
git clone https://github.com/ZuikakuS/agy-ui-polish-suite.git
cd agy-ui-polish-suite/plugins/agy-sidebar-craft

# 1. 執行自動化測試
node test/verify.mjs

# 2. 以真實資料夾安裝至 ~/.gemini/config/plugins/agy-sidebar-craft
node scripts/install-local.mjs
```

安裝後可於 Antigravity 開啟：
- 外掛管理頁：`customization://agy-sidebar-craft`
- 控制面板：`sidecar://agy-sidebar-craft/sidebar_studio/`

如需移除：

```powershell
node scripts/install-local.mjs --uninstall
```

## 授權條款

[MIT License](./LICENSE)
