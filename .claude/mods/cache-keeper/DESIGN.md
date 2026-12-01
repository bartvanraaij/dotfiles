# cache-keeper: design

Date: 2026-11-27. Status: built.

## Intent

The user runs 5 or more Claude Code sessions side by side in the Herdr app. Their work as a team lead has meetings in it, so gaps of 60 to 120 minutes between prompts are normal. Every Claude Code request sends the whole context again. The 1-hour prompt cache makes the repeated part cost 0.05× base input; after an hour without a request the cache is gone, and the next request writes the whole context again at 2× base input. On 2026-11-27 the user used 54% of the 5-hour limit in about an hour, and about 56% of that was sessions of 230k to 465k tokens waking up with a cold cache.

cache-keeper keeps the caches of recently used sessions warm through meetings, warns before a prompt wakes a cold session, and shows in Herdr which sessions are warm, kept warm or cold, how big they are, and what the cache costs in the current 5-hour window.

The user does not want quality to drop from compaction. Idle compaction (`"idleCompaction": false` in `~/.claude/settings.json`) stays off.

## Goals

1. Keep-alive. A session on the 1-hour cache stays warm for 3 hours after it last did real work, through short pings.
2. Cold warning. The first prompt the user types into a session whose cache has expired asks for confirmation first, with the cost and the cheaper options.
3. Herdr. Each Claude session's cache state and size show in the Usage panel and in its pane header. The Usage panel totals the cache side of the current 5-hour window.
4. Pings stay silent in Herdr: no sound, no "needs you" or "done" marking, not counted on the Dock badge.

## Non-goals

1. Reducing the cost of warm requests on big contexts. That cost is real (each request reads the whole context at 0.05×) and is the user's to manage with `/clear` and fresh sessions; Herdr shows the sizes to help with that.
2. Keeping subagent caches warm.
3. Anything for sessions on the 5-minute cache beyond showing their state.

## Anti-goals

1. The warning never traps the user. Any error inside the mod lets the prompt through.
2. The warning never stops a prompt the user did not type: messages from other sessions, subagent hand-backs, task notifications, scheduled tasks and `/loop` runs, slash commands. A blocked message from another session would fail silently for the sender.
3. Pings never do work. A ping turn is a reply of "ok" and nothing else.
4. Transcripts are only read, never written, and only from the end (a bounded tail read), never whole.

## Cost model

All amounts are in input-token equivalents (base input price = 1), for Opus 5.5 and Sonnet 5.5. Source: https://platform.claude.com/docs/en/build-with-claude/prompt-caching

| Part | Factor |
|---|---|
| uncached input | 1 |
| cache read | 0.05 |
| cache write, 1h TTL | 2 |
| cache write, 5m TTL | 1.25 |
| output | 5 |

For a 450k session: a ping costs about 23k, a cold rebuild about 900k. One cold rebuild equals about 39 pings, independent of session size. The 3-hour keep-alive window wastes at most 3 pings (about 70k for a 450k session) on a session the user never returns to. Past 3 to 4 hours a fresh session from a handoff (about 60k to 100k to rebuild) costs about the same as further pings.

The 5-hour limit's exact weighting of cache reads and writes is not published. The design assumes it follows price.

## Approaches considered

A. One Claude Code mod inside every session (chosen). Its `prompt.submit` hook asks in Claude Code's own dialog, a timer sends pings with `$.prompt.submit`, `turn.step` reports each request's usage, and it writes small files that Herdr mods read. It works in tmux and Herdr alike and is testable with `claude plugin test`.

B. A `UserPromptSubmit` shell hook that blocks once (the user sends again with up-arrow), plus pings typed into terminals by the Herdr Usage mod. Typing into a terminal appends to a half-typed prompt, and tmux sessions get no pings.

C. A shell hook for the warning, a mod for pings and state. Two mechanisms; the fallback if the mod could not tell typed prompts apart.

A spike on 2026-11-27 (Claude Code 2.1.332) confirmed A:

