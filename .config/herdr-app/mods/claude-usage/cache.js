// Prompt cache state and cost as cache-keeper (~/.claude/mods/cache-keeper, DESIGN.md "Files for Herdr")
// records them: a state file per Herdr terminal and a ledger per session per day.
import { div, svg } from "gpui-kit";
import { home, readTextFile } from "herdr";
import * as fs from "fs/promises";
import { tokensText } from "./usage.js";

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

// The color of the cold rebuild count in "Cache, last 5 hours".
export const ICE = "#5fb3d9";

const dayOf = (sec) => { const d = new Date(sec * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// Totals of the ledger lines since `sinceSec`: cold rebuilds and pings, in tokens and input-token equivalents.
export async function readWindowTotals(sinceSec, nowSec) {
  const days = [...new Set([dayOf(sinceSec), dayOf(nowSec)])];
  const totals = { cold: { count: 0, tokens: 0, eq: 0 }, ping: { count: 0, eq: 0 } };
  for (const day of days) {
    const dir = `${BASE()}/ledger/${day}`;
    const names = await fs.readdir(dir).catch(() => []);
    for (const name of names.filter((n) => n.endsWith(".jsonl"))) {
      const text = await readTextFile(`${dir}/${name}`).catch(() => "");
      for (const line of (text ?? "").split("\n")) {
        let l;
        try { l = line ? JSON.parse(line) : null; } catch { l = null; }
        if (!l || !(l.t >= sinceSec)) continue;
        const read = (l.read ?? 0) * FACTOR.read, w1 = (l.write1h ?? 0) * FACTOR.write1h, w5 = (l.write5m ?? 0) * FACTOR.write5m;
        const input = (l.input ?? 0) * FACTOR.input, output = (l.output ?? 0) * FACTOR.output;
        const eq = read + w1 + w5 + input + output;
        if (l.kind === "cold") { totals.cold.count++; totals.cold.tokens += (l.write1h ?? 0) + (l.write5m ?? 0); totals.cold.eq += eq; }
        if (l.kind === "ping") { totals.ping.count++; totals.ping.eq += eq; }
      }
    }
  }
  return totals;
}
