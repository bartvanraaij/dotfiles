# cache-keeper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the prompt caches of recently used Claude Code sessions warm through meetings, ask before a prompt wakes a cold session, and show cache state and cache cost in Herdr.

**Architecture:** A Claude Code mod (`~/.claude/mods/cache-keeper/`) runs inside every session: a `prompt.submit` hook asks before a cold prompt, a `$.clock.every` timer sends keep-alive pings, and `turn.step` records each request's usage. It writes a state file per Herdr terminal and a ledger per session per day under `~/.cache/claude-cache/`. Herdr mods (`claude-usage`, new `my-pane`, `my-toast`, `my-spaces`) read those files.

**Tech Stack:** Claude Code mods API (Claude Code 2.1.332, TypeScript hooks module, `claude plugin test`), Herdr app mods (JavaScript, gpui-kit).

**Spec:** `/Users/bartvanraaij/.claude/mods/cache-keeper/DESIGN.md`. Read it first; this plan does not repeat its reasoning.

**API reference:** `/private/tmp/claude-501/bundled-skills/2.1.332/eec0fa68b4a6fe6113306d014e6d075a/plugin-authoring/types/claude-code.d.ts` (grep it). Once the mod has loaded once, the same types sit in `~/.claude/mods/cache-keeper/.claude-plugin/types/`. Herdr: `~/.config/herdr-app/AGENTS.md`, `herdr.d.ts`.

## Global Constraints

- Cost factors (input-token equivalents): uncached input 1, cache read 0.05, cache write 1h 2, cache write 5m 1.25, output 5.
- Keep-alive: only `ttl` `1h`; ping when `now - lastRequestAt` is in [55 min, 59 min); only while `now - lastWorkAt < 3 h`; never while a turn runs or a ping is pending.
- Ping text, exact: `Keep-alive ping from cache-keeper to keep the prompt cache warm. Reply with only: ok. Do not run tools or continue other work.`
- Warning only for `origin.kind === 'composer'`, no `e.command`, text not starting with `<hc from=`, a known `lastRequestAt`, cache cold, and no cancel in the last 10 minutes.
- Drop reason, exact: `Not sent: the prompt cache is cold. Your prompt is still in the input box.`
- All time in the mod comes from `$.clock.now()` (ms), never `Date.now()`, so `mock.clock` drives the tests. Times in files are Unix seconds.
- `HC_TERMINAL_ID` is read with `$.env.get('HC_TERMINAL_ID')`.
- Transcripts are read only, with `$.fs.stat` plus `$.fs.read({ offset, length })` from the end; never written, never read whole.
- Every file under `~/.cache/claude-cache/` has one writer (its own session) and is written whole with `$.fs.write`. Readers skip a file that does not parse.
- Herdr: shipped mods are never edited; `herdr-app check <mod>` after every mod change; `herdr-app status` clean at the end. A Herdr mod cannot import from another mod's folder.
- Commits per `~/.config/CLAUDE.md`: `dot`, one app per commit, one-line `<app>: verb ...` message plus the `Co-Authored-By` trailer, made when the user accepts the work.

## Review Focus

1. The Mac sleeps for hours with sessions open: on wake the timer fires late and finds the cache past 59 min, so no ping goes out, and the next typed prompt asks. Test in Task 3.
2. The transcript's last 256 KB holds no assistant line (one huge tool result last): the tail read steps further back until it finds one or reaches the start. Test in Task 1.
3. `/clear` starts a fresh transcript: `session.start` resets the state and the next prompt is not asked about. Test in Task 2.
4. A prompt typed while a turn runs (`e.turnId` set) is never asked about, whatever `lastRequestAt` says. Test in Task 2.
5. A ping fires while the user left a half-typed prompt in the input box: the draft must survive. Checked live in Task 5.

---

### Task 1: Pure model and transcript tail parsing

