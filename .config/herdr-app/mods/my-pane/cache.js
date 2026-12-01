// A copy of claude-usage/cache.js without the ledger (a mod can't import from another mod's folder).
// Prompt cache state and cost as cache-keeper (~/.claude/mods/cache-keeper, DESIGN.md "Files for Herdr")
// records them: a state file per Herdr terminal and a ledger per session per day.
import { div, svg } from "gpui-kit";
import { home, readTextFile } from "herdr";

export const tokensText = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

const BASE = () => `${home()}/.cache/claude-cache`;
const TTL_SEC = { "1h": 3600, "5m": 300 };
// Price of each token kind relative to base input (Opus 5.5, Sonnet 5.5), as in cache-keeper's model.ts.
export const FACTOR = { read: 0.05, write1h: 2, write5m: 1.25, input: 1, output: 5 };

export async function readCacheState(address) {
  const text = await readTextFile(`${BASE()}/state/${address}.json`).catch(() => null);
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

const pad = (n) => String(n).padStart(2, "0");
export function durationText(sec) {
  const m = Math.max(0, Math.floor(sec / 60)), h = Math.floor(m / 60);
  return h ? `${h}h${m % 60}m` : `${m}m`;
}

// A cold cache rewrites the whole context at the cache write price.
const WRITE = { "1h": FACTOR.write1h, "5m": FACTOR.write5m };
// cache-keeper pings 55 minutes after the last request, while that is before keepWarmUntil.
const PING_AFTER = 55 * 60;

const clock = (sec) => { const d = new Date(sec * 1000); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// What a Claude session's cache needs you to know, or null while it works, while pings keep it warm, or without
// cache-keeper's state. kind: "soon" (no more pings, the cache is still there) or "cold"; tip: the hover text.
export function cacheMark(state, status, tokens, nowSec) {
  if (!state || status === "working" || state.busy || !state.lastRequestAt || !TTL_SEC[state.ttl]) return null;
  const expires = state.lastRequestAt + TTL_SEC[state.ttl];
  // Expired is cold whatever the keep-alive meant to do: a sleeping Mac sends no pings.
  if (nowSec >= expires) {
    const size = tokens ?? state.context;
    const cost = size ? ` · the next prompt writes ${tokensText(size)} again (≈ ${tokensText(Math.round(size * WRITE[state.ttl]))})` : "";
    return { kind: "cold", tip: `Cache cold for ${durationText(nowSec - expires)}${cost}` };
  }
  if (state.keepWarmUntil && state.lastRequestAt + PING_AFTER < state.keepWarmUntil) return null;
  return { kind: "soon", tip: `Keep-alive stopped · cache cold in ${durationText(expires - nowSec)} (${clock(expires)})` };
}

// The cache mark in the yellow of ⚠️, the same in light and dark mode (the theme's ansi yellow draws brown in light
// mode): a clock while it goes cold soon, a triangle with a dark "!" once cold. `ring` draws a border in that color
// around it, so it stands free of what it sits on.
export const YELLOW = "#e8a90e";
const MARK = "#1f2328";
const LAYERS = { soon: ["clock-ring", "clock", "clock-hands"], cold: ["warning-ring", "warning", "warning-mark"] };
export function cacheBadge(mod, kind, size, ring) {
  const [border, shape, mark] = LAYERS[kind];
  const layer = (name, color) => svg(`mods/${mod}/${name}.svg`).absolute().top(0).left(0).size(size).text_color(color);
  return div().relative().size(size).flex_none()
    .when(Boolean(ring), (el) => el.child(layer(border, ring)))
    .child(layer(shape, YELLOW))
    .child(layer(mark, MARK));
}
