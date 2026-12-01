import { expect, test } from 'claude-code/testing'
import {
  type SessionState,
  contextOf,
  durationText,
  equivalents,
  isCold,
  lastMainRequest,
  shouldPing,
  tokensText,
  warningQuestion,
} from '../hooks/model'
import { CONTEXT_1H, T0, fixtures } from './fixtures'

const MIN = 60_000
const state = (over: Partial<SessionState> = {}): SessionState => ({
  ttl: '1h',
  context: 452_000,
  lastRequestAt: T0,
  lastWorkAt: T0,
  lastTurnPing: false,
  busy: false,
  pingPending: false,
  ...over,
})

test('isCold follows the TTL', () => {
  expect(isCold(state(), T0 + 61 * MIN)).toBe(true)
  expect(isCold(state(), T0 + 59 * MIN)).toBe(false)
  expect(isCold(state({ ttl: '5m' }), T0 + 6 * MIN)).toBe(true)
  expect(isCold(state({ lastRequestAt: null }), T0 + 600 * MIN)).toBe(false)
})

test('shouldPing only in the window before a 1h cache expires', () => {
  expect(shouldPing(state(), T0 + 55 * MIN)).toBe(true)
  expect(shouldPing(state(), T0 + 54 * MIN)).toBe(false)
  expect(shouldPing(state(), T0 + 59 * MIN)).toBe(false)
  expect(shouldPing(state({ ttl: '5m' }), T0 + 55 * MIN)).toBe(false)
  expect(shouldPing(state({ busy: true }), T0 + 55 * MIN)).toBe(false)
  expect(shouldPing(state({ pingPending: true }), T0 + 55 * MIN)).toBe(false)
})

test('shouldPing stops 3 hours after the last real work', () => {
  const s = state({ lastWorkAt: T0, lastRequestAt: T0 + 120 * MIN })
  expect(shouldPing(s, T0 + 175 * MIN)).toBe(true)
  expect(shouldPing(state({ lastWorkAt: T0, lastRequestAt: T0 + 130 * MIN }), T0 + 185 * MIN)).toBe(false)
})

test('equivalents use the cache price factors', () => {
  const zero = { read: 0, write1h: 0, write5m: 0, input: 0, output: 0 }
  expect(equivalents({ ...zero, read: 450_000 })).toBe(22_500)
  expect(equivalents({ ...zero, write1h: 450_000 })).toBe(900_000)
  expect(equivalents({ ...zero, write5m: 100_000 })).toBe(125_000)
  expect(equivalents({ ...zero, output: 100 })).toBe(500)
})

test('contextOf adds input, cache read and cache write', () => {
  expect(contextOf({ input_tokens: 2, cache_read_input_tokens: 400_000, cache_creation_input_tokens: 52_000 })).toBe(CONTEXT_1H)
})

test('durations and token counts read short', () => {
  expect(durationText(130 * MIN)).toBe('2h10m')
  expect(durationText(45 * MIN)).toBe('45m')
  expect(durationText(120 * MIN)).toBe('2h0m')
  expect(tokensText(452_000)).toBe('452k')
  expect(tokensText(1_200_000)).toBe('1.2M')
  expect(tokensText(900)).toBe('900')
})

test('warningQuestion names the cold time, the size and the cheaper options', () => {
  expect(warningQuestion(state(), T0 + 130 * MIN)).toBe(
    'Cache cold for 1h10m (last request 2h10m ago). Sending rebuilds the 452k context at 2× input (about 904k). ' +
      '/clear or a fresh session from a handoff is far cheaper; /compact also reads the whole context. Send it anyway?',
  )
  expect(warningQuestion(state({ ttl: '5m', context: 120_000 }), T0 + 10 * MIN)).toContain('at 1.25× input (about 150k)')
})

test('lastMainRequest finds the last main-conversation request', () => {
  expect(lastMainRequest(fixtures.oneHour)).toEqual({ at: T0, ttl: '1h', context: CONTEXT_1H })
  expect(lastMainRequest(fixtures.sidechainLast)).toEqual({ at: T0, ttl: '1h', context: CONTEXT_1H })
  expect(lastMainRequest(fixtures.fresh)).toBe(null)
})

test('lastMainRequest skips a partial first line', () => {
  const chunk = fixtures.oneHour.slice(20)
  expect(lastMainRequest(chunk)).toEqual({ at: T0, ttl: '1h', context: CONTEXT_1H })
})
