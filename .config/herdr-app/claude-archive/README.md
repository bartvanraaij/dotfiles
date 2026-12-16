# Herdr: Claude instructions, archived 2026-12-16

The user moved back from Herdr to Ghostty with tmux. Everything Claude was told about Herdr was taken out of the live instructions and kept here, to bring back if Herdr becomes the daily driver again.

## What is here, and where it came from

| Here | Restore to |
|---|---|
| `rules/herdr-app.md` | `~/.claude/rules/herdr-app.md` |
| `rules/herdr-todos.md` | `~/.claude/rules/herdr-todos.md` |
| `reference/herdr-app.md` | `~/.claude/reference/herdr-app.md` |
| `scripts/herdr-session.sh`, `herdr-todo.sh`, `herdr-todo.test.sh` | `~/.claude/` (the `my-spaces` and `todos` mods and the rules call them there) |
| `memory/herdr-test-in-private-tmux.md` | `~/.claude/projects/-Users-bartvanraaij--config/memory/`, plus its line in that folder's `MEMORY.md`: `- [Test herdr in private tmux](herdr-test-in-private-tmux.md) — check herdr rendering myself; env vars to unset, sidebar border = surface_dim` |
| `claude-md.md` | the Herdr parts of `~/.config/CLAUDE.md`, each under the heading it names |
| `workspace-checkup.md` | the Herdr parts of `~/.claude/skills/workspace-checkup/SKILL.md` |

Small mentions that were reworded and need no restore: `~/.claude/rules/pr-links.md` (where the link check ran), the memories `design-choices-show-and-ask.md` (.config), `gen1-phase-out.md` (agx-azure: its Herdr project was "AgxAzure Gen1") and `project_github_migration_todo.md` (merlin-api).

## Not archived, still in place

- `~/.config/herdr-app/` (layouts, mods, settings, `projects.json`) and `~/.config/herdr/` (the TUI): config only, read by Herdr and nothing else.
- `~/.claude/mods/session-resume/`: records the Claude session per Herdr terminal; does nothing outside Herdr.
- `~/.claude/mods/cache-keeper/`: keep-alive pings work everywhere; its state files per terminal are written only inside Herdr.
- `~/.claude/statusline.sh`: writes `~/.cache/claude-context/<terminal>` only inside Herdr.
- `~/.config/nvim/lua/plugins/vim-tmux-navigator.lua`: the herdr branch runs only with `HERDR_ENV=1` outside tmux.
- The tmux rule that replaced `rules/herdr-app.md`: `~/.claude/rules/tmux.md`. Bringing Herdr back means deciding which of the two applies, or making both say when each one does.
