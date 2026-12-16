# Herdr parts of ~/.config/CLAUDE.md (removed 2026-12-16)

Restore each part to the place named in its heading.

## Intro, after the first paragraph

**Trying out Herdr.** The user is trying the Herdr app (see Herdr below) as their daily driver instead of Ghostty + tmux. The tmux setup stays as it is and must keep working: keep both in mind when changing anything they share (Claude usage, nvim pane navigation, theme).

## Commit messages, app list (line 44)

- `<app>` is the part of the workspace that changed: `nvim`, `zsh`, `tmux`, `herdr` (the TUI, `herdr/`), `herdr-app` (the desktop app, `herdr-app/`), `ghostty`, `fresh`, `theme`, `git`, `diffpane`, `Brewfile`, `claude` (Claude Code config, rules, CLAUDE.md), `workspace-checkup`, ...

## How the pieces connect: Ghostty → tmux sessions

**Ghostty → tmux sessions.** `ghostty/config.ghostty` `command` starts every window in tmux (the line is commented out while the user tries Herdr; uncommenting it brings this back): the first attaches/creates session `main` (`new-session -A`), each further window gets its own session grouped with `main` (`main-1`, …, `destroy-unattached`). `tmux/tmux.conf` also runs `new-session -s main` whenever the server starts, so anything that creates `main` must tolerate it already existing.

## How the pieces connect: Claude usage (whole paragraph)

