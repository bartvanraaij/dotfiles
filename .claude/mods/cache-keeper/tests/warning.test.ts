import { expect, test } from 'claude-code/testing'
import { DROP_REASON } from '../hooks/model'
import { T0, fixtures } from './fixtures'
import { start, typed, world } from './helpers'

const MIN = 60_000
const passed = (r: any) => r.drop === undefined

test('cold session asks once and Cancel drops', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  w.answer.next = 'Cancel'
  await start($)
  const r = await typed($)
  expect(r).toEqual({ drop: DROP_REASON })
  expect(w.asked.length).toBe(1)
  expect(w.asked[0]).toContain('Cache cold for 1h10m (last request 2h10m ago)')
})

test('a retry after Cancel asks again', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  w.answer.next = 'Cancel'
  await start($)
  await typed($)
  await w.clock.advance(1 * MIN)
  w.answer.next = 'Cancel'
  expect(passed(await typed($))).toBe(false)
  expect(w.asked.length).toBe(2)
})

test('Send anyway passes', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(1)
})

test('dismissed dialog drops and a retry asks again', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  w.answer.next = new Error('dismissed')
  await start($)
  expect(await typed($)).toEqual({ drop: DROP_REASON })
  await w.clock.advance(1 * MIN)
  w.answer.next = 'Cancel'
  expect(passed(await typed($))).toBe(false)
  expect(w.asked.length).toBe(2)
})

test('warm session passes', async ($, on) => {
  const w = world(on, { now: T0 + 30 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('slash command passes when cold', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(passed(await typed($, '/model', { command: { name: 'model', args: '' } }))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('new session passes', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.fresh })
  await start($)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('other origins pass when cold', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  for (const kind of ['peer', 'task-notification', 'scheduled-trigger', 'bridge']) {
    expect(passed(await $.prompt.submit({ text: 'x', origin: { kind }, wait: false } as any))).toBe(true)
  }
  expect(w.asked.length).toBe(0)
})

test('hc send text passes when cold', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(passed(await typed($, '<hc from="t1w">hello</hc>'))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('resumed cold session asks', async ($, on) => {
  const w = world(on, { now: T0 + 5 * 60 * MIN, transcript: fixtures.oneHour })
  w.answer.next = 'Cancel'
  await start($)
  expect(await typed($)).toEqual({ drop: DROP_REASON })
})

test('5m session cold asks with the 5m price', async ($, on) => {
  const w = world(on, { now: T0 + 10 * MIN, transcript: fixtures.fiveMin })
  w.answer.next = 'Cancel'
  await start($)
  expect(await typed($)).toEqual({ drop: DROP_REASON })
  expect(w.asked[0]).toContain('at 1.25× input')
})

test('prompt during a running turn passes', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  expect(passed(await typed($, 'more', { turnId: 'x' }))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('clear resets the session', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  w.files.set('/home/u/.claude/projects/p/s1.jsonl', fixtures.fresh)
  await start($)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('a big last line still finds the last request', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.bigTail })
  w.answer.next = 'Cancel'
  await start($)
  expect(await typed($)).toEqual({ drop: DROP_REASON })
})

test('an unreadable transcript leaves prompts passing', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  w.files.clear()
  await start($)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('a prompt after /clear is not asked about', async ($, on) => {
  const w = world(on, { now: T0 + 130 * MIN, transcript: fixtures.oneHour })
  await start($)
  await $.session.end({ reason: 'clear', sessionId: 's1' } as any)
  w.files.set('/home/u/.claude/projects/p/s1.jsonl', fixtures.fresh)
  expect(passed(await typed($))).toBe(true)
  expect(w.asked.length).toBe(0)
})

test('a prompt after /resume of a cold session is asked about', async ($, on) => {
  const w = world(on, { now: T0 + 30 * MIN, transcript: fixtures.fresh })
  w.answer.next = 'Cancel'
  await start($)
  await w.clock.advance(100 * MIN)
  await $.session.end({ reason: 'resume', sessionId: 's1' } as any)
  w.files.set('/home/u/.claude/projects/p/s1.jsonl', fixtures.oneHour)
  expect(await typed($)).toEqual({ drop: DROP_REASON })
})
