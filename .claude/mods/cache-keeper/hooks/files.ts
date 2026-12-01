// Files the Herdr mods read, under ~/.cache/claude-cache. Each file has one writer, its own session,
// and is written whole: `$.fs` has no append or rename.
import { KEEP_WARM_MS, type SessionState } from './model'

export type LedgerKind = 'ping' | 'cold' | 'subagent' | 'normal'
export type LedgerLine = {
  t: number
  session: string
  kind: LedgerKind
  read: number
  write1h: number
  write5m: number
  input: number
  output: number
  model: string
}

const KEEP_DAYS = 7
const sec = (ms: number | null) => (ms === null ? null : Math.round(ms / 1000))
const pad = (n: number) => String(n).padStart(2, '0')

// The local date of a time, as the ledger's folder name.
export function dayOf(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const baseDir = (home: string) => `${home}/.cache/claude-cache`
export const statePath = (home: string, terminal: string) => `${baseDir(home)}/state/${terminal}.json`

export async function writeState($: any, home: string, terminal: string, session: string, s: SessionState): Promise<void> {
  const lastWorkAt = sec(s.lastWorkAt)
  await $.fs.write(
    statePath(home, terminal),
    JSON.stringify({
      session,
      ttl: s.ttl,
      context: s.context,
      lastRequestAt: sec(s.lastRequestAt),
      lastWorkAt,
      keepWarmUntil: s.ttl === '1h' && lastWorkAt !== null ? lastWorkAt + KEEP_WARM_MS / 1000 : null,
      lastTurnPing: s.lastTurnPing,
      busy: s.busy,
    }),
  )
}

export async function removeState($: any, home: string, terminal: string): Promise<void> {
  await $.process.run(['rm', '-f', statePath(home, terminal)])
}

// This session's ledger lines for one day, kept in memory and loaded from its own file on first use.
let day: { name: string; lines: string[] } | null = null

export function resetLedger() {
  day = null
}

export async function appendLedger($: any, home: string, line: LedgerLine): Promise<void> {
  const name = dayOf(line.t * 1000)
  const path = `${baseDir(home)}/ledger/${name}/${line.session}.jsonl`
  if (day?.name !== name) {
    const earlier: string = (await $.fs.exists(path)) ? await $.fs.read(path) : ''
    day = { name, lines: earlier.split('\n').filter(Boolean) }
  }
  day.lines.push(JSON.stringify(line))
  await $.fs.write(path, day.lines.join('\n') + '\n')
}

export async function pruneLedger($: any, home: string, now: number): Promise<void> {
  const dir = `${baseDir(home)}/ledger`
  if (!(await $.fs.exists(dir))) return
  const oldest = dayOf(now - KEEP_DAYS * 86_400_000)
  for (const entry of await $.fs.list(dir)) {
    if (entry.kind === 'dir' && /^\d{4}-\d\d-\d\d$/.test(entry.name) && entry.name < oldest) {
      await $.process.run(['rm', '-rf', `${dir}/${entry.name}`])
    }
  }
}
