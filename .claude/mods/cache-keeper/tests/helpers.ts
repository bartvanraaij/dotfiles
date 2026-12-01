// The world beneath cache-keeper in tests: a clock, an environment, a transcript, a filesystem in memory and the user.
import { mock } from 'claude-code/testing'

export const TRANSCRIPT = '/home/u/.claude/projects/p/s1.jsonl'
export const HOME = '/home/u'

export type World = {
  clock: ReturnType<typeof mock.clock>
  files: Map<string, string>
  asked: string[]
  answer: { next: string | Error }
  submitted: { text: string; origin: string }[]
  removed: string[]
  usage: Record<string, unknown> | null
}

export function world(on: any, opts: { now: number; transcript: string; env?: Record<string, string> }): World {
  const clock = mock.clock(on, { now: opts.now })
  mock.env(on, { HOME, ...(opts.env ?? {}) })
  const files = new Map<string, string>([[TRANSCRIPT, opts.transcript]])
  const w: World = { clock, files, asked: [], answer: { next: 'Send anyway' }, submitted: [], removed: [], usage: null }

  on('session.info', () => ({ value: { transcriptPath: TRANSCRIPT } }))
  on('session.id', () => ({ value: 's1' }))
  on('ui.log', () => ({ value: undefined }))
  on('session.start', ($: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', ($: any, e: any) => ({ sessionId: e.sessionId }))
  on('fs.stat', ($: any, e: any) => {
    const text = files.get(e.path)
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: { kind: 'file', size: text.length, mtimeMs: 0, isLink: false } }
  })
  on('fs.read', ($: any, e: any) => {
    const text = files.get(e.path)
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    const offset = e.offset ?? 0
    return { value: text.slice(offset, e.length === undefined ? undefined : offset + e.length) }
  })
  on('fs.exists', ($: any, e: any) => ({ value: files.has(e.path) || [...files.keys()].some((p) => p.startsWith(e.path + '/')) }))
  on('fs.write', ($: any, e: any) => {
    files.set(e.path, e.text)
    return { value: undefined }
  })
  on('fs.list', ($: any, e: any) => {
    const prefix = e.path.endsWith('/') ? e.path : e.path + '/'
    const names = new Set<string>()
    for (const p of files.keys()) if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split('/')[0] ?? '')
    return { value: [...names].map((name) => ({ name, kind: files.has(prefix + name) ? 'file' : 'dir', size: 0, mtimeMs: 0, isLink: false })) }
  })
  on('process.run', ($: any, e: any) => {
    if (e.argv[0] === 'rm') {
      const target = e.argv[e.argv.length - 1]
      w.removed.push(target)
      for (const p of [...files.keys()]) if (p === target || p.startsWith(target + '/')) files.delete(p)
    }
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('tool.call', { tool: 'AskUserQuestion' }, ($: any, e: any) => {
    w.asked.push(e.questions[0].question)
    const a = w.answer.next
    if (a instanceof Error) throw a
    return { result: { answers: { [e.questions[0].question]: a } } }
  })
  on('prompt.submit', ($: any, e: any) => {
    w.submitted.push({ text: e.text, origin: e.origin?.kind })
    return { text: e.text }
  })
  on('turn.start', ($: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', ($: any, e: any) => ({ text: e.answer }))
  on('turn.step', async function* ($: any, e: any) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: w.usage }
  })
  return w
}

export const USAGE_1H = {
  input_tokens: 2, output_tokens: 10, cache_read_input_tokens: 450_000, cache_creation_input_tokens: 100,
  ephemeral_1h_input_tokens: 100, ephemeral_5m_input_tokens: 0, model: 'claude-opus-5-5',
}
export const USAGE_5M = { ...USAGE_1H, ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 100 }

let turns = 0

// One turn of the main conversation (or of a subagent, with `agentId`): start, one request, complete.
export async function turn($: any, w: World, text: string, opts: { usage?: Record<string, unknown>; agentId?: string } = {}) {
  const turnId = `turn-${++turns}`
  const agent = opts.agentId ? { agentId: opts.agentId } : {}
  await $.turn.start({ text, turnId, ...agent })
  w.usage = opts.usage ?? USAGE_1H
  for await (const _ of $.turn.step({ turnId, index: 0, model: 'claude-opus-5-5', messageCount: 3, ...agent })) {
  }
  await $.turn.complete({ turnId, answer: 'ok', durationMs: 1000, isAborted: false, reason: 'answer', usage: w.usage, ...agent })
}

export const pings = (w: World) => w.submitted.filter((s) => s.origin === 'plugin')

export const start = ($: any) => $.session.start({ cwd: '/home/u/p', surface: 'terminal', isInteractive: true })

export const typed = ($: any, text = 'hello', extra: Record<string, unknown> = {}) =>
  $.prompt.submit({ text, origin: { kind: 'composer' }, wait: false, ...extra })
