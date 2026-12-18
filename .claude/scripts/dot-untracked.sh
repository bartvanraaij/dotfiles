#!/usr/bin/env bash
# PostToolUse hook for Write|Edit: reminds Claude to `dot add` a file it wrote that the
# dotfiles bare repo doesn't track yet. The repo hides untracked files (status.showUntrackedFiles
# = no), so a new file in a tracked folder would otherwise stay out of the repo unnoticed.
# Only files under ~/.claude or ~/.config count, and only in a folder that already holds tracked
# files, so plugin checkouts, caches and other untracked folders stay quiet.

f=$(jq -r '.tool_input.file_path // empty')
[[ -n $f && -f $f ]] || exit 0

case $f in
  "$HOME"/.claude/*|"$HOME"/.config/*) ;;
  *) exit 0 ;;
esac

dot() { git --git-dir="$HOME/.dot" --work-tree="$HOME" -C "$HOME" "$@"; }
rel=${f#"$HOME"/}

dot ls-files --error-unmatch -- "$rel" >/dev/null 2>&1 && exit 0
dot check-ignore -q -- "$rel" && exit 0
[[ -n $(dot ls-files -- "$(dirname "$rel")" | head -1) ]] || exit 0

jq -n --arg rel "$rel" '{hookSpecificOutput: {hookEventName: "PostToolUse",
  additionalContext: ("~/" + $rel + " is not tracked in the dotfiles repo. Add it with `dot -C ~ add " + $rel + "` and commit it with the rest of this work (dotfiles-commits.md).")}}'
