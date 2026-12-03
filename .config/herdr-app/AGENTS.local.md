# Local notes: Bart's Herdr setup

Read with AGENTS.md. The full setup is described in `~/.config/CLAUDE.md` (section Herdr); this file lists what depends on things outside this folder.

## Prompt cache (cache-keeper)

`~/.claude/mods/cache-keeper/` is a Claude Code mod in every Claude session (design: its `DESIGN.md`). It keeps the 1-hour prompt cache warm with keep-alive pings for 3 hours after a session's last real work, and asks before a typed prompt wakes a cold session. It writes two kinds of files that mods here read:

- `~/.cache/claude-cache/state/<terminal>.json`: per Herdr terminal (`HC_TERMINAL_ID`): `ttl`, `context`, `lastRequestAt`, `lastWorkAt`, `keepWarmUntil` (Unix seconds), `lastTurnPing`, `busy`. Removed when the session ends.
- `~/.cache/claude-cache/ledger/YYYY-MM-DD/<session>.jsonl`: one line per API request with token counts and `kind` (`cold`, `ping`, `subagent`, `normal`).

Readers:

- `mods/claude-usage`: `cache.js` reads both. A Context row shows a yellow clock at the right of its title once keep-alive pings have stopped (time left on hover) and a yellow warning triangle (⚠️ style) once the cache is cold (how long, and the cost of the next prompt, on hover); while pings keep it warm it shows nothing. The "Cache, last 5 hours" section counts cold rebuilds and pings since the 5-hour window started.
- `mods/my-pane`: clone of `pane`, the pane header in `layouts/my-main.json`. A Claude pane gets a chip with its context size and a bar toward compaction, and the same clock or triangle left of that chip. `cache.js` and `context.js` there are copies of the reading parts of claude-usage's `cache.js` and `usage.js` (a mod can't import from another mod's folder). `resume.js` there draws the "Resume Claude session" button on a bare shell from `~/.cache/claude-resume/<terminal>.json`, written by `~/.claude/mods/session-resume` (its `DESIGN.md`); tests: `node --test mods/my-pane/resume.test.mjs`.
- `mods/my-spaces`: plays the done and blocked sounds itself, and fills a Claude column in the tab box yellow in the last hour before its cache goes cold, once no keep-alive ping is left (red and blue go first); a cold one is gray again.

## Sounds

`settings.json` has `"sounds": { "enabled": false }`. `my-spaces` plays `done` and `blocked` on agent status changes instead, so a keep-alive ping (a short turn that ends `done`) stays silent; its done column, and the pane header's done dot, show as idle, unless real work finished before the ping and nobody has looked yet (`done.js`, in both mods). Herdr reports `done` only for an agent that finished while not looked at, so the done sound keeps Herdr's own rule. Agent toasts are not used for this: in a check on 2026-11-27 none reached `my-toast` for a terminal in the shown tab or without a pane.

## Todos

`todos.json` holds the Todos list's todos (`mods/todos`). Writers: `~/.claude/herdr-todo.sh` (Claude, via `~/.claude/rules/herdr-todos.md`) and the mod's × button. The script writes via rename; the mod writes with `writeTextFile(path, text, expected)` and retries once. Design: `DESIGN-todos.md`.
