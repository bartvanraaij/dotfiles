// Throwaway transcripts in the shape Claude Code writes them, one JSON object per line.

export const T0 = Date.parse('2026-11-27T10:00:00.000Z')

const usage1h = {
  input_tokens: 2,
  cache_read_input_tokens: 400_000,
  cache_creation_input_tokens: 52_000,
  output_tokens: 300,
  cache_creation: { ephemeral_1h_input_tokens: 52_000, ephemeral_5m_input_tokens: 0 },
}
const usage5m = {
  input_tokens: 2,
  cache_read_input_tokens: 100_000,
  cache_creation_input_tokens: 20_000,
  output_tokens: 300,
  cache_creation: { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 20_000 },
}

const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString()
const user = (minutes: number, content: string) =>
  JSON.stringify({ type: 'user', isSidechain: false, timestamp: at(minutes), message: { role: 'user', content } })
const assistant = (minutes: number, ttl: '1h' | '5m', sidechain = false) =>
  JSON.stringify({
    type: 'assistant',
    isSidechain: sidechain,
    timestamp: at(minutes),
    promptCacheRequested: ttl,
    message: { role: 'assistant', content: 'x', usage: ttl === '1h' ? usage1h : usage5m },
  })
const lines = (...l: string[]) => l.join('\n') + '\n'

// The last main request is at T0 in every fixture but `fresh`.
export const fixtures = {
  oneHour: lines(user(-1, 'hi'), assistant(0, '1h'), JSON.stringify({ type: 'system', subtype: 'turn_duration', timestamp: at(0) })),
  fiveMin: lines(user(-1, 'hi'), assistant(0, '5m')),
  fresh: lines(JSON.stringify({ type: 'summary', summary: 'x' }), user(0, 'hi')),
  sidechainLast: lines(user(-1, 'hi'), assistant(0, '1h'), assistant(30, '5m', true)),
  bigTail: lines(user(-1, 'hi'), assistant(0, '1h'), user(1, 'y'.repeat(320_000))),
}

// The context of the 1h fixture's last request: input + cache read + cache write.
export const CONTEXT_1H = 452_002
export const CONTEXT_5M = 120_002