**Files:**
- Create: `~/.claude/mods/cache-keeper/.claude-plugin/plugin.json` (`name` `cache-keeper`, `version` `0.1.0`, `description` one line, `license` `MIT`)
- Create: `~/.claude/mods/cache-keeper/hooks/hooks.json` (`{ "modules": ["./register.ts"] }`)
- Create: `~/.claude/mods/cache-keeper/hooks/model.ts`
- Create: `~/.claude/mods/cache-keeper/hooks/register.ts` (empty `register` for now, so the plugin validates)
- Test: `~/.claude/mods/cache-keeper/tests/model.test.ts`, fixtures `tests/fixtures/{warm,cold-1h,cold-5m,new,big-tail,sidechain-last}.jsonl`

**Interfaces:**
- Produces, in `hooks/model.ts`:
  - `type Ttl = '1h' | '5m'`
  - `type SessionState = { ttl: Ttl | null; context: number; lastRequestAt: number | null; lastWorkAt: number | null; lastTurnPing: boolean; busy: boolean; pingPending: boolean; cancelledAt: number | null }` (times in ms)
  - `const TTL_MS: Record<Ttl, number>` (`1h` 3_600_000, `5m` 300_000)
  - `const PING_AFTER_MS = 55 * 60_000`, `PING_BEFORE_MS = 59 * 60_000`, `KEEP_WARM_MS = 3 * 3_600_000`, `RETRY_PASS_MS = 10 * 60_000`
  - `isCold(s: SessionState, now: number): boolean` (false when `lastRequestAt` or `ttl` is null)
  - `shouldPing(s: SessionState, now: number): boolean`
  - `contextOf(u: { input_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }): number`
  - `equivalents(u: { read: number; write1h: number; write5m: number; input: number; output: number }): number`
  - `durationText(ms: number): string` (`2h10m`, `45m`, `3m`)
  - `tokensText(n: number): string` (`452k`, `1.2M`)
  - `warningQuestion(s: SessionState, now: number): string`
  - `lastMainRequest(jsonlChunk: string): { at: number; ttl: Ttl; context: number } | null` (last line with `type === 'assistant'`, `isSidechain !== true` and `message.usage`; skips a partial first line)

- [ ] **Step 1: Write fixtures.** Each is a few JSONL lines in the shape of a real transcript (`type`, `isSidechain`, `timestamp`, `promptCacheRequested`, `message.usage`). `big-tail.jsonl` ends with one user line over 300 KB after the last assistant line. `sidechain-last.jsonl` has a sidechain assistant line after the main one.
- [ ] **Step 2: Write the failing tests** in `tests/model.test.ts`:
  - `isCold`: `1h` with `lastRequestAt` 61 min ago is true; 59 min ago false; `5m` 6 min ago true; null `lastRequestAt` false.
  - `shouldPing`: true at 55 min; false at 54 min and at 59 min; false for `5m`; false when `busy` or `pingPending`; false when `lastWorkAt` is 3 h ago.
  - `equivalents({ read: 450_000, write1h: 0, write5m: 0, input: 0, output: 0 }) === 22_500`; `equivalents({ read: 0, write1h: 450_000, ... }) === 900_000`; output 100 gives 500.
  - `durationText(130 * 60_000) === '2h10m'`; `tokensText(452_000) === '452k'`.
  - `warningQuestion` for 452k cold for 2h10m equals `Cache cold for 2h10m. Sending rebuilds the 452k context at 2× input (about 905k). /clear or a fresh session from a handoff is far cheaper; /compact also reads the whole context. Send it anyway?` (905k = 452k × 2 for `1h`; use 1.25 for `5m`).
  - `lastMainRequest` on `warm.jsonl` returns its last main assistant timestamp, `ttl` `1h`, context = input + read + creation; on `sidechain-last.jsonl` returns the main line, not the sidechain one; on `new.jsonl` returns null.
- [ ] **Step 3: Run** `claude plugin test ~/.claude/mods/cache-keeper`. Expected: FAIL, `model.ts` exports missing.
- [ ] **Step 4: Implement `hooks/model.ts`** with the exports above. Pure functions, no `$`.
- [ ] **Step 5: Run** `claude plugin test ~/.claude/mods/cache-keeper` and `claude plugin validate ~/.claude/mods/cache-keeper`. Expected: tests PASS; validate reports no errors (README, icon and author warnings are fine).

