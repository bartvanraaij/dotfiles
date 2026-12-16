# Sourced by show-popup.sh and show-diff.sh: open_popup <display-popup args>.
#
# A tmux popup belongs to a client (a terminal window), not to a tmux window, and covers whatever
# that client shows. So the popup opens at once only on a client that shows the calling pane's
# window. Otherwise it is stored on that window as @pending-popup, and the session-window-changed
# hook in ~/.config/tmux/tmux.conf opens it the moment a client switches to the window.

# Quotes one argument for a tmux command line: double quotes, with \ " $ escaped.
tmux_quote() {
    printf '"%s"' "$(printf %s "$1" | sed 's/[\\"$]/\\&/g')"
}

open_popup() {
    pane=${TMUX_PANE:-$(tmux display -p '#{pane_id}')}
    win=$(tmux display -p -t "$pane" '#{window_id}')
    client=$(tmux list-clients -F '#{client_activity} #{window_id} #{client_name}' |
        awk -v w="$win" '$2 == w' | sort -rn | awk 'NR == 1 { print $3 }')
    if [ -n "$client" ]; then
        # display-popup blocks until the popup closes; run it detached so the caller returns.
        tmux display-popup -c "$client" -t "$pane" "$@" >/dev/null 2>&1 &
        return 0
    fi
    cmd="display-popup -t $pane"
    for a in "$@"; do cmd="$cmd $(tmux_quote "$a")"; done
    tmux set -w -t "$pane" @pending-popup "$cmd"
    echo "$(basename "$0"): the popup opens when you switch to window $(tmux display -p -t "$pane" '#{session_name}:#{window_index} (#{window_name})')"
}
