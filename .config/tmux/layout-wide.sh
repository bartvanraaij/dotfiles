#!/usr/bin/env bash
# Layout "wide" (prefix W in tmux.conf): two large columns and a narrower third one, split in two.
#   +------+------+----+
#   |      |      | 3  |
#   |  1   |  2   +----+
#   |      |      | 4  |
#   +------+------+----+
#   layout-wide.sh <pane> <client>   apply it to the window of <pane>, show messages on <client>
# Missing panes are added as shells in the folder of <pane>. Existing panes keep their order and keep running.

# Width of columns 1 and 2 and height of pane 3, in percent of the window; the rest goes to column 3 and pane 4.
col1=38 col2=37 row3=48

pane=${1:?usage: layout-wide.sh <pane> <client>} client=$2
# Without a valid pane tmux falls back to the active one, and the splits below would land there.
tmux list-panes -t "$pane" >/dev/null || exit 1
read -r count floating w h <<<"$(tmux display-message -p -t "$pane" \
  '#{window_panes} #{m:*1*,#{P:#{pane_floating_flag}}} #{window_width} #{window_height}')"

if ((floating)); then
  tmux display-message -c "$client" "Layout wide: close or tile the floating pane first"
  exit 0
elif ((count > 4)); then
  tmux display-message -c "$client" "Layout wide has 4 panes, this window has $count"
  exit 0
fi

dir=$(tmux display-message -p -t "$pane" '#{pane_current_path}')
while ((count < 4)); do
  # Split the last pane, so new panes come after the existing ones. The tiled layout leaves room for the next split.
  last=$(tmux list-panes -t "$pane" -F '#{pane_id}' | tail -1)
  tmux split-window -d -t "$last" -c "$dir" || exit 0
  tmux select-layout -t "$pane" tiled
  ((count++))
done

# The format of #{window_layout}. The sizes are computed here because tmux adds the same number of columns to every
# pane when it fits a layout to a larger window. One cell between panes is the border.
w1=$((w * col1 / 100)) w2=$((w * col2 / 100)) h3=$((h * row3 / 100))
x2=$((w1 + 1)) x3=$((w1 + w2 + 2)) y4=$((h3 + 1))
w3=$((w - x3)) h4=$((h - y4))
tmux select-layout -t "$pane" "{\"V\":2,\"L\":{\"t\":\"h\",\"w\":$w,\"h\":$h,\"x\":0,\"y\":0,\"c\":[
  {\"t\":\"p\",\"w\":$w1,\"h\":$h,\"x\":0,\"y\":0,\"i\":1},
  {\"t\":\"p\",\"w\":$w2,\"h\":$h,\"x\":$x2,\"y\":0,\"i\":2},
  {\"t\":\"v\",\"w\":$w3,\"h\":$h,\"x\":$x3,\"y\":0,\"c\":[
    {\"t\":\"p\",\"w\":$w3,\"h\":$h3,\"x\":$x3,\"y\":0,\"i\":3},
    {\"t\":\"p\",\"w\":$w3,\"h\":$h4,\"x\":$x3,\"y\":$y4,\"i\":4}]}]}}"
