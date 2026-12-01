import { expect, test } from 'claude-code/testing'
import { PING_TEXT } from '../hooks/model'
import { T0, fixtures } from './fixtures'
import { USAGE_5M, pings, start, turn, world } from './helpers'

const MIN = 60_000

// A session whose last real turn ends at T0 + 1 min.
async function session($: any, on: any) {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await w.clock.advance(1 * MIN)
  await turn($, w, 'real work')
  return w
}

// Answers the pending ping the way Claude Code would: a turn with the ping's text.
const answerPing = ($: any, w: any) => turn($, w, PING_TEXT)

test('pings 55 minutes after the last request', async ($, on) => {
  const w = await session($, on)
  await w.clock.advance(54 * MIN)
  expect(pings(w).length).toBe(0)
  await w.clock.advance(1 * MIN)
  expect(pings(w).length).toBe(1)
  expect(pings(w)[0]?.text).toBe(PING_TEXT)
})

test('pings again after a ping turn and stops 3 hours after the last real work', async ($, on) => {
  const w = await session($, on)
  for (let i = 0; i < 5; i++) {
    await w.clock.advance(55 * MIN)
    if (pings(w).length > i) await answerPing($, w)
  }
  // Pings at +55, +110 and +165 min after the real turn; the next would be at +220, past 3 hours.
  expect(pings(w).length).toBe(3)
})

// mock.clock fires every tick on the way, unlike a sleeping Mac, so the late tick is simulated by a session
// whose last request is already 8 hours old; model.test.ts covers shouldPing past 59 minutes.
test('no ping once the cache is past its hour', async ($, on) => {
  const w = world(on, { now: T0 + 8 * 60 * MIN, transcript: fixtures.oneHour })
  await start($)
  await w.clock.advance(2 * MIN)
  expect(pings(w).length).toBe(0)
})

test('no ping while a turn runs', async ($, on) => {
  const w = await session($, on)
  await $.turn.start({ text: 'long task', turnId: 'long' })
  await w.clock.advance(56 * MIN)
  expect(pings(w).length).toBe(0)
})

test('no ping for a 5m session', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work', { usage: USAGE_5M })
  await w.clock.advance(56 * MIN)
  expect(pings(w).length).toBe(0)
})

test('a real turn moves the 3-hour window, a ping turn does not', async ($, on) => {
  const w = await session($, on)
  await w.clock.advance(55 * MIN)
  await answerPing($, w)
  await w.clock.advance(30 * MIN)
  await turn($, w, 'more real work')
  for (let i = 0; i < 4; i++) {
    await w.clock.advance(55 * MIN)
    const before = pings(w).length
    if (before) await answerPing($, w)
  }
  // 1 ping before the second real turn, then 3 more within 3 hours of it.
  expect(pings(w).length).toBe(4)
})

test('subagent requests do not delay the ping', async ($, on) => {
  const w = await session($, on)
  await w.clock.advance(50 * MIN)
  await turn($, w, 'sub task', { agentId: 'a1' })
  await w.clock.advance(5 * MIN)
  expect(pings(w).length).toBe(1)
})

test('only one ping while it is pending', async ($, on) => {
  const w = await session($, on)
  await w.clock.advance(57 * MIN)
  expect(pings(w).length).toBe(1)
})

test('no ping into the conversation that /resume brought in', async ($, on) => {
  const w = await session($, on)
  await w.clock.advance(50 * MIN)
  await $.session.end({ reason: 'resume', sessionId: 's1' } as any)
  w.files.set('/home/u/.claude/projects/p/s1.jsonl', fixtures.fresh)
  await w.clock.advance(6 * MIN)
  expect(pings(w).length).toBe(0)
})