1. `prompt.submit`'s `e.origin.kind` is `composer` for a typed prompt (also when `hc send` pastes it), `peer` for a message from another session (with `isMeta: true`), and `task-notification` for a background task. A plugin's own `$.prompt.submit` does not pass through its own `prompt.submit` hook.
2. `$.ui.ask` inside `prompt.submit` shows Claude Code's question dialog. Returning `{ drop }` shows "Prompt dropped by a hook: <reason>" and leaves the prompt text in the input box.
3. `$.prompt.submit` from a `$.clock.every` timer starts a turn once the session is idle. It shows as "Prompt from the <plugin> plugin". The ping read 59k from cache and wrote 171 tokens.
4. `turn.step`'s result carries `usage` with `cache_read_input_tokens`, `cache_creation_input_tokens`, `ephemeral_1h_input_tokens`, `ephemeral_5m_input_tokens`, `output_tokens`, `model`. A `turn.step` hook is an async generator (`async function* ($, e, next) { const r = yield* next(e); ... }`).
5. Herdr marks the agent `done` after a ping turn, the same as after real work.
6. `HC_TERMINAL_ID` is readable from the mod with `$.process.run(['printenv', 'HC_TERMINAL_ID'])`.

## Where it lives

The mod is `~/.claude/mods/cache-keeper/`, tracked in the dotfiles repo (`dot add`; the engine-generated `.claude-plugin/types/` stays untracked). It is a local plugin with its own `marketplace.json`, installed like diffpane: `extraKnownMarketplaces.cache-keeper` with a `directory` source in `~/.claude/settings.json` and `"cache-keeper@cache-keeper": true` in `enabledPlugins`.

```
~/.claude/mods/cache-keeper/
  .claude-plugin/plugin.json
  .claude-plugin/marketplace.json
  hooks/hooks.json            { "modules": ["./register.ts"] }
  hooks/register.ts
  tests/*.test.ts
  tests/fixtures/*.jsonl      throwaway transcripts
  DESIGN.md
```

## Session model

The mod keeps, per session:

- `lastRequestAt`: when the last main-conversation API request finished (`turn.step` of the main conversation).
- `ttl`: `1h` or `5m`. Taken from the last request that wrote cache (`ephemeral_1h_input_tokens > 0` means `1h`); on start from the transcript's `promptCacheRequested`.
- `context`: the last request's `input_tokens + cache_read_input_tokens + cache_creation_input_tokens`.
- `lastWorkAt`: when the last turn that was not a ping started or ended, whichever is later.
- `lastTurnPing`: whether the last finished turn was a ping.
- `busy`: whether a turn is running (`turn.start` to `turn.complete`).

The cache is cold when `now - lastRequestAt >= ttl`.

On `session.start` (new, resumed, after `/clear`) the mod has no memory, so it reads the tail of the transcript (`$.session.info().transcriptPath`; the last 256 KB with `$.fs.read` and an offset, more only if no assistant line is found) and takes from the last assistant line with `isSidechain` not true: `timestamp` as `lastRequestAt` and `lastWorkAt`, `promptCacheRequested` as `ttl`, and `message.usage` for `context`. No assistant line means a new session. A resumed session that is cold is treated like any cold session.

Subagent requests do not touch the main cache and do not count as `lastRequestAt`. `turn.step` carries `agentId` for a subagent's request and none for the main conversation; subagent requests go only into the ledger, as kind `subagent`.

## Cold warning

`prompt.submit` hook:

