import { expect, test } from 'claude-code/testing'
import { PING_TEXT } from '../hooks/model'
import { dayOf } from '../hooks/files'
import { T0, fixtures } from './fixtures'
import { HOME, USAGE_1H, pings, start, turn, world } from './helpers'

const MIN = 60_000
const BASE = `${HOME}/.cache/claude-cache`
const ledgerPath = (now: number) => `${BASE}/ledger/${dayOf(now)}/s1.jsonl`
const ledgerLines = (w: any, now: number) =>
  (w.files.get(ledgerPath(now)) ?? '').split('\n').filter(Boolean).map((l: string) => JSON.parse(l))

test('state file has the agreed shape', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh, env: { HC_TERMINAL_ID: 't3' } })
  await start($)
  await turn($, w, 'real work')
  expect(JSON.parse(w.files.get(`${BASE}/state/t3.json`)!)).toEqual({
    session: 's1',
    ttl: '1h',
    context: 450_102,
    lastRequestAt: T0 / 1000,
    lastWorkAt: T0 / 1000,
    keepWarmUntil: T0 / 1000 + 10_800,
    lastTurnPing: false,
    busy: false,
  })
})

test('no state file outside Herdr, but a ledger', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work')
  expect([...w.files.keys()].some((p) => p.includes('/state/'))).toBe(false)
  expect(ledgerLines(w, T0).length).toBe(1)
})

test('ledger line has the agreed shape', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work')
  expect(ledgerLines(w, T0)[0]).toEqual({
    t: T0 / 1000,
    session: 's1',
    kind: 'normal',
    read: USAGE_1H.cache_read_input_tokens,
    write1h: 100,
    write5m: 0,
    input: 2,
    output: 10,
    model: 'claude-opus-5-5',
  })
})

test('ledger kinds: cold, ping, subagent, normal', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  await turn($, w, 'wake up')
  await w.clock.advance(55 * MIN)
  expect(pings(w).length).toBe(1)
  await turn($, w, PING_TEXT)
  await turn($, w, 'sub task', { agentId: 'a1' })
  await turn($, w, 'real work')
  expect(ledgerLines(w, w.clock.now()).map((l: any) => l.kind)).toEqual(['cold', 'ping', 'subagent', 'normal'])
})

test('ledger keeps the lines written before a restart', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  w.files.set(ledgerPath(T0), JSON.stringify({ t: 1, session: 's1', kind: 'normal' }) + '\n')
  await start($)
  await turn($, w, 'real work')
  expect(ledgerLines(w, T0).length).toBe(2)
})

test('session end removes the state file', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh, env: { HC_TERMINAL_ID: 't3' } })
  await start($)
  await turn($, w, 'real work')
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 's1' } as any)
  expect(w.files.has(`${BASE}/state/t3.json`)).toBe(false)
})

test('start removes ledger days older than 7 days only', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  const old = dayOf(T0 - 8 * 24 * 60 * MIN)
  const recent = dayOf(T0 - 6 * 24 * 60 * MIN)
  w.files.set(`${BASE}/ledger/${old}/x.jsonl`, '{}\n')
  w.files.set(`${BASE}/ledger/${recent}/x.jsonl`, '{}\n')
  await start($)
  expect(w.removed).toEqual([`${BASE}/ledger/${old}`])
  expect(w.files.has(`${BASE}/ledger/${recent}/x.jsonl`)).toBe(true)
})

test('the state file marks a ping turn while it runs', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh, env: { HC_TERMINAL_ID: 't3' } })
  await start($)
  await turn($, w, 'real work')
  await w.clock.advance(55 * MIN)
  await $.turn.start({ text: PING_TEXT, turnId: 'p1' })
  expect(JSON.parse(w.files.get(`${BASE}/state/t3.json`)!).lastTurnPing).toBe(true)
  await $.turn.complete({ turnId: 'p1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' } as any)
  await turn($, w, 'real again')
  await $.turn.start({ text: 'next', turnId: 'r2' })
  expect(JSON.parse(w.files.get(`${BASE}/state/t3.json`)!).lastTurnPing).toBe(false)
})
