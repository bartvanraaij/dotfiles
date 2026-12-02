#!/usr/bin/env bash
# Tests for hooks/record.sh: run with `bash tests/record.test.sh`.
set -u
HOOK="$(cd "$(dirname "$0")/.." && pwd)/hooks/record.sh"
pass=0 fail=0

setup() {
  T=$(mktemp -d)
  export HOME="$T/home" HC_TERMINAL_ID=t9 CLAUDE_RESUME_SKIP_FOREGROUND=1
  mkdir -p "$HOME" "$T/bin"
  # Fake hc: `get` prints FAKE_GET, `ls` prints FAKE_LS, exits FAKE_EXIT.
  cat > "$T/bin/hc" <<'EOF'
#!/usr/bin/env bash
[ "${FAKE_EXIT:-0}" = 0 ] || exit "$FAKE_EXIT"
get_default='{"title":"merlin-api PR #2 feedback","foreground":{"pid":999999}}'
ls_default='{"terminals":[]}'
case "$1" in
  get) printf '%s' "${FAKE_GET:-$get_default}" ;;
  ls) printf '%s' "${FAKE_LS:-$ls_default}" ;;
esac
EOF
  chmod +x "$T/bin/hc"
  export PATH="$T/bin:$PATH"
  unset FAKE_GET FAKE_LS FAKE_EXIT
  REC="$HOME/.cache/claude-resume/t9.json"
}
teardown() { rm -rf "$T"; }
run() { printf '%s' "$1" | bash "$HOOK"; }
check() { # name, jq expression that must be true
  if [ -f "$REC" ] && [ "$(jq -r "$2" "$REC")" = true ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $1"; [ -f "$REC" ] && cat "$REC"; fi
}
start='{"hook_event_name":"SessionStart","session_id":"s1","cwd":"/a b","transcript_path":"/x/s1.jsonl","source":"startup"}'
stop='{"hook_event_name":"Stop","session_id":"s1","cwd":"/a b","transcript_path":"/x/s1.jsonl"}'
end() { printf '{"hook_event_name":"SessionEnd","session_id":"%s","cwd":"/a b","transcript_path":"/x/s1.jsonl","reason":"%s"}' "$1" "$2"; }

setup; unset HC_TERMINAL_ID; run "$start"; code=$?
if [ ! -e "$HOME/.cache/claude-resume" ] && [ $code = 0 ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: no terminal writes nothing"; fi; teardown

setup; run "$start"; check "start writes record" '.session=="s1" and .cwd=="/a b" and .transcript=="/x/s1.jsonl" and .ended==null'; teardown

setup; run '{"hook_event_name":"SessionStart","session_id":"s1","cwd":"/a","transcript_path":"/x/s1.jsonl","source":"resume","session_title":"Named"}'
check "start keeps custom title" '.customTitle=="Named"'; teardown

setup; run "$stop"; now=$(date +%s)
check "stop writes title, time and session" ".title==\"merlin-api PR #2 feedback\" and (.lastActiveAt - $now | fabs) <= 5 and .session==\"s1\" and .cwd==\"/a b\""; teardown

for r in prompt_input_exit logout; do
  setup; run "$start"; run "$(end s1 $r)"; check "end $r marks quit" '.ended=="quit"'; teardown
done
for r in other clear; do
  setup; run "$start"; run "$(end s1 $r)"; check "end $r keeps record open" '.ended==null'; teardown
done

setup; run "$start"; run "$(end s0 prompt_input_exit)"; check "end of another session changes nothing" '.ended==null and .session=="s1"'; teardown

setup; run "$start"; run "$(end s1 prompt_input_exit)"; run "$start"; check "start after quit reopens" '.ended==null'; teardown

setup; export FAKE_EXIT=1; run "$stop"; code=$?; check "hc failing still writes" '.session=="s1"'
[ $code = 0 ] && pass=$((pass+1)) || { fail=$((fail+1)); echo "FAIL: exit code $code"; }; teardown

setup; d="$HOME/.cache/claude-resume"; mkdir -p "$d"; echo '{}' > "$d/t8.json"; echo '{}' > "$d/t7.json"
touch -t 202601010000 "$d/t8.json" "$d/t7.json"; export FAKE_LS='{"terminals":[{"address":"t7"}]}'
run "$start"
if [ ! -e "$d/t8.json" ] && [ -e "$d/t7.json" ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: prune"; fi; teardown

setup; unset CLAUDE_RESUME_SKIP_FOREGROUND; export FAKE_GET='{"title":"x","foreground":{"pid":999999}}'; run "$start"
if [ ! -e "$REC" ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: nested claude wrote the record"; fi; teardown

setup; run "$start"; run '{"hook_event_name":"Stop","session_id":"s1","cwd":"/a b/sub","transcript_path":"/x/s1.jsonl"}'
check "stop keeps the folder the session started in" '.cwd=="/a b"'; teardown

setup; mkdir -p "$(dirname "$REC")"; printf '{}\n{}\n' > "$REC"; run "$start"; check "a record with two values recovers" '.session=="s1"'; teardown

# Foreground check with a real process named claude: the hook writes only when its nearest claude ancestor
# is the terminal's foreground process, so a nested `claude -p` under the foreground Claude writes nothing.
setup; unset CLAUDE_RESUME_SKIP_FOREGROUND; ln -s "$(command -v bash)" "$T/bin/claude"
printf '%s' "$start" > "$T/in.json"
"$T/bin/claude" -c 'FAKE_GET="{\"title\":\"x\",\"foreground\":{\"pid\":$$}}" bash "$0" < "$1"; :' "$HOOK" "$T/in.json"
check "foreground claude writes" '.session=="s1"'; teardown

setup; unset CLAUDE_RESUME_SKIP_FOREGROUND; ln -s "$(command -v bash)" "$T/bin/claude"
printf '%s' "$start" > "$T/in.json"; outer=$$
"$T/bin/claude" -c "FAKE_GET='{\"title\":\"x\",\"foreground\":{\"pid\":$outer}}' bash \"\$0\" < \"\$1\"; :" "$HOOK" "$T/in.json"
if [ ! -e "$REC" ]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: nested claude under the foreground wrote the record"; fi; teardown

echo "$pass passed, $fail failed"
[ $fail = 0 ]