### Task 2: Session start and the cold warning

**Files:**
- Create: `~/.claude/mods/cache-keeper/hooks/transcript.ts`
- Modify: `~/.claude/mods/cache-keeper/hooks/register.ts`
- Test: `~/.claude/mods/cache-keeper/tests/warning.test.ts`

**Interfaces:**
- Consumes: Task 1's `model.ts`.
- Produces:
  - `readLastMainRequest($, path: string): Promise<{ at: number; ttl: Ttl; context: number } | null>` in `transcript.ts`: `$.fs.stat`, then reads 256 KB windows backwards with `$.fs.read(path, { offset, length })`, calling `lastMainRequest` on each window joined to the earlier one, until a hit or offset 0.
  - In `register.ts`, a module-level `state: SessionState` (reset in `session.start`) and the hooks `session.start`, `prompt.submit`.

- [ ] **Step 1: Write the failing tests** in `tests/warning.test.ts`. Each test answers beneath with `on('session.info', () => ({ transcriptPath: '<fixture>' }))`, `on('fs.read' / 'fs.stat', ...)` serving the fixture, `mock.clock(on, { now })`, and `on('ui.ask', ...)` returning a label or throwing. Raise prompts with `$.prompt.submit({ text, origin: { kind: 'composer' }, wait: false })`.
  - `cold session asks once and Cancel drops`: fixture `cold-1h`; ask answers `Cancel`; result is `{ drop: 'Not sent: the prompt cache is cold. Your prompt is still in the input box.' }`; `ui.ask` called once with `warningQuestion` text.
  - `retry within 10 minutes passes`: after the Cancel, advance 9 min, same prompt: passes, `ui.ask` not called again. After 11 min more: asks again.
  - `Send anyway passes`.
  - `dismissed dialog drops and starts the retry pass`: `ui.ask` throws; result is the drop; a prompt 1 min later passes.
  - `warm session passes` (`warm` fixture, no ask).
  - `slash command passes when cold` (`command: { name: 'model', args: '' }`).
  - `new session passes` (`new` fixture).
  - `other origins pass when cold`: `peer`, `task-notification`, `scheduled-trigger`, `plugin`, `bridge`.
  - `hc send text passes when cold`: text `<hc from="t1w">hello</hc>`.
  - `resumed cold session asks` (`cold-1h`, clock 5 h after its timestamp).
  - `5m session cold asks` (`cold-5m`, warning uses 1.25×).
  - `prompt during a running turn passes` (`turnId: 'x'`, `cold-1h`).
  - `clear resets`: `session.start` raised again with the `new` fixture as transcript; a prompt passes.
  - `big tail`: `big-tail` fixture with an old timestamp asks.
  - `an exception in the hook passes`: `fs.stat` throws; prompt passes, no ask.
- [ ] **Step 2: Run** `claude plugin test ~/.claude/mods/cache-keeper`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `readLastMainRequest` and the two hooks. `session.start` fills `state` from the tail (`lastRequestAt` and `lastWorkAt` from the hit, `ttl`, `context`) and calls `next(e)` first. `prompt.submit` follows the Global Constraints order; on `Cancel`, free text or a rejection it sets `cancelledAt` and returns the drop; it gets a `.catch` that calls `next(e)` when `next.called` is false.
- [ ] **Step 4: Run** `claude plugin test ~/.claude/mods/cache-keeper`. Expected: all PASS.

### Task 3: Turn tracking and keep-alive pings

**Files:**
- Modify: `~/.claude/mods/cache-keeper/hooks/register.ts`
- Test: `~/.claude/mods/cache-keeper/tests/keepalive.test.ts`

