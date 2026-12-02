# session-resume Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Resume Claude session" button in a Herdr pane header that resumes the Claude session a reboot or crash took from that terminal.

**Architecture:** A Claude Code plugin (`~/.claude/mods/session-resume/`) with one bash hook script for `SessionStart`, `Stop` and `SessionEnd` writes `~/.cache/claude-resume/<terminal>.json`. The Herdr mod `my-pane` reads that file for shell panes, shows the button, and on click runs `hc send <terminal> "cd '<cwd>' && claude --resume <id>"`.

**Tech Stack:** bash 5 + jq (hook), Claude Code plugin hooks, Herdr mod JavaScript (gpui-kit, `herdr` API: `readTextFile`, `exec`, `hc`).

**Spec:** `~/.claude/mods/session-resume/DESIGN.md`

## Global Constraints

- No dependency on cache-keeper: no reads of `~/.cache/claude-cache/`, no imports from its folder.
- The hook does nothing when `HC_TERMINAL_ID` is unset, and always exits 0.
- `ended` becomes `"quit"` only for `SessionEnd` reasons `prompt_input_exit` and `logout`.
- Nothing is typed into a terminal without a click, and only into a pane whose `program.shell` is true.
- Record files are written by rename (write `<file>.tmp`, then `mv`).
- Commits per app (`~/.config/CLAUDE.md`): `claude: ...` for the plugin and settings, `herdr-app: ...` for `my-pane`, with the `Co-Authored-By` trailer. `dot add` new files explicitly.

## Review Focus

- A nested `claude -p` run from inside a Claude session inherits `HC_TERMINAL_ID`; it must not overwrite the terminal's record. Expected: only the terminal's foreground Claude writes (Task 1, foreground check + test).
- A folder with a space or a `'` in its name. Expected: the typed command still `cd`s into it (Task 3, quoting test).
- Half-typed text in the shell when the button is clicked. Expected: accepted risk; `hc send` pastes after it. No test.
- A record for a terminal address Herdr reuses for a new, unrelated terminal. Expected: watched after the first real reboot (spec, "Left to the builder"). No test now.
- The user clicks twice. Expected: the second click does nothing (Task 3, button hidden after the first click until the program changes).

---

### Task 1: Record hook

