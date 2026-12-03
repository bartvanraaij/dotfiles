# Todos in Herdr Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Todo list in the Herdr app's sidebar, under the Projects list, grouped per project, that Claude adds to on request and the user dismisses with a × button.

**Architecture:** Todos live in one JSON array, `~/.config/herdr-app/todos.json`. Claude writes it through `~/.claude/herdr-todo.sh` (bash + jq, write via rename); a rule tells Claude when. A new mod `mods/todos/` reads the file, reloads on `watchFolder`, draws the list, selects a todo's session on click and removes a todo on ×.

**Tech Stack:** bash 5 + jq, `herdr-app ls`; Herdr mod JavaScript (gpui-kit, `herdr` module); `node --test` for the mod's pure logic.

**Spec:** `~/.config/herdr-app/DESIGN-todos.md`

## Global Constraints

- Shipped mods and layouts stay untouched; only the new mod `todos` and the clone `layouts/my-main.json` change.
- A mod can't import from another mod's folder; code from `my-spaces` is copied.
- Every writer of `todos.json` writes via rename (script) or `writeTextFile(path, text, expected)` (mod).
- `todos.json` is not tracked in dot. Untracked in each mod folder: `gpui-kit.d.ts`, `jsconfig.json`.
- Code comments follow `~/.claude/rules/code-comments.md`: plain declaratives, why not what.
- Read `~/.config/herdr-app/AGENTS.md` (mod API) before Task 2. Run `herdr-app check ~/.config/herdr-app/mods/todos` after every mod change.
- No commits per task. In `~/.config` Claude commits once the user accepts the work (Task 4), one commit per app, each followed by `dot push`.

## Review Focus

- A project named in another case or a name not in `projects.json` ("merlin", "Merln"): stored under the canonical name, or refused with the list of projects. Test in Task 1.
- A corrupt `todos.json`: `add` and `remove` refuse and leave the file as it is; the mod shows no todos and × writes nothing. Tests in Task 1 and Task 2.
- Todo text with quotes, `$`, backslashes, emoji or newlines: stored as given, newlines folded to spaces. Test in Task 1.
- A session with no project ("Other") and a session that was closed: the todo goes under Other; a closed session's todo is not clickable. Tests in Task 1 and Task 2.
- × pressed while Claude adds a todo: the new todo survives (re-read and retry once on an `expected` mismatch). Test in Task 2.

---

### Task 1: The `herdr-todo.sh` script

**Files:**
- Create: `~/.claude/herdr-todo.sh` (executable)
- Test: `~/.claude/herdr-todo.test.sh`

**Interfaces:**
- Produces: `todos.json` entries `{"id": "<6 hex>", "text": string, "project": string|null, "session": string|null, "created": "<ISO 8601 UTC>"}`, read by Task 2.
- Produces: `herdr-todo.sh add [--project "<project>"] "<text>"`, `herdr-todo.sh list`, `herdr-todo.sh remove <id>`, used by the rule in Task 3.
- Follows `~/.claude/herdr-session.sh` for finding this session (`HC_TERMINAL_ID` → `herdr-app ls`) and its project (`sessions-live.json` `.[$id].project`), and copies its `write()` (via rename).

- [ ] **Step 1: Write the failing tests**

Same shape as `~/.claude/mods/session-resume/tests/record.test.sh`: each test makes a temp `HOME` with `~/.config/herdr-app/{projects.json,sessions-live.json}`, sets `HC_TERMINAL_ID=t9`, and puts a fake `herdr-app` first on PATH whose `ls` prints `{"spaces":[{"id":"sp1","tabs":[{"terminals":[{"terminal":"t9"}]}]}]}` (or `FAKE_LS`). `projects.json` holds `Merlin` and `.config`; `sessions-live.json` gives `sp1` project `.config`. Tests, as `name: command → check`:

