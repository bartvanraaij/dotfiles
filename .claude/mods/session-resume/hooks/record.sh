#!/usr/bin/env bash
# Records which Claude session runs in this Herdr terminal, for the resume button in my-pane.
# One file per terminal: ~/.cache/claude-resume/<HC_TERMINAL_ID>.json (design: ../DESIGN.md).
# Runs on SessionStart, Stop and SessionEnd with the hook input on stdin. Prints nothing and
# always exits 0: SessionStart output would land in Claude's context, and a failure must not
# disturb the session.

main() {
  local t=${HC_TERMINAL_ID:-}
  [ -n "$t" ] || return 0
  local input; input=$(cat)
  local dir="$HOME/.cache/claude-resume"
  local rec="$dir/$t.json"
  local get; get=$(hc get "$t" 2>/dev/null) || get=""

  # Only the terminal's foreground Claude writes: the nearest claude process above this hook must be the
  # terminal's foreground process, so a `claude -p` started inside a session (it inherits HC_TERMINAL_ID)
  # leaves the record alone.
  if [ -z "${CLAUDE_RESUME_SKIP_FOREGROUND:-}" ] && [ -n "$get" ]; then
    local fg; fg=$(jq -r '.foreground.pid // empty' <<<"$get")
    if [ -n "$fg" ]; then
      [ "$(nearest_claude)" = "$fg" ] || return 0
    fi
  fi

  mkdir -p "$dir"
  local event; event=$(jq -r '.hook_event_name // empty' <<<"$input")
  [ "$event" = SessionStart ] && prune "$dir"

  local old; old=$(jq -cs 'map(objects) | last // {}' "$rec" 2>/dev/null); [ -n "$old" ] || old='{}'
  local title; title=$(jq -r '.title // empty' <<<"$get" 2>/dev/null)
  local new
  new=$(jq -c -n --argjson old "$old" --argjson in "$input" --arg title "$title" --argjson now "$(date +%s)" '
    $in.hook_event_name as $e
    | if $e == "SessionEnd" then
        # A quit the user meant; a shutdown or crash ("other") leaves the record open.
        if $old.session == $in.session_id and ($in.reason == "prompt_input_exit" or $in.reason == "logout")
        then $old + {ended: "quit"} else empty end
      else
        # A new session in this terminal (/clear, /resume) starts without the old title.
        (if $old.session == $in.session_id then $old else {} end)
        + {session: $in.session_id, transcript: $in.transcript_path}
        # The folder the session started in: `claude --resume` finds a session from there, not from a
        # subfolder Claude moved into later.
        | if $e == "SessionStart" or (.cwd | not) then . + {cwd: $in.cwd} else . end
        | if $e == "SessionStart" then . + {ended: null, customTitle: ($in.session_title // null)} else . end
        | if $e == "Stop" then . + {lastActiveAt: $now} + (if $title != "" then {title: $title} else {} end) else . end
        | if has("ended") then . else . + {ended: null} end
      end') || return 0
  [ -n "$new" ] || return 0
  local tmp; tmp=$(mktemp "$dir/.$t.XXXXXX") || return 0
  printf '%s\n' "$new" > "$tmp" && mv "$tmp" "$rec" || rm -f "$tmp"
}

# The pid of the nearest process named claude above this hook, within 8 parents.
nearest_claude() {
  local pid=$PPID comm
  for _ in 1 2 3 4 5 6 7 8; do
    [ -n "$pid" ] && [ "$pid" != 0 ] || return
    comm=$(ps -o comm= -p "$pid" 2>/dev/null)
    [ "${comm##*/}" = claude ] && { echo "$pid"; return; }
    pid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')
  done
}

# Removes records older than 14 days of terminals that no longer exist.
prune() {
  local out live
  out=$(hc ls 2>/dev/null) || return 0
  live=$(jq -r '.terminals[].address' <<<"$out" 2>/dev/null) || return 0
  local f a
  while IFS= read -r f; do
    a=$(basename "$f" .json)
    grep -qxF "$a" <<<"$live" || rm -f "$f"
  done < <(find "$1" -name '*.json' -mtime +14 2>/dev/null)
}

main >/dev/null 2>&1
exit 0
