# tmux: my terminal workspace

I work in Ghostty with tmux. Every Claude session runs in a tmux pane of the default server; `$TMUX_PANE` is this session's pane id (e.g. `%23`). Session `main` holds the windows; each further Ghostty window gets a session grouped with it (`main-1`, ...), so they share the same windows.

What my words mean:
- "pane", "split", "open this next to this one": a tmux pane split from this session's pane (`-t "$TMUX_PANE"`): by the time the command runs I may be in another pane, and tmux without a target splits the active one.
- "window" or "tab": a tmux window.
- "popup", "show in a popup", "show diff": a tmux popup through the scripts in `tmux-popups.md`.
- "the agent in X", "the other session": another Claude session. Find it with ListAgents and message it with SendMessage (`cross-session-messages.md`).

```sh
# Pane right of this one (-v: below), in a folder; -d keeps focus here, -l sets its size
tmux split-window -h -d -t "$TMUX_PANE" -c /abs/dir -l 50%
# The same with a program; it runs through zsh so it has my PATH, and the pane stays open after it exits.
# -i gives the program its own process group, so tmux sees it (pane_current_command): a Claude pane gets its
# state square and window name. With -lc tmux sees zsh.
tmux split-window -h -d -t "$TMUX_PANE" -c /abs/dir "zsh -lic '<command>; exec zsh'"
# Claude with a first message
tmux split-window -h -d -t "$TMUX_PANE" -c /abs/dir "zsh -lic 'claude \"<first message>\"; exec zsh'"
# New window in this session, named after its folder
tmux new-window -d -t "$(tmux display -p -t "$TMUX_PANE" '#{session_name}'):" -c /abs/dir -n <name>
# Where this session runs; the screen of another pane (read-only)
tmux display -p -t "$TMUX_PANE" '#{session_name}:#{window_index}.#{pane_index} #{window_name}'
tmux capture-pane -p -t <pane id> -S -50
```

- `split-window -P -F '#{pane_id}'` prints the new pane's id; keep it to close the pane later (`tmux kill-pane -t <id>`).
- Close only panes and windows you created (`tmux-safety.md`).
- Never type into a pane that runs Claude with `send-keys`: that goes through SendMessage.

For anything else (moving, resizing or zooming panes, layouts, windows, my key bindings), read `~/.claude/reference/tmux.md` first. A command you test that isn't there yet goes in, with the date.

**Why:** I moved back from a separate terminal app to Ghostty with tmux and want every session to know that panes, popups and sessions mean tmux (2026-12-16).
