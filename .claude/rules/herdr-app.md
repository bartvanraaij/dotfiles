# Herdr: the desktop app is `herdr-app`, not the `herdr` CLI

I run Claude Code inside the Herdr desktop app. I work in **work sessions** ("session" for short): one piece of work with one or more tabs, panes and Claude sessions, often in several repos. Each session belongs to a **project** (Merlin, Homeops, Playgrid, .config, ...); the sidebar lists sessions under their project. Use these two words with me. "Space" is Herdr's API name for a session (`space.new`, `spaces()`); don't use it in conversation.

For panes, splits, tabs, sessions or "next to this one", use `herdr-app` and the cheat sheet below directly. Read `~/.config/herdr-app/AGENTS.md` (rewritten on every app start) or run `herdr-app commands` only for something the cheat sheet doesn't cover, or when a listed call fails; then fix the entry here.

- Don't use the `herdr` CLI. It controls the Herdr TUI's separate server (`~/.config/herdr/herdr.sock`), which doesn't contain my app's sessions.
- `HERDR_ENV` / `HERDR_PANE_ID` are not set, and `TMUX_PANE` may be set from how the session started. Neither means "not in Herdr". `HC_TERMINAL_ID` (e.g. `t1d`) is this Claude session's terminal.
- Don't close sessions, tabs or panes you didn't create.

## Cheat sheet (run 2026-11-19, except where marked)

`herdr-app do <command> '<json args>'` works for every command; `--name value` flags work too. It prints what it made (`space`, `tab`, `pane`, `terminal`) or `{"ok": true}`, else an error.

```sh
# This Claude session's space, tab and pane
herdr-app ls | jq -r --arg t "$HC_TERMINAL_ID" '.spaces[] | . as $s | .tabs[] | . as $tab | .terminals[] | select(.terminal==$t) | "\($s.id) \($tab.id) \(.pane)"'

# New work session with Claude and its first message; focus false keeps me where I am
herdr-app do space.new '{"folder":"/abs/dir","argv":["claude"],"task":"<first message>","focus":false}'

# New tab in a space (default: the shown one), same argv/task/folder/focus (run 2026-11-20)
herdr-app do tab.new '{"space":"<sp id>","folder":"/abs/dir","argv":["claude"],"task":"<first message>"}'

# Split next to a pane: a shell, a program, or a mod pane. No folder argument:
# start elsewhere with ["zsh","-lc","cd <dir> && exec claude \"<first message>\""]
herdr-app do pane.split '{"direction":"right","pane":"<pane id>","argv":["zsh"]}'     # direction: right | down
herdr-app do pane.split '{"direction":"right","pane":"<pane id>","mod":"files"}'

herdr-app do pane.close '{"pane":"<pane id>"}'
herdr-app do space.select '{"id":"<sp id>"}'        # also tab.select {id}, pane.focus {pane | terminal}; pane.zoom {pane} not run yet
herdr-app status                                    # shown layout, focused space/tab/pane, errors
herdr-app shot <file.png>                           # screenshot of the window
```

Other commands, args with `?` optional: `space.close ?id`, `space.rename ?id ?name`, `space.move id index`, `tab.close ?id`, `tab.rename ?id ?name`, `tab.move ?id ?index ?by`, `tab.settle ?id`, `pane.swap ?direction ?pane ?target`, `pane.go direction`, `terminal.open ?argv ?folder ?place ?name` (splits next to the focused pane), `terminal.kill terminal`, `terminal.peek terminal`, `agent.focus terminal`, `layout.switch ?name`, `mod.open name`, `app.settings ?section`.

Typing into another terminal is herdr-core's `hc send <t> "<text>"` (paste plus Enter; it waits while someone has unfinished text typed there). Run from inside a Herdr terminal, where `HC_TERMINAL_ID` is set, it wraps the text in `<hc from="t2s">…</hc>`: Claude reads that as a message from another session, and a shell fails on it with `parse error`. To type a plain command into a shell, run `env -u HC_TERMINAL_ID hc send <t> "<command>"`. The Herdr app's own `hc()` from a mod has no `HC_TERMINAL_ID` and types plain text (checked 2026-12-02).

There is no markdown viewer mod; Herdr ships none (`mods/` has files, changes, agents, ...).

## Session title and project

`~/.claude/herdr-session.sh` reads and changes both (not `space.rename`). It finds this Claude session's work session through `HC_TERMINAL_ID`, so it works from any pane. Outside Herdr it fails; say so.

```sh
~/.claude/herdr-session.sh status                        # title, project, folders
~/.claude/herdr-session.sh title "<title>"               # rename the work session
~/.claude/herdr-session.sh project "<project>"           # set this session's project
~/.claude/herdr-session.sh add-folder "<project>" <dir>  # this folder belongs to that project from now on
```

A session's title starts as the title of its first Claude session. Its project comes from its folders (`~/.config/herdr-app/projects.json`), settled once when it gets its title.

**Title.** Rename only when I ask ("update the session title", "herdr session title", "rename the session"). Make the title from the work in this conversation unless I give one: two to five words, what happens to which thing, at the level of the whole session, named as I call it ("Improving Herdr usage panel", "Adding vehicle images", "Fixing nvim LSP startup"). Not one part of it (the panel, not a section of the panel), and not a bare noun label.

**Project.** Set it only when I ask. A session whose folders are in no project stays under "Other"; don't ask about it or set one on your own.
- "Move this session to <project>": `project "<project>"`, plus `add-folder "<project>" <dir>` for each of its folders that matches no pattern in `projects.json` yet. A folder already in another project stays there.
- "This folder belongs to <project>": `add-folder` only.

**Why:** a session once said "not running inside Herdr" and refused to split, because it checked the `herdr` CLI and environment variables instead of the app (2026-11-17). Looking up `herdr-app commands` and AGENTS.md before every pane or session request made simple asks slow (2026-11-19). I work in Claude, not in Herdr's menus, and find work in the sidebar by project and session title.