**Files:**
- Create: `~/.claude/mods/session-resume/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` (same shape as cache-keeper's)
- Create: `~/.claude/mods/session-resume/hooks/hooks.json`
- Create: `~/.claude/mods/session-resume/hooks/record.sh`
- Test: `~/.claude/mods/session-resume/tests/record.test.sh`

**Interfaces:**
- Produces: `~/.cache/claude-resume/<terminal>.json` with `{ session, cwd, transcript, title, customTitle, lastActiveAt, ended }` (`ended`: null or `"quit"`; `lastActiveAt`: unix seconds).
- `record.sh` reads the hook input JSON on stdin; the event comes from `hook_event_name`. Env: `HC_TERMINAL_ID`, `HOME`. Calls `hc get <t>` and `hc ls`.

- [ ] **Step 1: Write the failing tests.** The test runs `record.sh` with a temp `HOME`, `HC_TERMINAL_ID=t9`, and a fake `hc` first on `PATH` (prints a fixed JSON for `get`, a list for `ls`; `CLAUDE_RESUME_SKIP_FOREGROUND=1` skips the foreground check except in its own test). Cases, each asserting with `jq`:
  - `HC_TERMINAL_ID` unset → no file, exit 0.
  - `SessionStart` `{session_id:"s1", cwd:"/a b", transcript_path:"/x/s1.jsonl", source:"startup"}` → `session=="s1"`, `cwd=="/a b"`, `transcript=="/x/s1.jsonl"`, `ended==null`.
  - `SessionStart` with `session_title:"Named"` → `customTitle=="Named"`.
  - `Stop` with fake `hc get` title `"merlin-api PR #2 feedback"` → `title` equals it, `lastActiveAt` within 5 s of now. `Stop` without an earlier record also writes `session`, `cwd`, `transcript`.
  - `SessionEnd` reason `prompt_input_exit` → `ended=="quit"`; `logout` → `"quit"`; `other` and `clear` → `ended==null`.
  - `SessionEnd` whose `session_id` differs from the record's → record unchanged.
  - `SessionStart` after `ended=="quit"` → `ended==null`.
  - `hc` exits 1 → record still written, exit 0.
  - Prune: on `SessionStart`, `t8.json` older than 14 days and absent from `hc ls` is deleted; an old `t7.json` listed in `hc ls` stays.
  - Foreground check: the hook's Claude ancestor pid differs from `hc get`'s `foreground.pid` → no write.
- [ ] **Step 2: Run** `bash ~/.claude/mods/session-resume/tests/record.test.sh`. Expected: failures (no `record.sh`).
- [ ] **Step 3: Implement `record.sh`.** Merge into the existing record with `jq`; all fields come from the common input fields on every event. Foreground check: walk up to 4 parent pids from `$PPID` (`ps -o ppid= -p`) and write only if one equals `hc get`'s `foreground.pid`; when `hc get` fails, write anyway. `hooks.json`: `SessionStart`, `Stop`, `SessionEnd` each run `"${CLAUDE_PLUGIN_ROOT}/hooks/record.sh"` with a 5 s timeout.
- [ ] **Step 4: Run the tests.** Expected: all pass.
- [ ] **Step 5: Register the plugin.** Add the `session-resume` directory marketplace to `extraKnownMarketplaces` and `"session-resume@session-resume": true` to `enabledPlugins` in `~/.claude/settings.json`, as for cache-keeper. Check: open a Claude in a new Herdr split, send one prompt, and `cat ~/.cache/claude-resume/<its terminal>.json` shows its session, folder and title.
- [ ] **Step 6: Check the shutdown reason.** In a spare split, start `claude`, then `kill -HUP` its pid. Expected: its record keeps `ended==null`. Then `/exit` in another one: `ended=="quit"`. If SIGHUP gives `prompt_input_exit`, stop and report.
- [ ] **Step 7: Commit** `claude: add session-resume mod recording Claude sessions per Herdr terminal` (plugin folder incl. DESIGN.md and PLAN.md, settings.json).

### Task 2: Button look (with the user)

- [ ] **Step 1:** Mock up 2 or 3 versions of the button in the real header (icon, label, color, placement; light and dark), one small board, with a recommendation. Ask the user to pick. One design question per turn.
- [ ] **Step 2:** Write the chosen look into DESIGN.md ("Button") in one or two lines, with the icon file name.

### Task 3: Button in `my-pane`

**Files:**
- Create: `~/.config/herdr-app/mods/my-pane/resume.js`, the icon from Task 2 (`resume.svg`)
- Modify: `~/.config/herdr-app/mods/my-pane/main.js` (`refresh`, `render`, header comment)
- Test: `~/.config/herdr-app/mods/my-pane/resume.test.mjs` (`node --test`)
- Modify: `~/.config/herdr-app/AGENTS.local.md`, `~/.config/CLAUDE.md` (my-pane line in "The user's own parts")

**Interfaces:**
- Consumes: the record from Task 1.
- Produces in `resume.js` (no `herdr` imports in the pure functions, so node can test them):
  - `readResume(address): Promise<Record|null>` (uses `readTextFile`, `home()`)
  - `shouldOffer(pane, record, transcriptExists: boolean): boolean`: `pane.program?.shell && record?.session && record.cwd && !record.ended && transcriptExists`
  - `resumeCommand(record): string`: `cd '<cwd>' && claude --resume <session>`, a `'` in cwd as `'\''`
  - `resumeTip(record, context, nowSec): string`: lines title (`customTitle || title || "Claude session"`), folder (`~` for home), "last active <day> <HH:MM>", tokens when `context?.tokens`

- [ ] **Step 1: Write the failing tests:** `shouldOffer` false for a Claude pane, for `ended:"quit"`, for a missing transcript, true otherwise; `resumeCommand({cwd:"/a b/it's", session:"s1"}) === "cd '/a b/it'\\''s' && claude --resume s1"`; `resumeTip` with and without `context`.
- [ ] **Step 2: Run** `node --test ~/.config/herdr-app/mods/my-pane/resume.test.mjs`. Expected: fails (no `resume.js`).
- [ ] **Step 3: Implement `resume.js`**, then in `main.js`: `refresh` also reads the record for shell panes (transcript check with `exec("test", ["-f", path])` only when the record's session changes); `render` adds the button as Task 2 chose, with `.tooltip(resumeTip(...))`; click runs `hc(["send", p.terminal, resumeCommand(record)])` and sets `this.sentFor = record.session`, which hides the button until the pane's program is no longer a shell.
- [ ] **Step 4: Run** the node tests and `herdr-app check ~/.config/herdr-app/mods/my-pane`. Expected: pass, no errors in `herdr-app status`.
- [ ] **Step 5: Live check.** Open a spare shell split, write a record for its terminal pointing at a real old transcript and folder; the button shows. Hand over to the user to look and click; afterwards close that split.
- [ ] **Step 6: Docs and commit.** One line each in AGENTS.local.md and CLAUDE.md. Commit `herdr-app: add resume button for lost Claude sessions to my-pane` (my-pane files, AGENTS.local.md, the my-pane line in `~/.config/CLAUDE.md`).
