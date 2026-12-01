import type { Register } from 'claude-code'
import {
  DROP_REASON,
  PING_AFTER_MS,
  PING_TEXT,
  type SessionState,
  contextOf,
  emptyState,
  isCold,
  shouldPing,
  warningQuestion,
} from './model'
import { type LedgerKind, appendLedger, pruneLedger, removeState, resetLedger, writeState } from './files'
import { readLastMainRequest } from './transcript'

let state: SessionState = emptyState()
let stopTimer: (() => void) | null = null
let pingTurn = false
let home = ''
let terminal: string | null = null
let sessionId = ''
// /clear and /resume end the conversation without a new session.start: the next prompt or turn reloads.
let reloadPending = false

async function reload($: any) {
  reloadPending = false
  sessionId = await $.session.id()
  resetLedger()
  try {
    state = await loadState($)
  } catch (err) {
    state = emptyState()
    $.ui.log(`cache-keeper: transcript not read: ${err}`, { to: 'debug' })
  }
  await save($)
}

// Writes the state file Herdr reads; only inside Herdr, where the terminal has an address.
async function save($: any) {
  if (!terminal || !home) return
  try {
    await writeState($, home, terminal, sessionId, state)
  } catch (err) {
    $.ui.log(`cache-keeper: state not written: ${err}`, { to: 'debug' })
  }
}

async function record($: any, kind: LedgerKind, u: any, now: number) {
  if (!home) return
  try {
    const write1h = u.ephemeral_1h_input_tokens ?? 0
    await appendLedger($, home, {
      t: Math.round(now / 1000),
      session: sessionId,
      kind,
      read: u.cache_read_input_tokens ?? 0,
      write1h,
      write5m: u.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - write1h),
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      model: u.model ?? '',
    })
  } catch (err) {
    $.ui.log(`cache-keeper: ledger not written: ${err}`, { to: 'debug' })
  }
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
    save($)
    $.prompt.submit({ text: PING_TEXT }).catch(() => {
      state.pingPending = false
    })
  })
}

// Only prompts the user typed at this terminal are asked about; anything else (another session, a task,
// a schedule, Remote Control, text pasted by `hc send`) must never be stopped.
function mayAsk(e: any): boolean {
  return e.origin?.kind === 'composer' && !e.command && !e.turnId && !e.text.startsWith('<hc from=')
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
    resetLedger()
    home = (await $.env.get('HOME')) ?? ''
    terminal = (await $.env.get('HC_TERMINAL_ID')) || null
    sessionId = await $.session.id()
    try {
      state = await loadState($)
    } catch (err) {
      $.ui.log(`cache-keeper: transcript not read: ${err}`, { to: 'debug' })
    }
    try {
      if (home) await pruneLedger($, home, await $.clock.now())
    } catch (err) {
      $.ui.log(`cache-keeper: ledger not pruned: ${err}`, { to: 'debug' })
    }
    await save($)
    await startTimer($)
    return result
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') {
      state = emptyState()
      reloadPending = true
    } else if (terminal && home) {
      await removeState($, home, terminal).catch(() => {})
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      if (reloadPending) await reload($)
      pingTurn = isPingTurn(e)
      state.lastTurnPing = pingTurn
      state.pingPending = false
      state.busy = true
      if (!pingTurn) state.lastWorkAt = await $.clock.now()
      await save($)
    }
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const u = result?.usage
    if (!u) return result
    const now = await $.clock.now()
    if (e.agentId) {
      await record($, 'subagent', u, now)
    } else {
      await record($, pingTurn ? 'ping' : isCold(state, now) ? 'cold' : 'normal', u, now)
      state.lastRequestAt = now
      state.context = contextOf(u)
      if ((u.ephemeral_1h_input_tokens ?? 0) > 0) state.ttl = '1h'
      else if ((u.ephemeral_5m_input_tokens ?? 0) > 0) state.ttl = '5m'
      await save($)
    }
    return result
  })

  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) {
      state.busy = false
      state.lastTurnPing = pingTurn
      if (!pingTurn) state.lastWorkAt = await $.clock.now()
      await save($)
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
