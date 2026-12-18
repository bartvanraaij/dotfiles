#!/usr/bin/env bash
# Menu with Claude Code's 5-hour and weekly limits, styled after /usage. Opens on a click on the usage in
# the status line (MouseDown1Status in tmux.conf) or on prefix u; a click anywhere outside it, prefix u
# (or u), q or Escape closes it.
# A tmux menu instead of a popup: tmux draws it complete in one go, where a popup shows empty until
# its command has drawn. $1 is the client to show it on.
# Data comes from ~/.claude/statusline.sh: "<used_pct> <resets_at>" per window.
# Pure bash 5 (EPOCHSECONDS, printf %()T, printf -v) apart from the one tmux call.

client=$1

# Bar green, yellow from 70%, red from 90% (Primer colors, with a clean amber for yellow in light mode). A
# line marks how far the window is: orange on the track, and on the bar the text or background color,
# whichever stands out more against the fill.
# Background, text and border as the popups in theme-*.conf.
f=$HOME/.config/ghostty/theme.ghostty theme=""
[[ -f $f ]] && theme=$(<"$f")
if [[ $theme == *github-light-bart* ]]; then
  bg=ffffff text=1f2328 border=8c959f muted=656d76 orange=c15f3c green=1a7f37 yellow=f59e0b red=cf222e
else
  bg=0d1117 text=e6edf3 border=30363d muted=7d8590 orange=d97757 green=3fb950 yellow=d29922 red=f85149
fi
width=40
partial=(▏ ▎ ▍ ▌ ▋ ▊ ▉)

# $1 variable to set, $2 color at $4 percent over $3: the pale track color behind the bar.
mix() {
  local a=$2 b=$3 p=$4 i x y out=""
  for i in 0 2 4; do
    x=$((0x${a:i:2})) y=$((0x${b:i:2}))
    printf -v out '%s%02x' "$out" $(((x * p + y * (100 - p)) / 100))
  done
  printf -v "$1" '%s' "$out"
}
# $1 variable to set, $2 fill color: a dark line on a light fill, a light line on a dark fill.
contrast() {
  local h=$2 bright light dark
  bright=$(((0x${h:0:2} * 299 + 0x${h:2:2} * 587 + 0x${h:4:2} * 114) / 1000))
  light=$bg dark=$text
  [[ $theme == *github-light-bart* ]] || light=$text dark=$bg
  ((bright > 120)) && printf -v "$1" '%s' "$dark" || printf -v "$1" '%s' "$light"
}
for c in green yellow red; do mix "track_$c" "${!c}" "$bg" 22; contrast "line_$c" "${!c}"; done

# Menu rows: name, key, command. A name starting with "-" can't be chosen and is drawn dim; #[nodim]
# undoes the dim, so it shows in full color. tmux counts a row's width in bytes, style codes included,
# and adds a ">" to rows longer than the terminal is wide: the bar rows on most terminals. The closing
# fg in the background color hides it.
# The menu's own text color is its background color, so rows set their own: it hides the "(u)" that tmux
# draws after the close row's name.
items=()
row() { items+=("-#[nodim fg=#$text]$1#[fg=#$bg]" "" ""); }
# The blank first row, chosen by u: an open menu takes every key, so prefix u reaches it as a plain u
# (the menu ignores the prefix) and closes it.
close_row() { items+=(" " u ""); }

# One limit: title, bar with "N%", and a muted line. $1 title, $2 cache file, $3 window length in
# seconds, $4 "session" or "week".
block() {
  local title=$1 cache=$2 span=$3 kind=$4 pct="" reset="" whole frac hundredths eighths rounded
  local left elapsed marker c fill track_var track line_var on_fill i line when progress
  [[ -f $cache ]] && read -r pct reset <"$cache"
  reset=${reset%.*}
  left=$((${reset:-0} - EPOCHSECONDS))
  # An expired window has no usage yet: the next message starts a new one.
  if [[ -z $pct || $left -le 0 ]]; then
    pct=0 elapsed=-1
  else
    elapsed=$((span - left))
  fi

  # Percentage in hundredths, from "4", "4.5" or "4.37".
  whole=${pct%%.*} frac=${pct#"$whole"} frac=${frac#.}00
  hundredths=$((10#${whole:-0} * 100 + 10#${frac:0:2}))
  rounded=$(((hundredths + 50) / 100))
  eighths=$(((hundredths * width * 8 + 5000) / 10000))
  ((eighths > width * 8)) && eighths=$((width * 8))

  c=green
  ((rounded >= 70)) && c=yellow
  ((rounded >= 90)) && c=red
  fill=${!c} track_var=track_$c track=${!track_var} line_var=line_$c on_fill=${!line_var}
  marker=-1
  ((elapsed >= 0)) && marker=$((elapsed * width / span)) && ((marker >= width)) && marker=$((width - 1))

  line=""
  for ((i = 0; i < width; i++)); do
    if ((i == marker)); then
      ((i * 8 + 8 <= eighths)) && line+="#[bg=#$fill fg=#$on_fill]│" || line+="#[bg=#$track fg=#$orange]│"
    elif ((i * 8 + 8 <= eighths)); then line+="#[bg=#$fill] "
    elif ((i * 8 < eighths)); then line+="#[bg=#$track fg=#$fill]${partial[eighths - i * 8 - 1]}"
    else line+="#[bg=#$track] "; fi
  done

  # The reset time on the left, how far the window is on the right, ending under the bar's end.
  if ((elapsed < 0)); then
    when="Starts with your next message" progress=""
  elif [[ $kind == session ]]; then
    progress="$((elapsed % 3600 / 60))m of 5h"
    ((elapsed >= 3600)) && progress="$((elapsed / 3600))h $progress"
    printf -v when 'Resets %(%H:%M)T' "$reset"
  else
    printf -v when 'Resets %(%b %-d at %H:%M)T' "$reset"
    progress="day $((elapsed / 86400 + 1)) of 7"
  fi
  printf -v when '%s%*s' "$when" $((width - ${#when})) "$progress"

  row "#[bold]$title"
  row "$line#[bg=default fg=#$text]  $rounded%"
  row "#[fg=#$muted]$when"
}

close_row
block "Current session" "$HOME/.cache/claude-usage" 18000 session
row ""
block "Current week" "$HOME/.cache/claude-usage-7d" 604800 week

# -O and -M: a click outside closes the menu, also when opened from run-shell instead of the mouse binding.
# -x client_width: tmux moves a menu that doesn't fit back to the terminal's right edge, under the usage.
# ("-x R" is the right edge of the active pane, not of the terminal.)
# -H in the menu's own colors: hovering the close row doesn't light it up.
# @claude-usage-open holds the client with the menu open: claude-usage.sh shows its usage darker. Closing the
# menu gives the active pane focus again, and the pane-focus-in hook in tmux.conf unsets it.
exec tmux set -g @claude-usage-open "$client" \; \
  display-menu -O -M -c "$client" -x "#{client_width}" -y S -b rounded \
  -s "bg=#$bg,fg=#$bg" -H "bg=#$bg,fg=#$bg" -S "bg=#$bg,fg=#$border" -T "#[fg=#$text] Claude usage " -- "${items[@]}"
