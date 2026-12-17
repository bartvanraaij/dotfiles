#!/usr/bin/env bash
# Names a tmux window after the Claude session in it: Haiku shortens the session title that Claude Code
# puts in the pane title to 1-3 words in kebab-case, project first (merlin-phase4-ua).
#   claude-window-name.sh <pane id>   pane-title-changed hook in tmux.conf, for a Claude pane in a window
#                                      that still has automatic-rename on (a window you named keeps its name)
#   claude-window-name.sh clear       SessionStart hook on /clear (~/.claude/settings.json): a window that
#                                      still has its automatic name gets a new one from the next title
#   claude-window-name.sh suggest "<title>" <dir>   prints the name Haiku gives, to try the prompt
# Window options: @claude-naming while Haiku runs, @claude-auto-name the name it gave,
# @claude-name-src the title it last handled (a title is tried once, so a failure doesn't repeat).

# The window name for a session title and the folder Claude runs in, or nothing.
# Without settings, hooks, tools or MCP servers, and outside tmux: this call is no Claude session of its own.
suggest() {
  local title=$1 dir=$2 repo branch name
  # Worktrees live in ~/Dev/<repo>/<slug>: the repo is the folder under ~/Dev.
  case $dir in "$HOME"/Dev/*) repo=${dir#"$HOME"/Dev/}; repo=${repo%%/*} ;; *) repo=$(basename "$dir") ;; esac
  branch=$(git -C "$dir" branch --show-current 2>/dev/null)
  name=$(cd "${TMPDIR:-/tmp}" && env -u TMUX -u TMUX_PANE timeout 30 claude -p --model haiku \
    --setting-sources "" --strict-mcp-config --tools "" --disable-slash-commands --no-session-persistence \
    --system-prompt 'You name tmux windows after the work in a Claude Code session. Reply with the name only.' \
    "Session title: \"$title\"
Folder: ${dir/#$HOME/\~} (repo: $repo${branch:+, branch: $branch})

Give a window name of at most 3 lowercase English words joined by dashes.
- The first word is the project: the product in a ticket key (MERLIN-593 is merlin), else the repo without suffixes (merlin-api and merlin-web are merlin, agx_azure_iac is iac). In a dotfiles folder (.config, home), it is the tool the work is about: claude, tmux, nvim, zsh, ghostty, git.
- The other words name the work. Keep short identifiers such as phase4, gen1 or pr45; shorten long phrases to their initials (user scoped access is ua). Leave out ticket numbers.
Examples: merlin-phase4-ua, merlin-pr45-comments, claude-model-effort, tmux-window-boxes, iac-gen1-tunnel." 2>/dev/null)
  # Haiku sometimes gives a fourth word: the first three still name the work.
  name=$(tr '[:upper:]' '[:lower:]' <<<"$name" | tr -d '[:space:]`"' | cut -d- -f1-3)
  [[ $name =~ ^[a-z0-9]+(-[a-z0-9]+){0,2}$ ]] && echo "$name"
}

if [ "$1" = suggest ]; then suggest "$2" "$3"; exit; fi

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

name=$(suggest "$title" "$(tmux display -p -t "$pane" '#{pane_current_path}')")
[ -n "$name" ] || exit 0

# Named by hand in the meantime: that name stays.
[ "$(tmux display -p -t "$w" '#{automatic-rename}')" = 1 ] || exit 0
tmux rename-window -t "$w" "$name" \; set -w -t "$w" @claude-auto-name "$name"
