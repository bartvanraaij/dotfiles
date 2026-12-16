# Herdr app: commands, session title and project

Read by the rule `~/.claude/rules/herdr-app.md` before any pane, tab, session, title or project action. Read `~/.config/herdr-app/AGENTS.md` (rewritten on every app start) or run `herdr-app commands` only for something this file does not cover, or when a listed call fails; then fix the entry here.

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

**Why:** looking up `herdr-app commands` and AGENTS.md before every pane or session request made simple asks slow (2026-11-19).
