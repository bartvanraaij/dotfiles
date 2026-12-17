import type { Register } from 'claude-code'
import {
  DROP_REASON,
  KEEP_WARM_MS,
  PING_AFTER_MS,
  PING_TEXT,
  type SessionState,
  contextOf,
  emptyState,
  isCold,
  shouldPing,
  warningQuestion,
} from './model'
import { readLastMainRequest } from './transcript'

let state: SessionState = emptyState()
let stopTimer: (() => void) | null = null
let pingTurn = false
// /clear and /resume end the conversation without a new session.start: the next prompt or turn reloads.
let reloadPending = false
let home = ''
let sessionId = ''

// The status line (~/.claude/statusline.sh) marks a cache that no ping keeps warm. It reads one file per
// session: the time in Unix seconds after which no ping goes out, or nothing for a session without pings.
const keepWarmPath = () => `${home}/.cache/cache-keeper/${sessionId}`

async function saveKeepWarm($: any) {
  if (!home || !sessionId) return
  const until = state.ttl === '1h' && state.lastWorkAt !== null ? Math.round((state.lastWorkAt + KEEP_WARM_MS) / 1000) : ''
  try {
    await $.fs.write(keepWarmPath(), `${until}\n`)
  } catch (err) {
    $.ui.log(`cache-keeper: keep-warm file not written: ${err}`, { to: 'debug' })
  }
}

async function removeKeepWarm($: any) {
  if (!home || !sessionId) return
  await $.process.run(['rm', '-f', keepWarmPath()]).catch(() => {})
}

async function reload($: any) {
  reloadPending = false
  sessionId = await $.session.id()
  try {
    state = await loadState($)
  } catch (err) {
    state = emptyState()
    $.ui.log(`cache-keeper: transcript not read: ${err}`, { to: 'debug' })
  }
  await saveKeepWarm($)
}

// A ping turn starts from the pending ping, or from its text after a reload lost the flag.
const isPingTurn = (e: any) => state.pingPending || e.text.includes(PING_TEXT)

// Starts the keep-alive check, once per session. CACHE_KEEPER_PING_AFTER_MS and CACHE_KEEPER_TICK_MS
// shorten it for a live check.
async function startTimer($: any) {
  stopTimer?.()
  const pingAfter = Number(await $.env.get('CACHE_KEEPER_PING_AFTER_MS')) || PING_AFTER_MS
  const tick = Number(await $.env.get('CACHE_KEEPER_TICK_MS')) || 60_000
  stopTimer = $.clock.every(tick, async () => {
    if (!shouldPing(state, await $.clock.now(), pingAfter)) return
    state.pingPending = true
    $.prompt.submit({ text: PING_TEXT }).catch(() => {
      state.pingPending = false
    })
  })
}

// Only prompts the user typed at this terminal are asked about; anything else (another session, a task,
// a schedule, Remote Control) must never be stopped.
function mayAsk(e: any): boolean {
  return e.origin?.kind === 'composer' && !e.command && !e.turnId
}

async function loadState($: any): Promise<SessionState> {
  const s = emptyState()
  const info = await $.session.info()
  const last = await readLastMainRequest($, info.transcriptPath)
  if (last) Object.assign(s, { ttl: last.ttl, context: last.context, lastRequestAt: last.at, lastWorkAt: last.at })
  return s
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    state = emptyState()
    home = (await $.env.get('HOME')) ?? ''
    sessionId = await $.session.id()
    try {
      state = await loadState($)
    } catch (err) {
      $.ui.log(`cache-keeper: transcript not read: ${err}`, { to: 'debug' })
    }
    await saveKeepWarm($)
    await startTimer($)
    return result
  })

  on('session.end', async ($, e, next) => {
    await removeKeepWarm($)
    if (e.reason === 'clear' || e.reason === 'resume') {
      state = emptyState()
      reloadPending = true
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      if (reloadPending) await reload($)
      pingTurn = isPingTurn(e)
      state.pingPending = false
      state.busy = true
      if (!pingTurn) state.lastWorkAt = await $.clock.now()
    }
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const u = result?.usage
    if (!u) return result
    if (!e.agentId) {
      state.lastRequestAt = await $.clock.now()
      state.context = contextOf(u)
      if ((u.ephemeral_1h_input_tokens ?? 0) > 0) state.ttl = '1h'
      else if ((u.ephemeral_5m_input_tokens ?? 0) > 0) state.ttl = '5m'
    }
    return result
  })

  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) {
      state.busy = false
      if (!pingTurn) {
        state.lastWorkAt = await $.clock.now()
        await saveKeepWarm($)
      }
    }
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (reloadPending && !e.command) await reload($)
    if (!mayAsk(e)) return next(e)
    const now = await $.clock.now()
    if (!isCold(state, now)) return next(e)
    let answer: string | null = null
    try {
      answer = await $.ui.ask(warningQuestion(state, now), ['Send anyway', 'Cancel'])
    } catch {
      // Esc rejects the dialog; it counts as Cancel.
    }
    if (answer === 'Send anyway') return next(e)
    return { drop: DROP_REASON }
  }).catch(($, e, next) => next(e))
}