**Claude usage in tmux and Herdr.** `~/.claude/statusline.sh` writes three caches, each via rename so readers never see half a file:
- `~/.cache/claude-usage`: the 5-hour window, `<used_pct> <resets_at>`. `tmux/claude-usage.sh` renders it in `status-right`; the format must stay as it is for tmux.
- `~/.cache/claude-usage-7d`: the weekly window, same format. Both limit caches keep the highest value per window: a lower value is stale (an idle session redrawing), a later reset time is a new window.
- `~/.cache/claude-context/<terminal>`: context fill per Herdr terminal (`HC_TERMINAL_ID`, e.g. `t3`), JSON `{used, tokens, size, compactAt, model}`; `compactAt` is the token count where Claude Code compacts: its auto-compact window (the model's `modelSettings` entry in `~/.claude/settings.json`, else the top-level `autoCompactWindow`, else `auto`, 400K on a 1M window) minus the 33K it keeps free for the summary. Written only inside Herdr.

The Herdr app's `claude-usage` mod reads all three (see Herdr).

## Herdr section (before ## Neovim), with Resume after reboot and Prompt cache

## Herdr

Two programs share the name:
- **Herdr app** (`herdr-app`, config in `~/.config/herdr-app/`): the desktop app the user is trying as daily driver. Its terminals run in herdr-core (`hc`), so they survive closing or updating the window.
- **herdr TUI** (`herdr`, config in `herdr/`): the terminal version. `herdr/config.toml` has the GitHub Primer theme (light/dark follows the terminal), the tmux prefix and split keys, and ctrl+h/j/k/l through `herdr/navigate.sh`, which moves between herdr panes and nvim splits (with `nvim/lua/plugins/vim-tmux-navigator.lua`, which detects herdr by `HERDR_ENV=1`).

**Herdr app.** `~/.config/herdr-app/AGENTS.md` is the app's own manual, rewritten by the app on every start: read it before changing anything there. Main points:
- Everything is files and applies live: `layouts/<name>.json` (the window), `keys.json`, `settings.json`, `mods/<name>/` (panels in JavaScript, gpui-kit; types in `gpui-kit.d.ts` and `herdr.d.ts`).
- Shipped layouts and mods are replaced on every start. Change them only through clones (`herdr-app do layout.clone|mod.clone '{"name":"…","as":"…"}'`); a clone gets no Herdr updates after that.
- A mod can't import from another mod's folder (`herdr-app check` fails with "resolves outside the application directory").
- The look follows macOS appearance (settings.json sets no theme), not the `theme` zsh function.

The user's own parts, all tracked in dot:
- `layouts/my-main.json`: clone of `main`, the shown layout. Changes from `main`: the root's `toast` is `my-toast`; the sidebar's `spaces` block uses `my-spaces` (weight 2), its `agents` block is hidden, and a `todos` block (weight 1) sits under it; an 88px `sidebar-limits` block (`claude-usage` with `props.sidebar`) sits above the footer; the tab bar is a row of the shipped `tabs` mod plus a 124px `usage-button` block; the right panel stack has a third child `usage`; the `changes` child uses `my-changes`; the pane header uses `my-pane`.
- `mods/my-toast/`: clone of `toast`. Closes Herdr's agent toasts ("<agent> finished", "<agent> needs you", matched by title) at once. Other toasts (errors, logins) show as usual.
- `mods/my-spaces/`: clone of `spaces`. Lists work sessions grouped by project (from `projects.json` and `sessions.json`); dragging a project's header reorders the projects (kept in `shared.json` as `project.order`). Each session gets a box per tab showing its terminals and which one needs the user (red), is done (blue) or has its last hour of prompt cache left, with no more keep-alive pings (yellow). Moves sessions in Herdr's own order to match the list (`space.move`), sets the agent order (`setAgentOrder`) and puts the number of waiting agents on the Dock icon (`setBadge`), so the keys that switch sessions (`cmd-1…9`, `cmd-[`/`]`) and agents (`cmd-option-[`/`]`) go top to bottom through the sidebar. Writes `sessions-live.json` for `~/.claude/herdr-session.sh`; rule in `~/.claude/rules/herdr-app.md` ("Session title and project"). Plays the done and blocked sounds itself (Herdr's own sounds are off in `settings.json`), so a keep-alive ping stays silent and doesn't show as done.
- `mods/claude-usage/`: the Claude usage panel, and with `props.button` the tab bar button (✻, 5-hour percentage and time left, in Claude orange, red from 90%). With `props.sidebar` it draws the 5-hour and weekly limit rows in the sidebar (only the percentages on the rail); a click opens the panel. `usage.js` holds the cache readers, the thresholds and the colors (green and red from the theme's ansi colors; yellow is a fixed ⚠️ yellow, as the theme's draws brown in light mode); context fill counts toward `compactAt`, not the full window, gray until yellow from 90%. The button adds `"usage"` to the shared `workspace.panels` list, so the tab bar remembers the open panel per space. `cache.js` reads cache-keeper's files: a yellow clock on a Context row once keep-alive pings stop, a yellow warning triangle once its cache is cold (nothing while pings keep it warm) and a "Cache, last 5 hours" section.
- `mods/my-pane/`: clone of `pane`, the pane header. A Claude pane gets a chip with its context fill as a percentage of the way to compaction (tokens on hover) and a bar that is full there (gray, yellow from 90%), and the same clock or triangle left of that chip. A bare shell whose Claude session a reboot or crash ended gets a "Resume Claude session" button (see Resume after reboot).
- `mods/my-changes/`: clone of `changes` that falls back to the dotfiles repo (`~/.dot`, work tree `$HOME`) for folders under home that are in no other repo. Tracked files only. It has no commit field: the user has Claude commit. Its diff uses the terminal font, size and weight; `settings()` doesn't report `font_weight`, so the mod falls back to the weight in `settings.json`.
- `mods/todos/`: the Todos list under Projects, grouped per project in the Projects list's order. Reads `todos.json` (not tracked), written by `~/.claude/herdr-todo.sh` (rule: `~/.claude/rules/herdr-todos.md`) and by its × button. A todo noted in a session selects that session on click while it is open. Design: `herdr-app/DESIGN-todos.md`; tests: `node --test mods/todos/model.test.mjs`, `bash ~/.claude/herdr-todo.test.sh`.
- `settings.json`: the terminal font matches Ghostty (BlexMono Nerd Font 13.5, weight 400, `terminal_line_height` 1.2). Ghostty draws Light with `font-thicken`; Herdr has no thicken, so it uses Regular. Herdr's Settings screen writes this file too.

**Resume after reboot (session-resume).** After a reboot Herdr reopens every terminal as a shell in its last folder, with the same address. `~/.claude/mods/session-resume/` is a Claude Code plugin (design in its `DESIGN.md`, tests in `tests/record.test.sh`) whose hooks write `~/.cache/claude-resume/<terminal>.json`: session id, Claude's folder, transcript, title, and `ended: "quit"` when the user quit at the prompt. my-pane reads it and types `cd <folder> && claude --resume <id>` on click. Independent of cache-keeper.

**Prompt cache (cache-keeper).** `~/.claude/mods/cache-keeper/` is a Claude Code mod (design in its `DESIGN.md`, tests with `claude plugin test`). It sends keep-alive pings for 3 hours after a session's last real work and asks before a typed prompt wakes a cold session. It writes `~/.cache/claude-cache/state/<terminal>.json` and a ledger per day, which claude-usage, my-pane and my-spaces read; `herdr-app/AGENTS.local.md` lists the details.

Not tracked: the generated `gpui-kit.d.ts` and `jsconfig.json` in each mod folder, and everything the app writes (`shared.json`, `view.json`, `layouts/.state/`, `data/`, ...).
## Reload / verify lines

```sh
herdr-app check ~/.config/herdr-app/mods/<name>      # loads and renders a mod once; run after every mod change
herdr-app status                               # shown layout, focus, overlays, and errors from files and mods
herdr-app shot <file.png>                      # screenshot of the Herdr window, for checking a mod's look
```

## Safety lines

- `herdr-app do …` acts on the user's live window. Open overlays only when needed: `overlay.close` doesn't close the welcome screen (the user closes it with Esc).
- The user and this Claude session run inside the default tmux server (when not in Herdr): never `tmux kill-server` or kill sessions/panes you didn't create. Test tmux behavior on a private socket: `tmux -L claude-test -f /dev/null …`.