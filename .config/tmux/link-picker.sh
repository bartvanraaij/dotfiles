#!/usr/bin/env bash
# Link picker (prefix o in tmux.conf): every link in a pane's text and history, newest first, in fzf in a
# popup. j/k move, Enter opens the chosen link in the browser, Escape or q closes the popup.
#   link-picker.sh <pane> <client>   list the links in <pane>, show the picker on <client>
#   link-picker.sh --list <pane>     only print the list
#   link-picker.sh --pick <file>     the picker itself, inside the popup; removes <file>
# The binding runs this with run-shell, not display-popup, so a pane without links gets a message
# instead of an empty popup.

# OSC 8 hyperlink targets (Claude Code draws markdown links this way, the URL hidden behind the label) and
# plain URLs in the text, in pane order. capture-pane -e keeps the OSC 8 sequences in place, so both
# kinds come from one capture and keep their order; -J joins wrapped lines, so a long URL stays whole.
list() {
  tmux capture-pane -p -e -J -S - -t "$1" | perl -ne '
    my @links = /\e\]8;[^;\a\e]*;([^\a\e]+)(?:\a|\e\\)/g;
    s/\e\][^\a\e]*(?:\a|\e\\)//g;           # OSC sequences
    s/\e\[[0-9;:?<=>]*[ -\/]*[@-~]//g;     # SGR and other CSI sequences
    s/\e.//g;
    for (m{\bhttps?://[A-Za-z0-9\-._~:/?#\[\]\@!\$&\x27()*+,;=%]+}g) {
      (my $url = $_) =~ s/[).,\x27">]+$//;
      push @links, $url if $url =~ m{://[A-Za-z0-9]};
    }
    print "$_\n" for grep { /^[A-Za-z][A-Za-z0-9+.-]*:/ } @links;
  ' | tail -r | awk '!seen[$0]++'
}

case $1 in
  --list)
    list "$2"
    ;;
  --pick)
    # Primer colors as in theme-*.conf, like diffpane: fzf's own 256-color scheme draws the current line
    # black and the pointer red. Background -1 keeps the popup's own.
    if grep -qs github-light-bart "$HOME/.config/ghostty/theme.ghostty"; then
      colors="light,bg:-1,fg:#1f2328,fg+:#1f2328,bg+:#eaeef2,gutter:-1,hl:#0969da,hl+:#0969da"
      colors+=",prompt:#0969da,pointer:#0969da,marker:#0969da,spinner:#0969da,info:#656d76,border:#d0d7de"
    else
      colors="dark,bg:-1,fg:#e6edf3,fg+:#e6edf3,bg+:#21262d,gutter:-1,hl:#58a6ff,hl+:#58a6ff"
      colors+=",prompt:#58a6ff,pointer:#58a6ff,marker:#58a6ff,spinner:#58a6ff,info:#7d8590,border:#30363d"
    fi
    url=$(fzf --no-input --no-sort --no-multi --color "$colors" \
      --bind 'j:down,k:up,q:abort' <"$2")
    rm -f "$2"
    if [[ -n $url ]]; then open "$url"; fi
    ;;
  *)
    pane=$1 client=$2
    links=$(mktemp "${TMPDIR:-/tmp}/link-picker.XXXXXX")
    list "$pane" >"$links"
    if [[ ! -s $links ]]; then
      rm -f "$links"
      tmux display-message -c "$client" "No links in this pane"
      exit 0
    fi
    # Sized to the pane: as wide as the longest link plus fzf's pointer column and the border, at least
    # 100 columns, at most 80% of the pane; 60% of its height.
    read -r pane_width pane_height < <(tmux display-message -p -t "$pane" '#{pane_width} #{pane_height}')
    longest=$(awk '{ if (length > n) n = length } END { print n }' "$links")
    width=$(( longest + 6 ))
    (( width < 100 )) && width=100
    (( width > pane_width * 80 / 100 )) && width=$(( pane_width * 80 / 100 ))
    height=$(( pane_height * 60 / 100 ))
    (( height < 10 )) && height=$(( pane_height < 10 ? pane_height : 10 ))
    # Centered on the pane. popup_pane_top is the y that puts the popup's top on the pane's top
    # (tmux counts y from the popup's bottom), so both offsets are half the space left in the pane.
    tmux display-popup -c "$client" -t "$pane" -E -w "$width" -h "$height" \
      -x "#{e|+:#{popup_pane_left},#{e|/:#{e|-:#{pane_width},#{popup_width}},2}}" \
      -y "#{e|+:#{popup_pane_top},#{e|/:#{e|-:#{pane_height},#{popup_height}},2}}" \
      -T "#[fg=#{@popup-title}] Links " \
      "$(printf '%q --pick %q' "$0" "$links")"
    # run-shell reports any non-zero status in the pane, so closing the picker must not count as an error.
    exit 0
    ;;
esac
