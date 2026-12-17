#!/usr/bin/env bash
# Names a tmux window after the Claude session in it: Haiku shortens the session title that Claude Code
# puts in the pane title to 1-3 words in kebab-case (gen1-cloudflare-tunnel).
#   claude-window-name.sh <pane id>   pane-title-changed hook in tmux.conf, for a Claude pane in a window
#                                      that still has automatic-rename on (a window you named keeps its name)
#   claude-window-name.sh clear       SessionStart hook on /clear (~/.claude/settings.json): a window that
#                                      still has its automatic name gets a new one from the next title
# Window options: @claude-naming while Haiku runs, @claude-auto-name the name it gave,
# @claude-name-src the title it last handled (a title is tried once, so a failure doesn't repeat).

if [ "$1" = clear ]; then
  [ -n "$TMUX_PANE" ] || exit 0
  cat >/dev/null
  w=$(tmux display -p -t "$TMUX_PANE" '#{window_id}') || exit 0
  [ -n "$(tmux show -wqv -t "$w" @claude-auto-name)" ] || exit 0
  [ "$(tmux display -p -t "$w" '#{window_name}')" = "$(tmux show -wqv -t "$w" @claude-auto-name)" ] || exit 0
  tmux set -wu -t "$w" @claude-auto-name \; set -w -t "$w" automatic-rename on
  exit 0
fi

pane=$1
w=$(tmux display -p -t "$pane" '#{window_id}') || exit 1
[ -z "$(tmux show -wqv -t "$w" @claude-naming)" ] || exit 0
tmux set -w -t "$w" @claude-naming 1
trap 'tmux set -wu -t "$w" @claude-naming' EXIT

# The title after Claude's status glyph. A path, a host or the program name isn't a session title.
title=$(tmux display -p -t "$pane" '#{pane_title}')
title=$(sed -E 's/^[^A-Za-z0-9]+//; s/[[:space:]]+$//' <<<"$title")
lower=$(tr '[:upper:]' '[:lower:]' <<<"$title")
[ -n "$title" ] || exit 0
case $lower in "claude" | "claude code" | *@*) exit 0 ;; esac
[ "$title" != "$(tmux show -wqv -t "$w" @claude-name-src)" ] || exit 0
tmux set -w -t "$w" @claude-name-src "$title"

# Without settings, hooks, tools or MCP servers, and outside tmux: this call is no Claude session of its own.
name=$(cd "${TMPDIR:-/tmp}" && env -u TMUX -u TMUX_PANE timeout 30 claude -p --model haiku \
  --setting-sources "" --strict-mcp-config --tools "" --disable-slash-commands --no-session-persistence \
  --system-prompt 'You name tmux windows after the work in a Claude Code session. Reply with the name only.' \
  "Session title: \"$title\"
Give a window name of 1 to 3 lowercase English words joined by dashes. Keep short identifiers such as gen1 or phase5; leave out ticket keys such as MERLIN-593. Examples: gen1-cloudflare-tunnel, customer-scope, usa-phase5-admin, tmux-boxes." 2>/dev/null)
name=$(tr '[:upper:]' '[:lower:]' <<<"$name" | tr -d '[:space:]`"')
[[ $name =~ ^[a-z0-9]+(-[a-z0-9]+){0,2}$ ]] || exit 0

# Named by hand in the meantime: that name stays.
[ "$(tmux display -p -t "$w" '#{automatic-rename}')" = 1 ] || exit 0
tmux rename-window -t "$w" "$name" \; set -w -t "$w" @claude-auto-name "$name"
