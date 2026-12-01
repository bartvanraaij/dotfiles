# Local notes: Bart's Herdr setup

Read with AGENTS.md. The full setup is described in `~/.config/CLAUDE.md` (section Herdr); this file lists what depends on things outside this folder.

## Prompt cache (cache-keeper)

`~/.claude/mods/cache-keeper/` is a Claude Code mod in every Claude session (design: its `DESIGN.md`). It keeps the 1-hour prompt cache warm with keep-alive pings for 3 hours after a session's last real work, and asks before a typed prompt wakes a cold session. It writes two kinds of files that mods here read:

- `~/.cache/claude-cache/state/<terminal>.json`: per Herdr terminal (`HC_TERMINAL_ID`): `ttl`, `context`, `lastRequestAt`, `lastWorkAt`, `keepWarmUntil` (Unix seconds), `lastTurnPing`, `busy`. Removed when the session ends.
- `~/.cache/claude-cache/ledger/YYYY-MM-DD/<session>.jsonl`: one line per API request with token counts and `kind` (`cold`, `ping`, `subagent`, `normal`).

Readers:

- `mods/claude-usage`: `cache.js` reads both. Each Context row shows the cache state as a glyph with the details on hover: none while pings keep it warm, crossed flame (no pings, still warm), snowflake in ice blue (cold). The "Cache, last 5 hours" section counts cold rebuilds and pings since the 5-hour window started. Green, yellow and red stay for the usage limits.
- `mods/my-pane`: clone of `pane`, the pane header in `layouts/my-main.json`. A Claude pane gets a chip with context size, fill and the same cache glyph. `cache.js` there is a copy of the reading part of claude-usage's (a mod can't import from another mod's folder).
- `mods/my-spaces`: plays the done and blocked sounds itself.

## Sounds

`settings.json` has `"sounds": { "enabled": false }`. `my-spaces` plays `done` and `blocked` on agent status changes instead, so a keep-alive ping (a short turn that ends `done`) stays silent; its done column, and the pane header's done dot, show as idle, unless real work finished before the ping and nobody has looked yet (`done.js`, in both mods). Herdr reports `done` only for an agent that finished while not looked at, so the done sound keeps Herdr's own rule. Agent toasts are not used for this: in a check on 2026-11-27 none reached `my-toast` for a terminal in the shown tab or without a pane.
