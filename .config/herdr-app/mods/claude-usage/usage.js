// Claude Code usage as ~/.claude/statusline.sh records it: plan limits per account, context per terminal.
import { home, readTextFile } from "herdr";

// warn/crit: the used percentage where "getting tight" and "critical" start.
// The 5-hour critical threshold matches the red in ~/.config/tmux/claude-usage.sh.
export const LIMITS = {
  five: { title: "5 hours", file: ".cache/claude-usage", seconds: 5 * 3600, warn: 70, crit: 90 },
  week: { title: "Week", file: ".cache/claude-usage-7d", seconds: 7 * 24 * 3600, warn: 70, crit: 90 },
};
// Context fill is measured against the compaction point (`compactAt` from statusline.sh), where Claude Code
// compacts by itself; caches written before that field fall back to the window size.
// Context bars stay gray until the last stretch before compaction, then turn yellow: time to finish up or hand off.
// Nothing breaks at compaction, so context has no red.
const CONTEXT_WARN = 90;
export const contextColor = (pct, t) => (pct != null && pct >= CONTEXT_WARN ? WARN : t.dim);
export const contextText = (pct, t, dark) => (pct == null ? t.dim : pct >= CONTEXT_WARN && dark ? WARN : t.foreground);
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

export const level = (pct, { warn, crit }) => (pct >= crit ? "crit" : pct >= warn ? "warn" : "good");
// Warn is the yellow of ⚠️ (the theme's ansi yellow draws brown in light mode). Text in that yellow is too light
// to read on a light background, so warn text there is the foreground.
const WARN = "#e8a90e";
export const levelColor = (lvl, t) => ({ good: t.ansi2, warn: WARN, crit: t.ansi1 })[lvl];
export const levelText = (lvl, t, dark) => (lvl === "warn" && !dark ? t.foreground : levelColor(lvl, t));

// "<used_percentage> <resets_at>", or null when missing or when the window has reset since.
export async function readLimit(name) {
  const text = await readTextFile(`${home()}/${LIMITS[name].file}`).catch(() => null);
  const [pct, reset] = (text ?? "").trim().split(/\s+/).map(Number);
  if (!Number.isFinite(pct) || !Number.isFinite(reset) || reset * 1000 <= Date.now()) return null;
  return { pct: Math.round(pct), reset };
}

// {used, tokens, size, compactAt, model} for a Herdr terminal address, or null.
export async function readContext(address) {
  const text = await readTextFile(`${home()}/.cache/claude-context/${address}`).catch(() => null);
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

export function untilText(reset) {
  const left = Math.max(0, Math.floor(reset - Date.now() / 1000));
  const d = Math.floor(left / 86400), h = Math.floor((left % 86400) / 3600), m = Math.floor((left % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h${m}m` : `${m}m`;
}

export function resetText(reset) {
  const at = new Date(reset * 1000), today = new Date().toDateString() === at.toDateString();
  const time = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  return today ? time : `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getDay()]} ${time}`;
}

export const tokensText = (n) =>
  n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);

// The ✻ logo: Claude orange, red from the 5-hour critical threshold. Same colors as ~/.config/tmux/claude-usage.sh.
export function logoColor(five, dark) {
  const crit = five && five.pct >= LIMITS.five.crit;
  return dark ? (crit ? "#f85149" : "#d97757") : (crit ? "#cf222e" : "#c15f3c");
}
