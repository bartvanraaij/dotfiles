#!/bin/bash
# Claude Code status line (settings.json "statusLine"): cwd basename | model | ctx remaining | cache mark.
# Also records plan usage for the tmux status bar (~/.config/tmux/claude-usage.sh).

input=$(cat)
sep=$'\x1f' # not tab: read collapses empty tab-separated fields
IFS="$sep" read -r cwd model remaining five_pct five_reset week_pct week_reset \
  session observed warm expires recache < <(
  jq -r --arg sep "$sep" '[
    .workspace.current_dir,
    .model.display_name,
    (.context_window.remaining_percentage // ""),
    (.rate_limits.five_hour.used_percentage // ""),
    (.rate_limits.five_hour.resets_at // ""),
    (.rate_limits.seven_day.used_percentage // ""),
    (.rate_limits.seven_day.resets_at // ""),
    (.session_id // ""),
    (.prompt_cache.caching_observed // ""),
    (.prompt_cache.warm // ""),
    (.prompt_cache.expires_at // ""),
    (.prompt_cache.recache_tokens_if_cold // "")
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

# Cache mark: a clock when no keep-alive ping reaches the cache before it expires, a snowflake once it is cold.
# cache-keeper pings 5 minutes before expiry, until the time in its keep-warm file ("Keep-warm file" in
# ~/.claude/mods/cache-keeper/DESIGN.md). Colors per theme, the same check as the `theme` shell function.
cache_part=""
if [ "$observed" = true ]; then
  if grep -qs github-light-bart "$HOME/.config/ghostty/theme.ghostty"; then
    yellow=$'\e[38;2;199;143;0m' cyan=$'\e[38;2;0;166;237m'
  else
    yellow=$'\e[38;2;210;153;34m' cyan=$'\e[38;2;86;212;221m'
  fi
  plain=$'\e[39m'
  now=$(date +%s)
  if [ "$warm" = true ] && [ -n "$expires" ] && [ "$expires" -gt "$now" ]; then
    # No file: a session that started before cache-keeper wrote one, so nothing is known about its pings.
    keep="$HOME/.cache/cache-keeper/$session" until=""
    if [ -n "$session" ] && [ -f "$keep" ] && { read -r until <"$keep"; [ -z "$until" ] || [ $((expires - 300)) -ge "$until" ]; }; then
      cache_part=" | ${yellow}󰅐 cold in $(((expires - now + 59) / 60))m${plain}"
    fi
  else
    cache_part=" | ${cyan}󰜗 cold"
    [ -n "$recache" ] && cache_part+=", $(awk -v n="$recache" 'BEGIN {
      if (n >= 1e6) printf "%.1fM", n / 1e6; else if (n >= 1000) printf "%dK", n / 1000 + 0.5; else printf "%d", n }') to re-cache"
    cache_part+=$plain
  fi
fi

ctx_part=""
[ -n "$remaining" ] && ctx_part=" | ctx: ${remaining}% remaining"
echo "${cwd##*/} | ${model}${ctx_part}${cache_part}"
