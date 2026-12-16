# Agent Office

A general-purpose Orca right-sidebar plugin that visualizes **all Orca Bots and Git Worktree Agents** in a live animated 2D Pixel Art office, with one-click jump navigation to any bot or agent.

## Features

- **Automatic Discovery:** Discovers all Orca Bots (`kind: "folder"`) and Git Worktree Agents (`kind: "worktree"`) across your workspaces — zero project-specific config.
- **Animated 2D Pixel Art Office (`src/panel.html` + `src/panel-app.js`):**
  - Procedural HiDPI HTML5 Canvas pixel art — **100% offline**, zero external network calls or CDN assets.
  - Theme-aware studio palettes synced to Orca's light and dark themes (`--orca-*` CSS variables and `orca.on('theme')`).
  - Distinct deterministic pixel avatars with `BOT` (glowing antenna visor) vs `WORKER` (headphones, glasses, hats) visual cues.
  - Live animations: typing hands & scrolling monitor code when `working`, waving + pulsing `!` alert badge when `blocked`/`waiting`/`permission`, smooth waypoint walking to the steaming espresso bar & sofa lounge when `idle` or `done`.
- **Click-to-Jump Navigation:** Click any character (or row in the compact `List` view) to focus their terminal (`terminal.focus`) or open their workspace (`workspace.open`).
- **Interactive HUD:** Live status counters (`Working`, `Needs You`, `Idle`), filter pills (`All`, `Bots`, `Workers`, `Active`), `Office` / `List` view toggle, hover tooltips, and an optional `Demo` preview mode.

## Capabilities Requested

- `workspace:read` — list Bots and Worktree workspaces and their statuses, and receive workspace change events.
- `agent:read` — list agents running inside active workspaces and receive `agent.status.changed` events.
- `workspace:write` — focus a clicked agent's terminal or open its workspace in Orca.

## Verify & Install

```sh
orca plugin types . --json
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
orca plugin inspect . --json
```

To install locally after reviewing the capabilities:

```sh
orca plugin install C:\www\agent-office-plugin --json
# Review the requested capabilities and re-run with the printed --approve <fingerprint>
orca plugin open local.agent-office --panel office
```
