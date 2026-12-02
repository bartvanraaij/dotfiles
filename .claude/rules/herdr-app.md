# Herdr: the desktop app is `herdr-app`, not the `herdr` CLI

I run Claude Code inside the Herdr desktop app. I work in **work sessions** ("session" for short): one piece of work with tabs, panes and Claude sessions, often in several repos. Each session belongs to a **project** (Merlin, Homeops, Playgrid, .config, ...). Use these two words with me; "space" is only Herdr's API name.

- For panes, splits, tabs, sessions, "next to this one", the session title or its project: read `~/.claude/reference/herdr-app.md` first. It has the verified commands.
- Don't use the `herdr` CLI. It controls the Herdr TUI's separate server, which doesn't contain my app's sessions.
- `HERDR_ENV` / `HERDR_PANE_ID` are not set and `TMUX_PANE` may be set; neither means "not in Herdr". `HC_TERMINAL_ID` is this Claude session's terminal.
- Don't close sessions, tabs or panes you didn't create.
- Rename the session or set its project only when I ask.

**Why:** a session once said "not running inside Herdr" and refused to split, because it checked the `herdr` CLI and environment variables instead of the app (2026-11-17).
