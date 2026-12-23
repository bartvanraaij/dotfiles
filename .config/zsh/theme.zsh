# Terminal light/dark theme, independent of macOS appearance.
#   theme            show current mode
#   theme dark|light switch
#   theme toggle     flip
# Switches Ghostty (via ~/.config/ghostty/theme.ghostty, not in dotfiles), tmux (sources
# tmux/theme-<mode>.conf; tmux.conf reads theme.ghostty on load) and Claude Code (writes
# ~/.claude/themes/terminal.json, not in dotfiles; running sessions reload it).
# Everything else follows Ghostty's theme by itself:
#   nvim        'background' from the terminal's color (OSC 11), lua/config/theme.lua
#   delta, bat  detect the terminal background per run
#   fzf, lazygit, starship, eza  use the terminal's ANSI palette
theme() {
  local file="$HOME/.config/ghostty/theme.ghostty"
  local current="dark"
  [[ -f "$file" ]] && grep -q "github-light-bart" "$file" && current="light"

  local mode="$1"
  case "$mode" in
    "") echo "$current"; return ;;
    toggle) [[ "$current" == "dark" ]] && mode="light" || mode="dark" ;;
    dark | light) ;;
    *) echo "usage: theme [dark|light|toggle]" >&2; return 1 ;;
  esac

  # Thicken strength follows Zed's formula for each theme's text color: dark text #24292f
  # gets 64, light text #e6edf3 gets the maximum 255 (Ghostty's default).
  if [[ "$mode" == "light" ]]; then
    printf '%s\n' "theme = github-light-bart" "font-thicken-strength = 64" >"$file"
  else
    printf '%s\n' "theme = GitHub Dark Default" "font-thicken-strength = 255" >"$file"
  fi
  # Claude Code's "auto" theme can't take color overrides, so its custom theme is rewritten per mode.
  # Light diffs use the GitHub Light (Primer) colors; dark is the built-in theme.
  local overrides=""
  if [[ "$mode" == "light" ]]; then
    overrides='
    "diffAdded": "#dafbe1",
    "diffRemoved": "#ffebe9",
    "diffAddedDimmed": "#eefdf1",
    "diffRemovedDimmed": "#fff5f4",
    "diffAddedWord": "#aceebb",
    "diffRemovedWord": "#ffcecb"
  '
  fi
  mkdir -p "$HOME/.claude/themes"
  printf '{\n  "name": "Terminal (GitHub)",\n  "base": "%s",\n  "overrides": {%s}\n}\n' \
    "$mode" "$overrides" >"$HOME/.claude/themes/terminal.json"
  # tmux can't see Ghostty config reloads, so switch its colors directly (all sessions)
  tmux source-file "$HOME/.config/tmux/theme-$mode.conf" 2>/dev/null
  echo "Terminal theme: $mode. Reload Ghostty with Cmd+Shift+, to apply."
}
