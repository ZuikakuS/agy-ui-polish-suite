---
name: sidebar-craft
description: Open and control the Sidebar Craft sidecar panel to beautify Antigravity's left sidebar with chromatic project rails, tinted folder icons, clear project-vs-chat hierarchy, per-project custom colors, and glow-framed selected rows (coexisting cleanly with Wallpaper Prism and Select Contrast). Use when the user asks to open Sidebar Craft, adjust sidebar presets/palettes/project colors, inspect live sidebar DOM, or restore native sidebar appearance.
---

# Sidebar Craft (`agy-sidebar-craft`)

`agy-sidebar-craft` (`v1.0.0`) is an independent, zero-token Antigravity Sidecar plugin that transforms the left sidebar with **Chromatic Project Rails (`03 · 霓虹專案色帶`)**, stable per-project color assignment + manual overrides, and polished top/section/selected/footer hierarchy while **preserving Wallpaper Prism's frosted-glass wallpaper backdrop** and **making zero modifications to `app.asar`**.

## 1. Opening the Control Panel

Surface a clickable `sidecar://` link so the user can toggle the control panel in the right-hand Auxiliary Pane with one click:

- [Sidebar Craft 控制面板](sidecar://agy-sidebar-craft/sidebar_studio/)

To enable, disable, or uninstall the plugin on Antigravity's Customizations page:

- [Sidebar Craft 外掛設定](customization://agy-sidebar-craft)

## 2. Key Capabilities

- **5 Switchable Sidebar Style Presets**: `chromatic`（主力預設：`03 · 霓虹專案色帶`）、`aurora-tree`（`01 · 現代樹狀星光`）、`frosted-cards`（`02 · 分組玻璃卡片`）、`linear-clean`（`04 · Linear 極簡工整`）、`crystal-prism`（`09 · 水晶極光漸層`）。
- **Auto Stable Project Palette + Per-Project Custom Colors**: 4 curated 10-color palettes (`neon`, `pastel`, `gemstone`, `warm-earth`) with deterministic project-name hashing plus live auto-discovered per-project color pickers in the panel.
- **Coexistence & Safety**: Leaves Wallpaper Prism's outer sidebar glass carrier intact, cleanly supersedes `agy-select-contrast`'s optional sidebar row rule via `(2, x, y)` specificity, never mutates text nodes (safe for React and Chinese localization), and supports instant emergency restore via **`Ctrl+Alt+Shift+S`**.
