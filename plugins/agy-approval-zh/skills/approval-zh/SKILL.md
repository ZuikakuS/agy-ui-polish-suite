---
name: approval-zh
description: Open and control the Approval ZH sidecar panel to add React-safe Traditional Chinese bilingual annotations, deterministic high-risk badges, and optional dynamic translation to Antigravity permission and approval dialogs (coexisting cleanly with Select Contrast and Wallpaper Prism). Use when the user asks to open Approval ZH, customize bilingual approval styles, manage custom translation entries, configure optional dynamic risk translation, inspect live approval dialog DOM, or restore native display.
---

# Approval ZH (`agy-approval-zh`)

`agy-approval-zh` (`v1.0.1`) is an independent Antigravity Sidecar + Rules plugin that displays **non-destructive Traditional Chinese bilingual annotations** beneath English permission/approval dialog titles, options, and risk warnings — with **zero `app.asar` modifications**, **zero React text-node mutations**, and **full coexistence with `agy-select-contrast` and `agy-wallpaper-prism`**.

## 1. Opening the Control Panel

Surface a clickable `sidecar://` link so the user can open the control panel in the right-hand Auxiliary Pane with one click:

- [Approval ZH 控制面板](sidecar://agy-approval-zh/approval_zh_studio/)

To manage, enable, disable, or uninstall the plugin on Antigravity's Customizations page:

- [Approval ZH 外掛設定](customization://agy-approval-zh)

## 2. Key Capabilities

- **Layer 1 (`rules/AGENTS.md`)**: Guides agents to write Traditional Chinese task summaries (`toolSummary`) and `ask_question` prompts/options automatically.
- **Layer 2 (Offline Static Dictionary + Risk Badges)**: Zero-latency, 100% offline matching for Antigravity approval titles (`Allow ...?`), options (`Yes, allow this time`, `Yes, and always allow ...`, `No (tell the agent what to do instead)`), plus deterministic high-risk badges (`⚠ 含刪除操作`, `⚠ 影響工作區外檔案`, `⚠ 可能覆寫或不可逆`, `⚠ 沙盒外／網路權限`).
- **Layer 3 (Optional Dynamic Risk Translator)**: Defaults to `off`; optionally translates dynamic English security reviewer paragraphs via `gemini`, `ollama`, or `google-free` with SHA-256 LRU caching, while always preserving the English original above.
- **React-Safe & Coexistent**: Uses `data-agy-azh-*` attributes + CSS `::after` pseudo-elements so React reconciliation and `agy-select-contrast` remain untouched. Press `Ctrl+Alt+Shift+Z` in the host window to immediately strip injected styles and attributes.
