#!/usr/bin/env bash
# Claude Code hook (hooks in ~/.claude/settings.json): keeps this Claude session's state in the
# pane option @claude_state, which the window bar draws as a colored square (@claude-boxes in tmux.conf).
#   working  orange  Claude is busy
#   waiting  red     Claude waits on a permission prompt or a question
#   done     filled  Claude finished, and you haven't visited the pane since (pane-focus-in clears it)
#   (unset)  empty   no Claude session, or nothing new
# Prints nothing: UserPromptSubmit adds a hook's output to the prompt.
#
# Usage: claude-state.sh prompt|tool|working|waiting|stop|idle|end, with the hook's JSON on stdin.

[ -n "$TMUX_PANE" ] || exit 0
input=$(cat)

opt() { tmux display -p -t "$TMUX_PANE" "#{$1}" 2>/dev/null; }
set_state() { tmux set -p -t "$TMUX_PANE" @claude_state "$1" 2>/dev/null; }
unset_opt() { tmux set -pu -t "$TMUX_PANE" "$1" 2>/dev/null; }

# cache-keeper's keep-alive pings are turns too; they leave the square as it is.
PING_TEXT='Keep-alive ping from cache-keeper'

case "$1" in
  prompt)
    if [[ $input == *"$PING_TEXT"* ]]; then
      tmux set -p -t "$TMUX_PANE" @claude_ping 1 2>/dev/null
    else
      unset_opt @claude_ping
      set_state working
    fi
    ;;
  tool)
    # These tools show a question or a plan to approve until you answer.
    case $(jq -r '.tool_name // empty' <<<"$input" 2>/dev/null) in
      AskUserQuestion | ExitPlanMode) set_state waiting ;;
      *) [ -z "$(opt @claude_ping)" ] && set_state working ;;
    esac
    ;;
  working)
    [ -z "$(opt @claude_ping)" ] && set_state working
    ;;
  waiting)
    set_state waiting
    ;;
  stop)
    if [ -n "$(opt @claude_ping)" ]; then
      unset_opt @claude_ping
    # Finished in the pane you are looking at: nothing to mark.
    elif tmux list-clients -F '#{?#{m:*focused*,#{client_flags}},#{pane_id},}' 2>/dev/null | grep -qx "$TMUX_PANE"; then
      unset_opt @claude_state
    else
      set_state done
    fi
    ;;
  idle)
    # Esc stops a turn without a Stop hook; the idle notification a minute later ends "working".
    [ "$(opt @claude_state)" = working ] && set_state done
    ;;
  end)
    unset_opt @claude_state
    unset_opt @claude_ping
    ;;
esac
exit 0
