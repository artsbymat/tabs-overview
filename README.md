# Tabs Overview

Browse open tabs in the current Obsidian desktop window. The overview mirrors split panes and shows previews when available.

Run **Tabs Overview: Toggle overview** from the command palette. Assign a shortcut under **Settings → Hotkeys**.

- Type to filter titles. Use the arrow keys and Enter to switch tabs, or Esc to dismiss.
- Select × to close a tab.
- Drag a card onto the workspace to arrange tabs using Obsidian’s drop targets. Dragging relies on an internal Obsidian API and may be unavailable in some versions.

## Local development

Run `npm ci`, then `npm run build` and `npm run lint`. Copy `main.js`, `manifest.json`, and `styles.css` into the vault’s `.obsidian/plugins/tabs-overview/` directory. Enable the plugin under **Settings → Community plugins**.
