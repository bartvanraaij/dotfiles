// A copy of the context part of claude-usage/usage.js (a mod can't import from another mod's folder).
// Context fill is measured against the compaction point (`compactAt` from ~/.claude/statusline.sh), where
// Claude Code compacts by itself; caches written before that field fall back to the window size.
import { home, readTextFile } from "herdr";
import { tokensText } from "./cache.js";

// The yellow of ⚠️, as the limit bars use it in claude-usage (the theme's ansi yellow draws brown in light mode).
const WARN = "#e8a90e";
// Context bars stay gray until the last stretch before compaction, then turn yellow: time to finish up or hand off.
// Nothing breaks at compaction, so context has no red.
const CONTEXT_WARN = 90;
export const contextColor = (pct, t) => (pct != null && pct >= CONTEXT_WARN ? WARN : t.dim);

// {used, tokens, size, compactAt, model} for a Herdr terminal address, or null.
export async function readContext(address) {
  const text = await readTextFile(`${home()}/.cache/claude-context/${address}`).catch(() => null);
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

export const compactLimit = (c) => c?.compactAt ?? c?.size ?? null;
export function contextPct(c) {
  const limit = compactLimit(c);
  return c?.tokens != null && limit ? Math.round((100 * c.tokens) / limit) : null;
}
// `222k of 400k until compaction (55%) · 1M window · Opus 5.5`, the hover text of a context bar.
export function contextTip(c) {
  const limit = compactLimit(c), pct = contextPct(c);
  if (pct == null) return c?.model ?? "";
  const window = c.size && c.size !== limit ? `${tokensText(c.size)} window` : null;
  return [`${tokensText(c.tokens)} of ${tokensText(limit)} until compaction (${pct}%)`, window, c.model].filter(Boolean).join(" · ");
}