1. Passes (`next(e)`) unless `e.origin.kind === 'composer'`, and passes a composer prompt whose text starts with `<hc from=` (text pasted by `hc send`, from a script or another agent, not typed by the user). Remote Control prompts (`bridge`) pass: the dialog may not reach the phone. (Builder's call, from the review.)
2. Passes when `e.command` is set (any slash command, including `/clear` and `/compact`).
3. Passes when there is no `lastRequestAt` (a new session) or the cache is warm.
4. Otherwise asks with `$.ui.ask`, on every typed prompt; `Send anyway` keeps the user from being trapped (the user's call, 2026-12-01):

   Question: `Cache cold for 2h10m. Sending rebuilds the 452k context at 2× input (about 905k). /clear or a fresh session from a handoff is far cheaper; /compact also reads the whole context. Send it anyway?`

   Options: `Send anyway`, `Cancel`.

   `Send anyway` passes. `Cancel` and free text return `{ drop: 'Not sent: the prompt cache is cold. Your prompt is still in the input box.' }`.
5. `$.ui.ask` rejects when the user dismisses the dialog (Esc), and a dismissal cannot be told apart from an error. A rejection is handled like `Cancel`: the prompt is dropped and stays in the input box. Any other exception in the hook passes the prompt (`.catch` that calls `next(e)` when `next` was not called yet). (Builder's call, from the review.)

## Keep-alive

A `$.clock.every(60_000)` timer started in `session.start` sends a ping when all of these hold:

- `ttl` is `1h`;
- not `busy`, and no ping is pending;
- `now - lastRequestAt` is between 55 and 59 minutes (past 59 it lets the cache go; after a Mac sleep the timer fires late and finds it past);
- `now - lastWorkAt < 3h`.

The ping is `$.prompt.submit({ text: PING })`, not awaited, with:

`Keep-alive ping from cache-keeper to keep the prompt cache warm. Reply with only: ok. Do not run tools or continue other work.`

The turn it starts is marked as a ping (`turn.start` while a ping is pending), so it does not move `lastWorkAt` and sets `lastTurnPing`. A ping turn's request moves `lastRequestAt` like any request.

A session waiting in a question dialog or a permission prompt has a turn running and gets no ping; its cache goes cold after an hour. This is accepted.

## Files for Herdr

Directory `~/.cache/claude-cache/`. `$.fs` has `write` (whole file) but no append or rename, so every file has one writer: its own session. Readers ignore a file that does not parse and keep the last good value. (Builder's call, from the review.)

1. `state/<terminal>.json`, written only inside Herdr (`HC_TERMINAL_ID` set), after every `turn.step`, `turn.start`, `turn.complete` and ping. Removed on `session.end`.

   ```json
   { "session": "f9866905-…", "ttl": "1h", "context": 452000,
     "lastRequestAt": 1795780127, "lastWorkAt": 1795776527,
     "keepWarmUntil": 1795787327, "lastTurnPing": true, "busy": false }
   ```

   Times are Unix seconds. `keepWarmUntil` is `lastWorkAt + 3h` for a `1h` session and null otherwise. Herdr derives the shown state from the times, so the file needs no update while nothing happens.

2. `ledger/YYYY-MM-DD/<session>.jsonl` (local date), one line per API request, in every session, Herdr or not. The session keeps that day's lines in memory (and loads its own file on start) and writes the whole file after each request:

   ```json
   {"t":1795780127,"session":"f9866905-…","kind":"ping","read":59329,"write1h":171,"write5m":0,"input":4,"output":60,"model":"claude-opus-5-5"}
   ```

   `kind` is `ping`, `cold` (the first main-conversation request after the cache went cold, or the first after a resume of a cold session), `subagent`, or `normal`. Day folders older than 7 days are removed on `session.start`. A ping runs on the session's own model; the prompt cache is per model.

## Herdr

All changes follow `~/.config/herdr-app/AGENTS.md`: shipped mods are never edited; new behaviour goes into clones. Every changed mod passes `herdr-app check`, and `herdr-app status` shows no errors.

Shown state per Claude agent, from `state/<terminal>.json` and `agents()`: a cache that pings no longer keep warm gets a yellow clock, a cold one a yellow warning triangle (⚠️ style), away from the context numbers; the details show on hover (the user's call, 2026-12-01, `~/.config/herdr-app/DESIGN-session-metrics.md`).

| Condition | Glyph | Hover |
|---|---|---|
| status `working` | none | |
| `now >= lastRequestAt + ttl` | warning triangle, yellow | Cache cold for 2h10m · the next prompt writes 222k again (≈ 444k) |
| no ping left (`keepWarmUntil` null or `lastRequestAt` + 55 min ≥ `keepWarmUntil`), `now < lastRequestAt + ttl` | clock, yellow | Keep-alive stopped · cache cold in 20m (16:40) |
| otherwise | none (pings keep it warm) | |
| no state file | none | |

1. `mods/claude-usage` (the user's own mod). A Context row shows the clock or the triangle at the right of its title. A new Cache section totals the current 5-hour window from the ledger: window start is the 5-hour `resets_at` (from `~/.cache/claude-usage`) minus 5 hours, falling back to now minus 5 hours. It shows cold rebuilds (count, tokens, equivalents) and pings (count, equivalents). The ledger is read on the existing 5-second timer: today's folder and, when the window crosses midnight, yesterday's. A file is read again only when its size or mtime changed.
2. `mods/my-pane`: a clone of the shipped `pane` (`herdr-app do mod.clone '{"name":"pane","as":"my-pane"}'`); `layouts/my-main.json` points the pane header at it. For a Claude agent it shows a small chip left of the split, zoom and close buttons: context size and a bar toward the compaction point (from `~/.cache/claude-context/<terminal>`); the clock or the triangle sits as a badge on the program icon. A done status with `lastTurnPing` shows as idle, unless real work finished before the ping and nobody has looked yet.
3. `mods/my-toast` stays unchanged. Herdr's own sounds go off (`"sounds": { "enabled": false }` in `settings.json`), and `mods/my-spaces` plays `playSound("blocked")` when an agent turns `blocked` and `playSound("done")` when it turns `done`, except when its state file has `lastTurnPing`. cache-keeper sets `lastTurnPing` at the start of a ping turn, so the file says so before Herdr reports `done`. Herdr reports `done` only for an agent that finished while the user was not looking at it, so this keeps Herdr's rule. Agent toasts are not used: in a check none reached `my-toast` for a terminal in the shown tab or without a pane.
4. `mods/my-spaces`: a Claude agent whose status is `done` and whose state file has `lastTurnPing` is drawn as idle (column fill), with the same exception as `my-pane`.
5. `~/.config/herdr-app/AGENTS.local.md` (new) lists what was added: the cache-keeper files Herdr reads, `my-pane`, the sound change and why, and the changes to `claude-usage`, `my-toast` and `my-spaces`.

## Tests

`claude plugin test ~/.claude/mods/cache-keeper` runs without a session. Throwaway transcripts in `tests/fixtures/` give the start state. Cases:

1. A cold session asks once; `Cancel` drops the prompt.
2. After `Cancel`, sending the same prompt again asks again.
3. `Send anyway` passes.
4. A warm session passes.
5. A slash command passes, also when cold.
6. A new session (transcript without assistant lines) passes.
7. Prompts with origin `peer`, `task-notification`, `scheduled-trigger` and `plugin` pass, also when cold.
8. A resumed cold session (fixture transcript with an old timestamp) asks.
9. A `5m` session that is cold asks; it never gets a ping.
10. Pings: with a mocked clock, a ping goes out at 55 minutes, again 55 minutes after that, and none after `lastWorkAt + 3h`; none when the cache is already cold; none while a turn runs.
11. A ping turn does not move `lastWorkAt` and sets `lastTurnPing`; a real turn clears it.
12. A dismissed (rejecting) `$.ui.ask` drops the prompt, and sending again asks again; an exception elsewhere in the hook lets the prompt through.
13. The state file and ledger lines have the shapes above.
14. A composer prompt starting with `<hc from=` and a `bridge` prompt pass, also when cold.

The Herdr side gets `herdr-app check` per mod and a look by the user.

## Left to the builder

- The look of the pane-header chip and of the Cache section. Each goes to the user as one question with a small mockup board (light and dark) before it is built.
- The exact wording of the ping text and the warning, within the content above.
- Whether Herdr still posts agent toasts with sounds off. If not, my-toast or my-spaces plays the sounds from `agents()` status changes instead.
- Splitting the work into commits: one per app (`claude` for the mod and settings, `herdr-app` for the Herdr mods and settings), per `~/.config/CLAUDE.md`.
