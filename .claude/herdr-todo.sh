#!/bin/bash
# Todos in the Herdr app's sidebar (the todos mod), grouped per project.
#   herdr-todo.sh add "<text>"                       a todo for this session's project, linked to this session
#   herdr-todo.sh add --project "<project>" "<text>" a todo for that project; linked only when it is this session's project
#   herdr-todo.sh list                               the todos per project, with their numbers
#   herdr-todo.sh remove <n>                         remove todo <n> ("16" or "#16")
# Data: ~/.config/herdr-app/todos.json, {"next": <n>, "todos": [...]}, also written by the todos mod (dismiss).
# A todo's number is never reused, so "todo 16" always means the same todo. Rule: ~/.claude/rules/herdr-todos.md
# This session and its project are found as in herdr-session.sh.
set -euo pipefail
dir=$HOME/.config/herdr-app
file=$dir/todos.json

# Writes JSON from stdin to $1 via rename, so the Herdr mod never reads half a file. Empty input (a failed jq) writes nothing.
write() { local tmp; tmp=$(mktemp "$1.XXXXXX") && cat >"$tmp" && [ -s "$tmp" ] && mv "$tmp" "$1" || { rm -f "$tmp"; return 1; }; }

# The file's JSON; a missing file is empty, a file of any other shape stops the script before it is overwritten.
todos() {
  [ -f "$file" ] || { echo '{"next":1,"todos":[]}'; return; }
  jq -e 'if type == "object" and (.next | type) == "number" and (.todos | type) == "array" and all(.todos[]; type == "object")
    then . else error end' "$file" 2>/dev/null || { echo "$file is not a todo list ({next, todos}); fix or remove it" >&2; exit 1; }
}

# This Claude session's Herdr space id, or nothing outside Herdr.
session() {
  [ -n "${HC_TERMINAL_ID:-}" ] || return 0
  herdr-app ls 2>/dev/null | jq -r --arg t "$HC_TERMINAL_ID" 'first(.spaces[] | select(any(.tabs[].terminals[]; .terminal == $t)) | .id) // empty' || true
}

case "${1:-}" in
  add)
    shift
    named= project=
    if [ "${1:-}" = --project ]; then
      [ $# -ge 2 ] || { echo 'usage: herdr-todo.sh add --project "<project>" "<text>"' >&2; exit 2; }
      named=1
      project=$(jq -r --arg p "$2" 'first(keys[] | select(ascii_downcase == ($p | ascii_downcase))) // empty' "$dir/projects.json" 2>/dev/null || true)
      [ -n "$project" ] || { echo "no project \"$2\"; projects: $(jq -r 'keys | join(", ")' "$dir/projects.json")" >&2; exit 1; }
      shift 2
    fi
    [ $# -eq 1 ] || { sed -n '2,6p' "$0" >&2; exit 2; }
    text=$(printf '%s' "$1" | tr '\n\t\r' '   ' | sed -E 's/^ +//; s/ +$//')
    [ -n "$text" ] || { echo "the todo has no text" >&2; exit 1; }
    todos >/dev/null
    id=$(session)
    own=null
    [ -n "$id" ] && own=$(jq -c --arg id "$id" '.[$id].project // null' "$dir/sessions-live.json" 2>/dev/null || echo null)
    if [ -z "$named" ]; then
      [ -n "$id" ] || { echo "not in a Herdr session; name the project with --project" >&2; exit 1; }
      projectJson=$own link=$id
    else
      projectJson=$(jq -cn --arg p "$project" '$p')
      link=; [ -n "$id" ] && [ "$projectJson" = "$own" ] && link=$id
    fi
    # Read right before the write: herdr-app ls above is slow, and a todo dismissed meanwhile stays dismissed.
    list=$(todos)
    n=$(jq '[.next, (.todos[].n | numbers) + 1] | max' <<<"$list")
    jq --argjson n "$n" --arg text "$text" --argjson project "$projectJson" --arg session "$link" --arg created "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
      '{next: ($n + 1), todos: (.todos + [{n: $n, text: $text, project: $project, session: (if $session == "" then null else $session end), created: $created}])}' <<<"$list" | write "$file"
    echo "Added todo $n to $(jq -r '. // "Other"' <<<"$projectJson")${link:+ (linked to this session)}" ;;
  list)
    # Projects in the order their first todo was added, "Other" last.
    todos | jq -r '.todos | if length == 0 then "No todos." else
      . as $all
      | (reduce .[].project as $p ([]; if any(.[]; . == $p) then . else . + [$p] end)) as $seen
      | ($seen | map(select(. != null)) + (if any(.[]; . == null) then [null] else [] end))[] as $p
      | ($p // "Other"), ($all[] | select(.project == $p) | "  \(.n)  \(.text)")
    end' ;;
  remove)
    n=${2:-}; n=${n#\#}
    [ $# -eq 2 ] && [[ $n =~ ^[0-9]+$ ]] || { echo 'usage: herdr-todo.sh remove <n>' >&2; exit 2; }
    list=$(todos)
    jq -e --argjson n "$n" 'any(.todos[]; .n == $n)' <<<"$list" >/dev/null || { echo "no todo $n" >&2; exit 1; }
    jq --argjson n "$n" '.todos |= map(select(.n != $n))' <<<"$list" | write "$file"
    echo "Removed todo $n" ;;
  *) sed -n '2,6p' "$0" >&2; exit 2 ;;
esac
