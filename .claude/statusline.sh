#!/bin/bash
# Claude Code status line (settings.json "statusLine"): cwd basename | model | ctx remaining.
# Also records plan usage for the tmux status bar (~/.config/tmux/claude-usage.sh).

input=$(cat)
sep=$'\x1f' # not tab: read collapses empty tab-separated fields
IFS="$sep" read -r cwd model remaining five_pct five_reset week_pct week_reset < <(
  jq -r --arg sep "$sep" '[
    .workspace.current_dir,
    .model.display_name,
    (.context_window.remaining_percentage // ""),
    (.rate_limits.five_hour.used_percentage // ""),
    (.rate_limits.five_hour.resets_at // ""),
    (.rate_limits.seven_day.used_percentage // ""),
    (.rate_limits.seven_day.resets_at // "")
  ] | map(tostring) | join($sep)' <<<"$input"
)

# Usage cache: "<used_percentage> <resets_at>". Every session writes it (the limit is per account).
# Within one window usage only rises, so a lower value is stale (an idle session redrawing) and is
# skipped; a later reset time is a new window and replaces it. Write via rename: readers never see half a file.
record_usage() {
  local cache=$1 pct=$2 reset=$3 old_pct="" old_reset="" tmp
  [ -n "$pct" ] && [ -n "$reset" ] || return 0
  [ -f "$cache" ] && read -r old_pct old_reset <"$cache"
  if awk -v p="$pct" -v r="$reset" -v op="$old_pct" -v or="$old_reset" \
    'BEGIN { exit !(or == "" || r + 0 > or + 0 || (r + 0 == or + 0 && p + 0 > op + 0)) }'; then
    mkdir -p "$(dirname "$cache")"
    tmp=$(mktemp "$cache.XXXXXX") && echo "$pct $reset" >"$tmp" && mv "$tmp" "$cache"
  fi
}
record_usage "$HOME/.cache/claude-usage" "$five_pct" "$five_reset"
record_usage "$HOME/.cache/claude-usage-7d" "$week_pct" "$week_reset"

ctx_part=""
[ -n "$remaining" ] && ctx_part=" | ctx: ${remaining}% remaining"
echo "${cwd##*/} | ${model}${ctx_part}"