**Interfaces:**
- Consumes: `model.ts` (`shouldPing`, `contextOf`, constants), Task 2's `state`.
- Produces: hooks `turn.start`, `turn.step` (async generator: `const r = yield* next(e)`), `turn.complete`; the timer started in `session.start`. A step with `e.agentId` set is a subagent step and does not touch `state`. `PING_TEXT` exported from `model.ts`.

- [ ] **Step 1: Write the failing tests** in `tests/keepalive.test.ts`, with `mock.clock`, a `warm` fixture, and a test hook on `prompt.submit` that records plugin prompts (origin `plugin`) and answers them. Drive turns with `$.turn.start`, `$.turn.step` (usage with `ephemeral_1h_input_tokens > 0`) and `$.turn.complete`.
  - `pings at 55 minutes`: after a real turn, advance 54 min: no ping; advance 1 min: one ping with exactly `PING_TEXT`.
  - `pings again 55 minutes after the ping turn`, and `stops after 3 hours of no real work` (advance in 55-minute steps with ping turns completing; the ping count is 3, none after `lastWorkAt + 3h`).
  - `no ping after a long sleep`: one `advance(8 * 3_600_000)` produces no ping.
  - `no ping while a turn runs` (`turn.start` without `turn.complete`).
  - `no ping for a 5m session` (step usage with only `ephemeral_5m_input_tokens`).
  - `ping turn does not move lastWorkAt and sets lastTurnPing`; `a real turn clears lastTurnPing`. Read the state through the state file of Task 4 only after Task 4 exists; here assert through ping timing (the 3-hour cutoff stays anchored to the real turn).
  - `subagent steps are ignored` (`agentId: 'a1'` step 50 min later does not delay the ping).
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** `turn.start` sets `busy`, and marks the turn a ping when `pingPending` (then clears `pingPending`). `turn.step` for the main conversation sets `lastRequestAt`, `context`, and `ttl` when the step wrote cache. `turn.complete` clears `busy`, sets `lastTurnPing`, and moves `lastWorkAt` for a non-ping turn (also set `lastWorkAt` at `turn.start` of a non-ping turn). The timer runs every 60 s and calls `$.prompt.submit({ text: PING_TEXT })` without awaiting when `shouldPing`, setting `pingPending`. Env overrides for the live check only: `CACHE_KEEPER_PING_AFTER_MS` and `CACHE_KEEPER_TICK_MS` via `$.env.get`.
- [ ] **Step 4: Run** the tests. Expected: all PASS.

### Task 4: State file and ledger

**Files:**
- Create: `~/.claude/mods/cache-keeper/hooks/files.ts`
- Modify: `~/.claude/mods/cache-keeper/hooks/register.ts`
- Test: `~/.claude/mods/cache-keeper/tests/files.test.ts`

