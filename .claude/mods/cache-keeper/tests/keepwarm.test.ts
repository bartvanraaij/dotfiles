import { expect, test } from 'claude-code/testing'
import { PING_TEXT } from '../hooks/model'
import { T0, fixtures } from './fixtures'
import { HOME, USAGE_5M, start, turn, world } from './helpers'

const MIN = 60_000
const PATH = `${HOME}/.cache/cache-keeper/s1`
const sec = (ms: number) => String(Math.round(ms / 1000))

test('a real turn writes the time 3 hours after it', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await w.clock.advance(1 * MIN)
  await turn($, w, 'real work')
  expect(w.files.get(PATH)).toBe(sec(T0 + 1 * MIN + 3 * 60 * MIN) + '\n')
})

test('a ping turn leaves the time as it is', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work')
  const before = w.files.get(PATH)
  await w.clock.advance(55 * MIN)
  await turn($, w, PING_TEXT)
  expect(w.files.get(PATH)).toBe(before)
})

test('a resumed session writes the time from its transcript', async ($, on) => {
  const w = world(on, { now: T0 + 10 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(w.files.get(PATH)).toBe(sec(T0 + 3 * 60 * MIN) + '\n')
})

test('a 5m session writes no time', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work', { usage: USAGE_5M })
  expect(w.files.get(PATH)).toBe('\n')
})

test('the file goes when the session ends', async ($, on) => {
  const w = world(on, { now: T0, transcript: fixtures.fresh })
  await start($)
  await turn($, w, 'real work')
  await $.session.end({ reason: 'exit', sessionId: 's1' } as any)
  expect(w.files.has(PATH)).toBe(false)
})
