// Cache state of one session and the rules that decide warnings and pings. Pure: no `$`.

export type Ttl = '1h' | '5m'

// Times in milliseconds, from `$.clock.now()`.
export type SessionState = {
  ttl: Ttl | null
  context: number
  lastRequestAt: number | null
  lastWorkAt: number | null
  lastTurnPing: boolean
  busy: boolean
  pingPending: boolean
}

export const TTL_MS: Record<Ttl, number> = { '1h': 3_600_000, '5m': 300_000 }
export const PING_AFTER_MS = 55 * 60_000
export const PING_BEFORE_MS = 59 * 60_000
export const KEEP_WARM_MS = 3 * 3_600_000

export const PING_TEXT =
  'Keep-alive ping from cache-keeper to keep the prompt cache warm. Reply with only: ok. Do not run tools or continue other work.'
export const DROP_REASON = 'Not sent: the prompt cache is cold. Your prompt is still in the input box.'

// Price of each token kind relative to base input (Opus 5.5, Sonnet 5.5).
const FACTOR = { read: 0.05, write1h: 2, write5m: 1.25, input: 1, output: 5 }

export const emptyState = (): SessionState => ({
  ttl: null,
  context: 0,
  lastRequestAt: null,
  lastWorkAt: null,
  lastTurnPing: false,
  busy: false,
  pingPending: false,
})

export function isCold(s: SessionState, now: number): boolean {
  if (s.lastRequestAt === null || s.ttl === null) return false
  return now - s.lastRequestAt >= TTL_MS[s.ttl]
}

// A ping goes out shortly before a 1h cache expires, while the session last did real work less than 3 hours ago.
// Past PING_BEFORE_MS the cache is left to expire: the timer fired late (a sleeping Mac) and a ping might miss.
export function shouldPing(s: SessionState, now: number, pingAfter = PING_AFTER_MS): boolean {
  if (s.ttl !== '1h' || s.busy || s.pingPending || s.lastRequestAt === null || s.lastWorkAt === null) return false
  const idle = now - s.lastRequestAt
  return idle >= pingAfter && idle < PING_BEFORE_MS && now - s.lastWorkAt < KEEP_WARM_MS
}

export type Usage = { input_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }

export const contextOf = (u: Usage): number => u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens

export type Tokens = { read: number; write1h: number; write5m: number; input: number; output: number }

export const equivalents = (t: Tokens): number =>
  t.read * FACTOR.read + t.write1h * FACTOR.write1h + t.write5m * FACTOR.write5m + t.input * FACTOR.input + t.output * FACTOR.output

export function durationText(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const h = Math.floor(minutes / 60)
  return h ? `${h}h${minutes % 60}m` : `${minutes}m`
}

export const tokensText = (n: number): string =>
  n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)

export function warningQuestion(s: SessionState, now: number): string {
  const factor = s.ttl === '5m' ? FACTOR.write5m : FACTOR.write1h
  const idle = now - (s.lastRequestAt ?? now)
  return (
    `Cache cold for ${durationText(idle - TTL_MS[s.ttl ?? '1h'])} (last request ${durationText(idle)} ago). ` +
    `Sending rebuilds the ${tokensText(s.context)} context at ${factor}× input (about ${tokensText(s.context * factor)}). ` +
    '/clear or a fresh session from a handoff is far cheaper; /compact also reads the whole context. Send it anyway?'
  )
}

// The last main-conversation request in a piece of a transcript. The piece may start mid-line.
export function lastMainRequest(chunk: string): { at: number; ttl: Ttl; context: number } | null {
  const lines = chunk.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i] ?? ''
    if (!line.includes('"assistant"') || !line.includes('"usage"')) continue
    let row: any
    try {
      row = JSON.parse(line)
    } catch {
      continue
    }
    if (row?.type !== 'assistant' || row.isSidechain === true || !row.message?.usage) continue
    const at = Date.parse(row.timestamp)
    if (!Number.isFinite(at)) continue
    return { at, ttl: row.promptCacheRequested === '5m' ? '5m' : '1h', context: contextOf(row.message.usage) }
  }
  return null
}
