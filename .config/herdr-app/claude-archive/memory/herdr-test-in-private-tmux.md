---
name: herdr-test-in-private-tmux
description: Check herdr (tmux replacement TUI) colors/layout myself in a private tmux server instead of asking the user to look
metadata:
  node_type: memory
  type: feedback
  originSessionId: b3478dde-b5e3-4bff-8cb1-549ba7964d67
  modified: 2026-11-04T12:19:02.729Z
---

When tweaking herdr config (`~/.config/herdr/config.toml`), check the rendered result yourself and iterate until it works; don't hand guesses to the user.

**Why:** The user had to report "nothing changed" twice for a guessed theme token; they asked Claude to check herdr's output like it can with tmux.

**How to apply:**
- Claude runs inside herdr, so unset `HERDR_PANE_ID HERDR_BIN_PATH HERDR_ENV HERDR_TAB_ID HERDR_SOCKET_PATH HERDR_WORKSPACE_ID` or herdr exits at once (nesting).
- Run `herdr --session claude-test` in `tmux -L claude-test -f /dev/null`, set `window-style bg=#ffffff` (or a dark bg) so herdr's light/dark detection has something to read, then `capture-pane -p -e` and read the 24-bit SGR codes.
- `herdr server reload-config` applies theme changes live, with no client restart.
- Clean up afterwards: `herdr --session claude-test server stop`, kill the private tmux server, remove `~/.config/herdr/sessions/claude-test`.
- Theme token facts (v0.9.5): the sidebar border is `surface_dim`, the sidebar labels are `overlay0`.

Related: [[tmux-safety]]
- Keys can be tested too: `tmux send-keys -t t C-a` then the key, and read focus from `herdr --session claude-test workspace list` / `pane list` (JSON). `HERDR_CONFIG_PATH` points the test session at a scratch copy of the config.
