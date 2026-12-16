# Herdr parts of the workspace-checkup skill (removed 2026-12-16)

From ~/.claude/skills/workspace-checkup/SKILL.md; each line as it stood, under the section it came from.

## description (frontmatter)

description: Use when the user asks for a checkup, update or maintenance of their terminal workspace or any part of it (Ghostty, tmux, Herdr, Neovim, zsh, git/delta, Claude Code config, Homebrew tools, color scheme), says things like "update everything", "nvim checkup", "is my setup up to date", or reports breakage, deprecation warnings or theme mismatches after an update.

## Workspace map rows

| Herdr app | `~/.config/herdr-app/`: tracked are only `layouts/my-main.json`, `keys.json`, `settings.json`, `projects.json`, `mods/claude-usage/`, `mods/my-changes/`, `mods/my-spaces/`, `mods/my-toast/`; with it `~/.claude/herdr-session.sh` and the rules `herdr-app.md` and `herdr-sessions.md` and `~/.claude/reference/herdr-app.md` (see `~/.config/CLAUDE.md`, Herdr) | the app updates itself and herdr-core (`hc`), offers Restart | `herdr-app check ~/.config/herdr-app/mods/<name>` per own mod; `herdr-app status` shows `errors` |
| herdr TUI | `~/.config/herdr/config.toml`, `navigate.sh` | `herdr update` | `herdr --version`; ctrl+h/j/k/l between panes and nvim splits (user tests) |
| Claude usage in tmux and Herdr | `~/.claude/statusline.sh` writes `rate_limits.five_hour` to `~/.cache/claude-usage` and `rate_limits.seven_day` to `~/.cache/claude-usage-7d` (`<pct> <reset>`, highest value per window, atomic rename), and `context_window` to `~/.cache/claude-context/<HC_TERMINAL_ID>` (JSON). `~/.config/tmux/claude-usage.sh` renders `✻ 42% (2h46m) \|` in `status-right`; the Herdr `claude-usage` mod reads all three | – | `~/.config/tmux/claude-usage.sh` prints the segment; `cat` the caches; if the status line JSON fields change, check the docs' status line schema |

## Color scheme bullet

- Herdr app: follows macOS appearance (no theme in its settings.json), not `theme`. Own mods use theme colors (`theme()`), except the Claude orange/red of the usage button. herdr TUI: Primer colors in `config.toml`, `auto_switch` follows the terminal.

## Procedure step 2 bullet

   - Herdr app after an update: every own mod passes `herdr-app check`; clones (`my-main`, `my-changes`, `my-spaces`, `my-toast`) don't get Herdr's changes, so compare them with the shipped `layouts/main.json`, `mods/changes/main.js`, `mods/spaces/main.js` and `mods/toast/main.js` (`cloned_from` in `mod.json` / the layout holds the version they were copied from) and port fixes the user wants. Read the new `~/.config/herdr-app/AGENTS.md` for API changes; also check for a `<name>-edited` folder or layout (Herdr moved a hand-edited shipped file aside).

## Procedure step 5

5. **Check health.** Neovim checks below; `zsh -ic exit`; `tmux source-file` (a `duplicate session: main` message is expected and harmless); `herdr-app check` per own mod and `herdr-app status` without errors; theme consistency against the color section.

## Fragile spots rows

| Where | Depends on |
|---|---|
| `plugins/vim-tmux-navigator.lua` herdr branch | detects herdr by `HERDR_ENV=1` (set by the herdr TUI); the Herdr app sets `HC_TERMINAL_ID` instead, so the branch doesn't run there |
| Herdr `claude-usage` mod | the statusline cache formats above; `layout()` node ids `panel` / `panel-body` and the shared `workspace.panels` list of the shipped tabs mod; a mod can't import across mod folders, so the button lives in its own layout block |
| Herdr `my-changes` mod | a clone of `changes`: dotfiles fallback (`~/.dot`, tracked files only); no commit field: the agent commits |

## Safety bullet

- Herdr: `herdr-app do …` acts on the user's live window; keep it to what's needed and undo layout clicks you made. `herdr-app shot` for looking, `herdr-app check` for loading. Never edit shipped layouts or mods: Herdr moves them aside on the next start.
