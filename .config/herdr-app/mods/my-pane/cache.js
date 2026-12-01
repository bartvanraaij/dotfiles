// A copy of claude-usage/cache.js without the ledger (a mod can't import from another mod's folder).
// Prompt cache state and cost as cache-keeper (~/.claude/mods/cache-keeper, DESIGN.md "Files for Herdr")
// records them: a state file per Herdr terminal and a ledger per session per day.
import { home, readTextFile } from "herdr";

const BASE = () => `${home()}/.cache/claude-cache`;
const TTL_SEC = { "1h": 3600, "5m": 300 };
// Price of each token kind relative to base input (Opus 5.5, Sonnet 5.5), as in cache-keeper's model.ts.
export const FACTOR = { read: 0.05, write1h: 2, write5m: 1.25, input: 1, output: 5 };

export async function readCacheState(address) {
  const text = await readTextFile(`${BASE()}/state/${address}.json`).catch(() => null);
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

const pad = (n) => String(n).padStart(2, "0");
const clock = (sec) => { const d = new Date(sec * 1000); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function durationText(sec) {
  const m = Math.max(0, Math.floor(sec / 60)), h = Math.floor(m / 60);
  return h ? `${h}h${m % 60}m` : `${m}m`;
}

// What a Claude session's cache is doing, or null while it works, while pings keep it warm (the normal state),
// or without cache-keeper's state. level: "cooling" (no pings, the cache is still there) or "cold"; tip: the hover text.
export function cacheLabel(state, status, nowSec) {
  if (!state || status === "working" || state.busy || !state.lastRequestAt || !TTL_SEC[state.ttl]) return null;
  const expires = state.lastRequestAt + TTL_SEC[state.ttl];
  // Expired is cold whatever the keep-alive meant to do: a sleeping Mac sends no pings.
  if (nowSec >= expires) return { level: "cold", tip: `Cache cold for ${durationText(nowSec - expires)}` };
  if (state.keepWarmUntil && nowSec < state.keepWarmUntil) return null;
  return state.keepWarmUntil
    ? { level: "cooling", tip: `Keep-alive stopped, cache cold at ${clock(expires)}` }
    : { level: "cooling", tip: `Cache cold in ${durationText(expires - nowSec)}` };
}

// The glyph for each level, in mods/<mod>/; only cold has a color of its own.
export const CACHE_ICON = { cooling: "flame-off", cold: "snowflake" };
export const ICE = "#5fb3d9";
