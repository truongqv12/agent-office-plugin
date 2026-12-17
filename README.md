# Agent Office

An Orca right-sidebar plugin that shows your Orca bots and the workers they dispatch as a live 2D pixel art office, with click-to-jump navigation and an honor board of finished work and recorded token use.

## Who is in the office

- **One character per bot.** A bot is a folder workspace under `~/.orca/bots/<slug>` with a `bot.json`; its `id` is the character's identity. Old finished chats in a bot's home never become extra characters, and group chat folders (no `bot.json`) are not bots.
- **Workers only while they run.** A worker workspace appears while an agent in it is working or waiting on you, and leaves (walks out the door) when it finishes. The office header counts the finished workers it hides.
- **Workers sit with their bot.** Which bot dispatched a worker comes from `orca worktree ps --json` (the `bot` column). Workers sit at the free desks in their bot's pod; a pod holds the bot and three workers, and extra workers show as `+N` on the pod sign. Workers no bot claims share a pod per project.
- **Seats do not move.** A bot keeps its pod by identity (saved in plugin storage, so it survives restarts), and a worker keeps its desk while it stays. Switching the session you look at in Orca, filters and resizing never reshuffle anyone; filters only dim characters.

## Office

- Team pods with name signs, a window wall whose sky follows the time of day, a wall clock, a glass meeting room with a whiteboard of live counts, a coffee bar and sofa lounge, plants and the entrance door.
- Working characters type at a live monitor, characters waiting on you stand and wave with `!`, idle bots doze at their desk and take short, deterministic coffee or meeting breaks.
- Every character wears a game-style nameplate: a status icon and bar in the header chips' colours (green working, amber waiting on you, grey idle, brown on a break, blue leaving), and its name, in gold for bots and white for workers.
- The room is painted once into an offscreen layer; each frame only draws monitors, the clock and characters, at 12 fps when nobody moves and 30 fps while someone walks. Nothing renders while another tab is shown.
- `Danh sách` lists everyone grouped by team; `Demo` shows a labelled sample office.

## Honor board (`Vinh danh`)

- **Finished work** comes from `orca bot work list --bot <name> --json` (items in state `completed`), with the worker that did it and its PR.
- **Tokens** come from Orca's session history, `agent.listSessions` (`totalTokens`), read once for Orca's 200 most recent sessions. A work item is matched to its session by title, else by start time in the same workspace. A bot's total includes the sessions of workers it dispatched.
- **Antigravity.** Orca records `totalTokens = 0` for every Antigravity session, so the board reads Antigravity's own usage records instead: one conversation database per session at `<Orca userData>/agy-sessions/<hash>/conversations/<sessionId>.db` (`ORCA_USER_DATA_PATH`), opened read-only with `node:sqlite`. Each `gen_metadata` row is one model call; the board adds its uncached input, output and cache-read tokens, the way Orca counts Claude sessions. See `src/antigravity-usage.ts` for the field layout.
- **No estimates.** When no count was recorded, the board says `không có số liệu` and why (no matching session, an Antigravity session with no database, or a Claude, Codex or Copilot session Orca did not count). A coverage section shows, per agent, how many sessions have a count.
- Workspaces no bot dispatched (for example your own checkout) rank separately and are not listed as finished work.

## Capabilities

- `workspace:read`: list bot and worker workspaces and their status; workspace change events.
- `agent:read`: list agents in each workspace; `agent.status.changed` events.
- `workspace:write`: focus a clicked agent's terminal or open its workspace.
- `history:read`: read Orca's session history for token counts (`agent.listSessions`).
- `storage:own`: remember each bot's pod across restarts.

The worker also reads Antigravity's conversation databases under Orca's userData folder (read-only, for token counts) and runs the Orca CLI that ships with Orca (`<resources>/bin/orca`) for `orca worktree ps` and `orca bot work list`. Without it, workers still show (in project pods) and the honor board lists finished sessions only.

## Verify and install

```sh
npx -y -p typescript@5 tsc -p . --noEmit
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
```

To try the working tree without touching an installed copy:

```sh
orca plugin dev load . --json        # approve with the printed fingerprint
orca plugin open local.agent-office --panel office
orca plugin dev unload local.agent-office
```

To update a copy installed from GitHub (`orca plugin install truongqv12/agent-office-plugin`) once the change is on the default branch:

```sh
orca plugin update truongqv12.agent-office --json   # prints approval_required with the new fingerprint
orca plugin update truongqv12.agent-office --approve <fingerprint> --json
```

Orca asks again because this version adds `history:read` and `storage:own`.
