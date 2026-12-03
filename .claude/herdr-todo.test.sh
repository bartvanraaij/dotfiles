#!/usr/bin/env bash
# Tests for herdr-todo.sh: run with `bash ~/.claude/herdr-todo.test.sh`.
set -u
SCRIPT="$(cd "$(dirname "$0")" && pwd)/herdr-todo.sh"
pass=0 fail=0
LS='{"spaces":[{"id":"sp1","tabs":[{"terminals":[{"terminal":"t9"}]}]}]}'

setup() {
  T=$(mktemp -d)
  export HOME="$T/home" HC_TERMINAL_ID=t9
  D="$HOME/.config/herdr-app"
  mkdir -p "$D" "$T/bin"
  printf '%s' '{"Merlin":["~/Dev/merlin-api*"],".config":["~/.config"]}' > "$D/projects.json"
  printf '%s' '{"sp1":{"title":"Todos","project":".config","set":true,"folders":[]}}' > "$D/sessions-live.json"
  # Fake herdr-app: `ls` prints FAKE_LS.
  cat > "$T/bin/herdr-app" <<'EOF'
#!/usr/bin/env bash
ls_default='{"spaces":[{"id":"sp1","tabs":[{"terminals":[{"terminal":"t9"}]}]}]}'
[ "$1" = ls ] && printf '%s' "${FAKE_LS:-$ls_default}"
EOF
  chmod +x "$T/bin/herdr-app"
  export PATH="$T/bin:$PATH"
  unset FAKE_LS
  F="$D/todos.json"
}
teardown() { rm -rf "$T"; }
todo() { bash "$SCRIPT" "$@" >"$T/out" 2>"$T/err"; }
ok() { # name, condition result (0 = pass)
  if [ "$2" = 0 ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $1"; [ -f "$F" ] && cat "$F"; cat "$T/out" "$T/err" 2>/dev/null; fi
}
is() { [ -f "$F" ] && [ "$(jq -r "$1" "$F")" = true ]; } # jq expression on todos.json must be true

setup; todo add "Fix the tab order"
is '.next == 2 and (.todos | length == 1) and .todos[0].n == 1 and .todos[0].text == "Fix the tab order" and .todos[0].project == ".config" and .todos[0].session == "sp1" and (.todos[0].created | fromdateiso8601 > 0)' \
  && grep -q "^Added todo 1 to .config" "$T/out"
ok "add links this session" $?; teardown

setup; todo add --project Merlin "Rename route"
is '.todos[0].project == "Merlin" and .todos[0].session == null'; ok "add other project" $?; teardown

setup; todo add --project .config "X"
is '.todos[0].session == "sp1"'; ok "add own project by name" $?; teardown

setup; todo add --project merlin "X"
is '.todos[0].project == "Merlin"'; ok "project case fixed" $?; teardown

setup; echo '{"next":1,"todos":[]}' > "$F"; todo add --project Merln "X"; r=$?
[ $r = 1 ] && grep -q Merlin "$T/err" && grep -q '\.config' "$T/err" && [ "$(cat "$F")" = '{"next":1,"todos":[]}' ]; ok "unknown project refused" $?; teardown

setup; printf '%s' '{"sp1":{"project":null}}' > "$D/sessions-live.json"; todo add "X"
is '.todos[0].project == null and .todos[0].session == "sp1"'; ok "session in no project" $?; teardown

setup; unset HC_TERMINAL_ID; todo add "X"; r=$?
[ $r = 1 ] && [ ! -f "$F" ]; ok "outside Herdr, no project" $?; teardown

setup; unset HC_TERMINAL_ID; todo add --project Merlin "X"
is '.todos[0].project == "Merlin" and .todos[0].session == null'; ok "outside Herdr, project" $?; teardown

setup; todo add $'Say "hi" to $HOME \\ 🚜\nnext line'
[ "$(jq -r '.todos[0].text' "$F")" = 'Say "hi" to $HOME \ 🚜 next line' ]; ok "text kept as given" $?; teardown

setup; todo add $'Windows\r\nline'
[ "$(jq -r '.todos[0].text' "$F")" = 'Windows  line' ]; ok "carriage return folded" $?; teardown

setup; todo add "  "; r=$?
[ $r = 1 ] && [ ! -f "$F" ]; ok "empty text refused" $?; teardown

setup; todo add "First"; first=$(jq -c '.todos[0]' "$F"); todo add "Second"
is '(.todos | length == 2) and .todos[1].n == 2' && [ "$(jq -c '.todos[0]' "$F")" = "$first" ]; ok "appends with the next number" $?; teardown

setup; todo add "First"; todo add "Second"; todo remove 2; todo add "Third"
is '.todos[1].n == 3 and .next == 4'; ok "numbers are not reused" $?; teardown

setup; printf '{oops' > "$F"; todo add "X"; r1=$?; todo remove 1; r2=$?
[ $r1 = 1 ] && [ $r2 = 1 ] && [ "$(cat "$F")" = "{oops" ]; ok "corrupt file refused" $?; teardown

setup; printf '[]' > "$F"; todo add "X"; r=$?
[ $r = 1 ] && [ "$(cat "$F")" = "[]" ]; ok "file of another shape refused" $?; teardown

setup; printf '{"next":2,"todos":[1]}' > "$F"; todo add "X"; r1=$?; todo remove 1; r2=$?
[ $r1 = 1 ] && [ $r2 = 1 ] && [ "$(cat "$F")" = '{"next":2,"todos":[1]}' ]; ok "entry that is no object refused" $?; teardown

setup; todo add "First"; todo add "Second"; todo remove 1
is '(.todos | length == 1) and .todos[0].text == "Second"' && grep -q "^Removed todo 1" "$T/out"; ok "remove" $?; teardown

setup; todo add "First"; todo add "Second"; todo remove '#2'
is '(.todos | length == 1) and .todos[0].n == 1'; ok "remove with #" $?; teardown

setup; todo add "First"; todo remove 99; r1=$?; grep -q "no todo 99" "$T/err"; g=$?; todo remove abc; r2=$?
[ $r1 = 1 ] && [ $g = 0 ] && [ $r2 = 2 ]; ok "remove unknown" $?; teardown

setup; printf '%s' '{"sp1":{"project":null}}' > "$D/sessions-live.json"
todo add "Loose"; todo add --project .config "Conf"; todo add --project Merlin "Merl"; todo list
grep -q '^Merlin$' "$T/out" && grep -q '^\.config$' "$T/out" && [ "$(grep -v '^  ' "$T/out" | tail -1)" = Other ] \
  && grep -q '^  3  Merl$' "$T/out" && [ "$(grep -c '^  [0-9]\+  ' "$T/out")" = 3 ]; ok "list grouped" $?; teardown

setup; todo list
[ "$(cat "$T/out")" = "No todos." ]; ok "list empty" $?; teardown

# A todo dismissed while herdr-app ls runs stays dismissed: this fake ls empties the list, as the × would.
setup; todo add "Dismissed"
printf '#!/usr/bin/env bash\n[ "$1" = ls ] && { echo %s > "%s"; printf "%%s" %s; }\n' \
  "'{\"next\":2,\"todos\":[]}'" "$F" "'$LS'" > "$T/bin/herdr-app"
todo add "New"
is '(.todos | length == 1) and .todos[0].text == "New" and .todos[0].n == 2'; ok "dismiss during add kept" $?; teardown

echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