```
add links this session:     add "Fix the tab order"        → one todo, text "Fix the tab order", project ".config", session "sp1", id matches ^[0-9a-f]{6}$, created parses as a date
add other project:          add --project Merlin "Rename route" → project "Merlin", session null
add own project by name:    add --project .config "X"      → session "sp1"
project case fixed:         add --project merlin "X"       → project "Merlin"
unknown project refused:    add --project Merln "X"        → exit 1, stderr names "Merlin" and ".config", file unchanged
session in no project:      sessions-live.json sp1 project null; add "X" → project null, session "sp1"
outside Herdr, no project:  unset HC_TERMINAL_ID; add "X" → exit 1, no file written
outside Herdr, project:     unset HC_TERMINAL_ID; add --project Merlin "X" → session null
text kept as given:         add $'Say "hi" to $HOME \\ 🚜\nnext line' → text == "Say \"hi\" to $HOME \\ 🚜 next line"
empty text refused:         add "  " → exit 1, no file written
appends:                    two adds → 2 todos, first one unchanged
corrupt file refused:       todos.json = "{oops" ; add "X" → exit 1, file still "{oops"; remove abc123 → exit 1, file still "{oops"
remove:                     add twice; remove <first id> → 1 todo left, the second
remove unknown:             remove ffffff → exit 1, stderr "no todo ffffff"
list grouped:               adds in .config, Merlin, null → output has "Merlin", ".config", "Other" headers, Other last, each todo line starts with two spaces and its id
list empty:                 no file → prints "No todos."
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `bash ~/.claude/herdr-todo.test.sh`
Expected: every test FAILs (script missing).

- [ ] **Step 3: Write `~/.claude/herdr-todo.sh`**

Header comment like `herdr-session.sh` (usage lines, data file, rule `~/.claude/rules/herdr-todos.md`). `set -euo pipefail`. A missing `todos.json` is `[]`; one that `jq -e 'type == "array"'` rejects stops `add` and `remove` with exit 1. Project names resolve case-insensitively against the keys of `projects.json`. The session link is kept only when the named project equals this session's project. Text: newlines and tabs folded to one space, trimmed. Id: 6 hex chars from `/dev/urandom`, drawn again on a clash. `created`: `date -u +%Y-%m-%dT%H:%M:%SZ`. `add` prints `Added todo <id> to <project or Other>` plus ` (linked to this session)` when linked. Text goes into jq only through `--arg`.

- [ ] **Step 4: Run the tests to see them pass**

Run: `bash ~/.claude/herdr-todo.test.sh`
Expected: all pass, `0 failed`.

---

### Task 2: The `todos` mod

**Files:**
- Create: `~/.config/herdr-app/mods/todos/mod.json` → `{ "place": "none", "title": "Todos" }`
- Create: `~/.config/herdr-app/mods/todos/model.js` (pure logic, no `herdr` imports)
- Create: `~/.config/herdr-app/mods/todos/main.js` (the view)
- Test: `~/.config/herdr-app/mods/todos/model.test.mjs`

**Interfaces:**
- Consumes: the `todos.json` entries from Task 1.
- Produces, in `model.js`:
  - `parseTodos(text: string | null): Todo[] | null`: entries with a string `id` and `text`; `[]` for null or empty text; `null` when the text isn't a JSON array.
  - `groupTodos(todos: Todo[], order: string[]): Array<[string | null, Todo[]]>`: projects in `order` first, other projects in first-seen order, `null` (Other) last; todos in a group by `created`, oldest first.
  - `withoutTodo(text: string | null, id: string): string | null`: the file text with that todo removed, as `JSON.stringify(list, null, 2) + "\n"`; `null` when `parseTodos(text)` is `null`.
  - `isLinked(todo: Todo, spaceIds: string[]): boolean`: `todo.session` is set and in `spaceIds`.

- [ ] **Step 1: Write the failing tests** (`node:test`, `assert/strict`, as in `mods/my-pane/resume.test.mjs`)

```js
const a = { id: "aaaaaa", text: "A", project: ".config", session: "sp1", created: "2026-12-03T10:00:00Z" };
const b = { id: "bbbbbb", text: "B", project: "Merlin", session: null, created: "2026-12-03T09:00:00Z" };
const c = { id: "cccccc", text: "C", project: null, session: "gone", created: "2026-12-03T08:00:00Z" };
const d = { id: "dddddd", text: "D", project: ".config", session: null, created: "2026-12-03T07:00:00Z" };

