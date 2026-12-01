// A copy of the context part of claude-usage/usage.js (a mod can't import from another mod's folder).
// Context fill is measured against the compaction point (`compactAt` from ~/.claude/statusline.sh), where
// Claude Code compacts by itself; caches written before that field fall back to the window size.
import { home, readTextFile } from "herdr";
import { tokensText } from "./cache.js";

export const CONTEXT = { warn: 50, crit: 75 };
export const level = (pct, { warn, crit }) => (pct >= crit ? "crit" : pct >= warn ? "warn" : "good");
// Warn is the yellow of ⚠️ (the theme's ansi yellow draws brown in light mode). Text in that yellow is too light
// to read on a light background, so warn text there is the foreground.
const WARN = "#e8a90e";
export const levelColor = (lvl, t) => ({ good: t.ansi2, warn: WARN, crit: t.ansi1 })[lvl];
export const levelText = (lvl, t, dark) => (lvl === "warn" && !dark ? t.foreground : levelColor(lvl, t));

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
