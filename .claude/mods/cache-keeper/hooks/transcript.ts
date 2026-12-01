// Reads a session's transcript from the end, a window at a time, and never writes it.
import { type Ttl, lastMainRequest } from './model'

const WINDOW = 256 * 1024

export async function readLastMainRequest($: any, path: string): Promise<{ at: number; ttl: Ttl; context: number } | null> {
  if (!path) return null
  const { size } = await $.fs.stat(path)
  let end = size
  let carry = ''
  while (end > 0) {
    const offset = Math.max(0, end - WINDOW)
    const text: string = await $.fs.read(path, { offset, length: end - offset })
    // The window's first line may be cut; it is read whole with the next window back.
    const cut = offset > 0 ? text.indexOf('\n') : -1
    const hit = lastMainRequest(text.slice(cut + 1) + carry)
    if (hit) return hit
    carry = cut >= 0 ? text.slice(0, cut + 1) + carry : ''
    end = offset
  }
  return carry ? lastMainRequest(carry) : null
}
