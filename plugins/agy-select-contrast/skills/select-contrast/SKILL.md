---
name: select-contrast
description: Open and control the Select Contrast sidecar panel to enhance selected vs. unselected visual contrast on Antigravity multi-select and option menus (coexisting cleanly with Wallpaper Prism). Use when the user asks to open Select Contrast, adjust option highlight colors or presets, inspect live menu DOM state, or disable/restore option styling.
---

# Select Contrast (`agy-select-contrast`)

`agy-select-contrast` (`v1.0.0`) is an independent, zero-token Antigravity Sidecar plugin that enhances visual contrast between selected and unselected items in Antigravity's option/multi-select menus (`[data-testid="ask-question-option"]`) with **zero `app.asar` modifications** and **full coexistence with `agy-wallpaper-prism`**.

## 1. Opening the Control Panel

Surface a clickable `sidecar://` link so the user can open the control panel in the right-hand Auxiliary Pane with one click:

- [Select Contrast 控制面板](sidecar://agy-select-contrast/contrast_studio/)

To manage, enable, disable, or uninstall the plugin on Antigravity's Customizations page:

- [Select Contrast 外掛設定](customization://agy-select-contrast)

## 2. Key Capabilities

- **4 Built-in High-Contrast Presets**: `vivid`（鮮明對比）, `emerald`（翡翠確認）, `neon`（霓虹高顯）, `minimal`（極簡清晰）.
- **Wallpaper Prism Coexistence**: Uses `:not(#_)` `(1, x, y)` high-specificity rules so selected highlights never get flattened by Prism's `!important` card rules, and optionally syncs with `--prism-accent`.
- **Live Interactive Preview & DOM Diagnostic**: Includes a clickable preview card inside the Sidecar panel plus a **🔍 偵測目前選單 DOM** diagnostic button to inspect live option attributes/classes in the host window.
- **Instant Toggle & Emergency Escape**: Toggle on/off cleanly from the Sidecar panel, or press `Ctrl+Alt+Shift+C` in the host window to strip all injected styles immediately.