test("parseTodos", () => {
  assert.deepEqual(parseTodos(JSON.stringify([a, { id: 1 }, b])), [a, b]);
  assert.deepEqual(parseTodos(null), []);
  assert.deepEqual(parseTodos(""), []);
  assert.equal(parseTodos("{oops"), null);
  assert.equal(parseTodos('{"id":"x"}'), null);
});
test("groupTodos: stored order, then first seen, Other last, oldest first", () => {
  assert.deepEqual(groupTodos([c, a, b, d], ["Merlin"]), [["Merlin", [b]], [".config", [d, a]], [null, [c]]]);
});
test("withoutTodo removes one and keeps a todo added meanwhile", () => {
  const fresh = JSON.stringify([a, b, d]);
  assert.deepEqual(JSON.parse(withoutTodo(fresh, "bbbbbb")), [a, d]);
  assert.ok(withoutTodo(fresh, "bbbbbb").endsWith("]\n"));
  assert.equal(withoutTodo("{oops", "aaaaaa"), null);
});
test("isLinked only for a session that still exists", () => {
  assert.equal(isLinked(a, ["sp1"]), true);
  assert.equal(isLinked(c, ["sp1"]), false);
  assert.equal(isLinked(b, ["sp1"]), false);
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `node --test ~/.config/herdr-app/mods/todos/model.test.mjs`
Expected: FAIL, cannot find `./model.js`.

- [ ] **Step 3: Write `model.js`**

- [ ] **Step 4: Run the tests to see them pass**

Run: `node --test ~/.config/herdr-app/mods/todos/model.test.mjs`
Expected: 4 passing.

- [ ] **Step 5: Write `main.js`**, class `Todos extends View`

- Reads `${home()}/.config/herdr-app/todos.json` with `readTextFile` on init. Unless `checking()`, loops `watchFolder(appHome())` in `cx.spawn` and re-reads when a returned path ends in `todos.json` (or contains `todos.json.`, the script's temp file, or is the root, which means refresh everything); cancels the watch when the copy closes.
- Section title "Todos", then per group from `groupTodos(todos, order)` a project header copied from `my-spaces` `projectHeader` without the drag and active parts: 8px dot in the project's color (`projectColor` and `MARK` copied from `my-spaces`, reading and filling `shared("project.colors")`), name in bold SF Pro 12, `t.muted`; Other with a `t.dim` dot. Order from `shared("project.order")`.
- A row per todo, indented to the project name (`pl(26)` as in `my-spaces`), text wrapping, not truncated. When `isLinked(todo, spaces().map((s) => s.id))`: hover background `t.hover`, pointer cursor, click runs `run("space.select", { id: todo.session })`. Otherwise no hover and no click.
- A small × at the row's right, dim, brighter on hover; its click stops propagation, hides the todo at once, then re-reads the file, writes `withoutTodo(text, id)` with `writeTextFile(path, next, text)`, and on a rejected write re-reads and tries once more. `withoutTodo` returning `null` writes nothing.
- `parseTodos` returning `null`: no rows, one dim line "todos.json can't be read".
- No todos: one dim line "No todos".
- The list scrolls when it is taller than the block.

- [ ] **Step 6: Check it loads**

Run: `herdr-app check ~/.config/herdr-app/mods/todos`
Expected: renders without errors.

---

### Task 3: Layout, rule and docs

**Files:**
- Modify: `~/.config/herdr-app/layouts/my-main.json` (`sidebar-lists` children)
- Create: `~/.claude/rules/herdr-todos.md`
- Modify: `~/.config/CLAUDE.md` (Herdr section, list of the user's own parts)
- Modify: `~/.config/herdr-app/AGENTS.local.md`

**Interfaces:**
- Consumes: the mod `todos` (Task 2) and the script commands (Task 1).

- [ ] **Step 1: Add the block** after the hidden `agents` block in `sidebar-lists`: `{ "id": "todos", "type": "block", "content": { "mod": "todos" }, "size": { "weight": 1 }, "min": 90 }`, and set the `spaces` block's weight to 2.

- [ ] **Step 2: Check the window**

Run: `herdr-app status` → no errors from files or mods. `herdr-app shot /private/tmp/claude-501/s/243718034239/scratchpad/todos.png` → the Todos section shows under Projects.

- [ ] **Step 3: Write the rule** `~/.claude/rules/herdr-todos.md`, in the style of the other rules (title, bullets, a **Why:** line dated 2026-12-03):
- When the user asks to note, remember or add something as a todo: `~/.claude/herdr-todo.sh add "<text>"`; for a project other than this session's: `add --project "<project>" "<text>"`.
- The text is one short imperative line in the user's terms, not a summary of the conversation.
- Confirm in one line with the project. "What are my todos" → `list`; "dismiss/remove that todo" → `remove <id>` after `list`.
- Outside Herdr: ask for the project when none is named.

- [ ] **Step 4: Update the docs**
- `~/.config/CLAUDE.md`: a bullet `mods/todos/` in the user's own parts (what it shows, `todos.json`, the script and rule), and `my-main.json`'s list of changes gains the `todos` block.
- `AGENTS.local.md`: a section "Todos" naming `todos.json` and its writer `~/.claude/herdr-todo.sh`.

- [ ] **Step 5: Try it end to end** from this Claude session: `~/.claude/herdr-todo.sh add "Try the todo panel"` → shows under `.config` within a second and is clickable; `add --project Merlin "Look at the vehicle images"` → under Merlin, not clickable. Remove both with ×; `todos.json` is `[]`.

---

### Task 4: Hand over and commit

- [ ] **Step 1:** Hand over to the user to check the look (per `~/.claude/rules/ui-testing.md`). Tweaks they ask for go into this same piece of work.
- [ ] **Step 2:** Once the user accepts it, commit per app and push after each:

```bash
dot add ~/.config/herdr-app/mods/todos/{mod.json,model.js,main.js,model.test.mjs} ~/.config/herdr-app/layouts/my-main.json ~/.config/herdr-app/DESIGN-todos.md ~/.config/herdr-app/PLAN-todos.md ~/.config/herdr-app/AGENTS.local.md
dot commit -m "herdr-app: add todo list to the sidebar" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- <the same paths> && dot push
dot add ~/.claude/herdr-todo.sh ~/.claude/herdr-todo.test.sh ~/.claude/rules/herdr-todos.md ~/.config/CLAUDE.md
dot commit -m "claude: add herdr-todo script and rule for noting todos" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- <the same paths> && dot push
```