**Interfaces:**
- Consumes: `state`, `model.ts`.
- Produces (the Herdr tasks rely on these exact shapes, from DESIGN.md "Files for Herdr"):
  - `~/.cache/claude-cache/state/<terminal>.json`: `{ session, ttl, context, lastRequestAt, lastWorkAt, keepWarmUntil, lastTurnPing, busy }`, times in Unix seconds, `keepWarmUntil` = `lastWorkAt + 10800` for `1h`, else null.
  - `~/.cache/claude-cache/ledger/YYYY-MM-DD/<session>.jsonl`: one line per request `{ t, session, kind, read, write1h, write5m, input, output, model }`, `kind` in `ping | cold | subagent | normal`.
  - `writeState($, terminal: string, session: string, s: SessionState): Promise<void>`, `appendLedger($, session: string, line: LedgerLine): Promise<void>` (keeps the day's lines in memory, loads its own file on first use, writes it whole), `pruneLedger($, now: number): Promise<void>` (removes day folders older than 7 days, with `$.fs.list` and `$.process.run(['rm', '-rf', dir])` limited to paths under `~/.cache/claude-cache/ledger/`).

- [ ] **Step 1: Write the failing tests** in `tests/files.test.ts`, answering `fs.write`, `fs.read`, `fs.list` and `env.get` beneath and recording writes:
  - `state file has the agreed shape` after a real turn with `HC_TERMINAL_ID=t3`: path ends in `state/t3.json`, fields and second-based times as above.
  - `no state file outside Herdr` (no `HC_TERMINAL_ID`), but ledger lines are written.
  - `ledger kinds`: the first step after a cold start is `cold`; a ping turn's step is `ping`; an `agentId` step is `subagent`; others `normal`.
  - `ledger keeps earlier lines of the day` (two steps give a file with two lines).
  - `session.end removes the state file`.
  - `prune removes folders older than 7 days only`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** `files.ts` and call it from `turn.start`, `turn.step`, `turn.complete`, the ping, `session.start` (prune) and `session.end`. Write failures are caught and logged with `$.ui.log(..., { to: 'debug' })`; they never fail a hook.
- [ ] **Step 4: Run** `claude plugin test` and `claude plugin validate`. Expected: PASS, no validation errors.

### Task 5: Install and live check

**Files:**
- Create: `~/.claude/mods/cache-keeper/.claude-plugin/marketplace.json` (name `cache-keeper`, one plugin, `source` `./`; same shape as `~/Dev/diffpane/.claude-plugin/marketplace.json`)
- Modify: `~/.claude/settings.json`: `extraKnownMarketplaces.cache-keeper` = `{ "source": { "source": "directory", "path": "/Users/bartvanraaij/.claude/mods/cache-keeper" } }`; `enabledPlugins["cache-keeper@cache-keeper"] = true`

- [ ] **Step 1: Add both files' changes.** Check `jq . ~/.claude/settings.json` parses.
- [ ] **Step 2: Live check in a throwaway Herdr terminal**, as the spike did: `cd ~/Dev/Sandbox && CACHE_KEEPER_PING_AFTER_MS=30000 CACHE_KEEPER_TICK_MS=5000 hc run --bg "claude --model haiku"`. Send one prompt with `hc send`. Expected: `~/.cache/claude-cache/state/<t>.json` and today's ledger file appear with the agreed shapes.
- [ ] **Step 3: Draft survives a ping (Review Focus 5).** Type a draft without Enter (`hc keys <t> h i`), wait for the ping turn (`hc read <t>` shows "Prompt from the cache-keeper plugin" and `ok`). Expected: the input box still shows the draft. If it does not, stop and report to the user before going on.
- [ ] **Step 4:** `hc kill <t>` and `hc rm <t>`. Check that the state file is gone.

### Task 6: Usage panel: cache state per session and Cache section

**Files:**
- Create: `~/.config/herdr-app/mods/claude-usage/cache.js`
- Modify: `~/.config/herdr-app/mods/claude-usage/main.js` (`refresh`, `contextRow`, `render`)

**Interfaces:**
- Consumes: Task 4's file shapes; `~/.cache/claude-usage` (`<pct> <resets_at>`) for the window start.
- Produces, in `cache.js`: `readCacheState(address): Promise<State|null>`, `cacheLabel(state, agentStatus, nowSec): { text, level } | null` per the DESIGN.md table (`kept warm until 15:40`, `warm, cold in 3m`, `cold at 16:40`, `cold 2h10m`; null while `working` or without a file), `readWindowTotals(sinceSec): Promise<{ cold: {count, tokens, eq}, ping: {count, eq}, read, write, output }>` (re-reads a ledger file only when its size or mtime changed, using `fs/promises` `stat`).

- [ ] **Step 1: Ask the user the look of the Cache section and of the cache state in a Context row**, as one question with one small mockup board, light and dark (memory `design-choices-show-and-ask`). Wait for the answer.
- [ ] **Step 2: Implement `cache.js`** and wire it into `refresh` (same 5-second timer, same redraw key) and the rows.
- [ ] **Step 3: Run** `herdr-app check ~/.config/herdr-app/mods/claude-usage`. Expected: loads and renders without errors.

### Task 7: Pane header chip (`my-pane`)

**Files:**
- Create: `~/.config/herdr-app/mods/my-pane/` via `herdr-app do mod.clone '{"name":"pane","as":"my-pane"}'`
- Create: `~/.config/herdr-app/mods/my-pane/cache.js` (a copy of the reading and label part of Task 6's `cache.js`; mods cannot share files)
- Modify: `~/.config/herdr-app/mods/my-pane/main.js`; `~/.config/herdr-app/layouts/my-main.json` (`main` block's `pane.header.content.mod`: `pane` → `my-pane`)

- [ ] **Step 1: Ask the user the look of the chip** (context size, percentage of the context window from `~/.cache/claude-context/<terminal>`, cache state), one question with one mockup board. Wait for the answer.
- [ ] **Step 2: Implement the chip** left of the split/zoom/close buttons, for Claude agents only. A `done` status with `lastTurnPing` draws as idle (no done dot). Poll the two small files on a `cx.timer.every(5000)` that skips redraws when nothing changed.
- [ ] **Step 3: Run** `herdr-app check ~/.config/herdr-app/mods/my-pane` and `herdr-app status`. Expected: no errors; the header shows on every pane.

### Task 8: Silent pings in Herdr

**Files:**
- Modify: `~/.config/herdr-app/settings.json` (`"sounds": { "enabled": false }`)
- Modify: `~/.config/herdr-app/mods/my-toast/main.js`
- Modify: `~/.config/herdr-app/mods/my-spaces/main.js` (`paneBoxes` fill, the waiting count, `setBadge`)

- [ ] **Step 1: Check that Herdr still posts agent toasts with sounds off.** Turn sounds off, finish a turn in a throwaway `hc run --bg "claude --model haiku"` terminal while looking at another tab, and see whether my-toast receives "<agent> finished" (a `console.log` in my-toast, read with `herdr-app status`). If no toast arrives, play the sounds from `agents()` status changes (to `done` while not focused, to `blocked`) in my-toast instead, and note that in AGENTS.local.md.
- [ ] **Step 2: Implement** in my-toast: for each silenced agent toast, `playSound("blocked")` for "needs you"; `playSound("done")` for "finished" unless `~/.cache/claude-cache/state/<terminal>.json` has `lastTurnPing: true`. In my-spaces: a Claude agent with status `done` and `lastTurnPing` counts and draws as idle.
- [ ] **Step 3: Run** `herdr-app check` on both mods and `herdr-app status`. Expected: no errors.
- [ ] **Step 4: Live check.** In the throwaway terminal with `CACHE_KEEPER_PING_AFTER_MS=30000`, a ping turn plays no sound and leaves the column idle; a real answer still plays the done sound. Kill and remove the terminal.

### Task 9: Notes and commits

**Files:**
- Create: `~/.config/herdr-app/AGENTS.local.md` (cache-keeper's files that Herdr reads, `my-pane` and the layout change, sounds off and played by my-toast with the "not while looking" trade-off, the changes in `claude-usage` and `my-spaces`)
- Modify: `~/.claude/mods/cache-keeper/DESIGN.md` status line: `Status: built.`

- [ ] **Step 1: Write AGENTS.local.md.**
- [ ] **Step 2: Final checks.** `claude plugin test ~/.claude/mods/cache-keeper` passes; `herdr-app check` passes for `claude-usage`, `my-pane`, `my-toast`, `my-spaces`; `herdr-app status` shows no errors.
- [ ] **Step 3: Hand over to the user** with the list of changed files, and let them try it.
- [ ] **Step 4: Commit when the user accepts**, with `dot add` on exact paths (never `-a`; `.claude-plugin/types/` stays untracked):
  - `claude: add cache-keeper mod that keeps prompt caches warm` (`~/.claude/mods/cache-keeper/` without `types/`, `~/.claude/settings.json`)
  - `herdr-app: show prompt cache state and silence keep-alive pings` (`mods/claude-usage/`, `mods/my-pane/` without generated `gpui-kit.d.ts` and `jsconfig.json`, `mods/my-toast/`, `mods/my-spaces/`, `layouts/my-main.json`, `settings.json`, `AGENTS.local.md`)
