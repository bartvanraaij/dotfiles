#!/bin/bash
# tmux status-right: Claude Code 5-hour usage, e.g. "✻ 42% (2h46m) | " (used, time until reset).
# Data comes from ~/.claude/statusline.sh. Prints nothing when unknown or the window has expired.

cache="$HOME/.cache/claude-usage"
[ -f "$cache" ] || exit 0
read -r pct reset <"$cache"
reset=${reset%.*}
left=$(( ${reset:-0} - $(date +%s) ))
[ -n "$pct" ] && [ "$left" -gt 0 ] || exit 0

pct=$(printf '%.0f' "$pct")
hours=$((left / 3600)) minutes=$((left % 3600 / 60))
if [ "$hours" -gt 0 ]; then remaining="${hours}h${minutes}m"; else remaining="${minutes}m"; fi

# Claude orange; red from 90%. Darker variants for the light theme so they stay readable on white.
# The pressed variants (70% of each) show while the usage menu is open. Separator in the theme's muted grey
# (same as @muted in theme-*.conf).
if grep -qs github-light-bart "$HOME/.config/ghostty/theme.ghostty"; then
  orange="#c15f3c" red="#cf222e" orange_pressed="#87422a" red_pressed="#911820" muted="#656d76"
else
  orange="#d97757" red="#f85149" orange_pressed="#98533d" red_pressed="#ae3933" muted="#7d8590"
fi
color=$orange pressed=$orange_pressed
[ "$pct" -ge 90 ] && color=$red pressed=$red_pressed

# The user range makes a click open claude-usage-menu.sh (MouseDown1Status in tmux.conf). tmux expands
# formats in this output for each client: the pressed color shows on the client with the menu open
# (@claude-usage-open, set by claude-usage-menu.sh), like a pressed toggle button.
echo "#[range=user|claude-usage fg=#{?#{==:#{@claude-usage-open},#{client_name}},$pressed,$color}]✻ ${pct}% (${remaining})#[norange] #[fg=$muted]|#[default] "
