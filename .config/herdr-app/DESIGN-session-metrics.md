# Session metrics in Herdr: design

Date: 2026-12-01. Status: built.

## Intent

The pane header chip shows "222k · 22%": context tokens and the share of the full 1M window. Sessions auto-compact at 400k (`"autoCompactWindow": 400000` in `~/.claude/settings.json`), so 22% is really 55% of the way to compaction. The Usage panel colors context green, yellow and red at 50% and 75% of the full window, so every bar stays green until the session compacts. The cache glyphs sit next to the context numbers and read as "the context is cold".

This change measures context against the compaction point, keeps context and cache apart, and shows the cache only when it is cold.

## Goals

1. Context fill is measured against the compaction point, in the pane header and in the Usage panel.
2. A cold cache is visible in the pane header and in the Usage panel, apart from the context numbers.
3. Few numbers on screen. Details are in tooltips.

## Non-goals

1. Showing how long a cache stays warm while pings keep it warm. That is the normal state and shows nothing.
2. Cache or context marks in the sidebar (`my-spaces`).
3. Changes to cache-keeper or to the "Cache, last 5 hours" section.

## Anti-goals

1. A cache mark next to the context numbers.
2. Blue for the cache: it reads as Herdr's done color.
3. Text labels in the header or panel rows.

## Constraints

- Shipped mods stay untouched; changes go into the clones `my-pane` and the own mod `claude-usage`. A mod can't import from another mod's folder, so shared code is copied.
- The 5-hour cache (`~/.cache/claude-usage`) format stays as it is for tmux.
- Every changed mod passes `herdr-app check`; `herdr-app status` shows no errors. The user checks the look.

## Approaches

Where the mods learn the compaction point:

- A. `statusline.sh` writes it into the context cache (chosen). One rule in one place; right for a 200k window too.
- B. Each mod reads `~/.claude/settings.json`. The same rule in two mods, and Herdr mods depend on Claude Code's config file.
- C. 400k hard-coded in both mods. Wrong for a 200k session or a changed setting.

## Design

### Compaction point (`~/.claude/statusline.sh`)

The context cache `~/.cache/claude-context/<terminal>` gets a field `compactAt`, the token count where Claude Code compacts. The auto-compact window is the model's `autoCompactWindow` under `modelSettings` in `~/.claude/settings.json`, else the top-level `autoCompactWindow`, else `auto`: 400K on a 1M window (Claude Code's tuning for current 1M models), else the full window; capped at the window. Compaction runs 33K before the end of that window, so `compactAt` is the window minus 33K (367K for Opus 5.5 on auto). The status line input doesn't report the window, so a raised `auto` window (a resumed session already past 400K, a very large system prompt) isn't seen. JSON becomes `{used, tokens, size, compactAt, model}`.

Mods use `size` when `compactAt` is missing (a cache written before this change).

### Context levels

Fill is `tokens / compactAt`. Bars are gray, and yellow from 90%: the last stretch, time to finish up or hand off before compaction drops detail. No green and no red: nothing breaks at compaction (the user's call after the first build). In the panel the percentage is in the foreground color, and yellow from 90% in dark mode.

### Pane header (`mods/my-pane`)

- Chip at the right: tokens ("222k") and a 36px bar, full at `compactAt`, gray, yellow from 90%. No percentage.
- Chip tooltip: `222k of 400k until compaction (55%) · 1M window · Opus 5.5`.
- Cold: a filled triangle in the theme's yellow (`ansi3`) with a dark "!", like ⚠️, about 11px, on the bottom-right corner of the program icon, ringed in the header background so it stands free of the orange icon. Only when the cache is cold.
- Triangle tooltip: `Cache cold for 1h10m · the next prompt writes 222k again (≈ 444k)`. The cost is the context tokens × 2 for a 1-hour cache, × 1.25 for a 5-minute cache.
- Warm, working, or no cache-keeper state: no cache mark.

### Usage panel (`mods/claude-usage`)

- Context rows: the bar full at `compactAt`, the percentage of `compactAt`, tokens at the right, gray, yellow from 90%.
- Row tooltip: as the chip's.
- Cold: the triangle at the right end of the title line, where the snowflake is now, with the same tooltip as in the header. Nothing while warm.
- More white space between Claude session rows than now.
- Limits and "Cache, last 5 hours" stay as they are.

### Cache state

Cold is `now >= lastRequestAt + ttl` while the session is not working and not `busy`. Soon is the hour after the last ping: still warm, and no ping left (`keepWarmUntil` null, or `lastRequestAt` + 55 minutes ≥ `keepWarmUntil`). Soon shows a round yellow badge with a dark clock, in the same places as the triangle, with `Keep-alive stopped · cache cold in 20m (16:40)` on hover (the user's call after the first build). The crossed flame and the snowflake go away.

### Docs

`herdr-app/AGENTS.local.md` (readers), `~/.config/CLAUDE.md` (Herdr section and the context cache fields), and the Herdr table in `~/.claude/mods/cache-keeper/DESIGN.md` describe the triangle and `compactAt`.

## Builder's calls

- The clock and the triangle are three stacked monochrome SVGs each per mod (ring in the background color, shape in `#e8a90e`, mark in `#1f2328`), drawn by `cacheBadge()` in each mod's `cache.js`. The panel draws them without the ring. The theme's `ansi3` drew brown in light mode, so the yellow is fixed.
- The warn level uses the same `#e8a90e` for bars; warn text in light mode is the foreground, as that yellow is too light to read there.
- Panel rows: vertical padding 6 (was 2), 8 between work sessions (was 6).
- `ICE` stays in `claude-usage/cache.js` for the cold rebuild count in "Cache, last 5 hours"; `flame-off.svg` and `snowflake.svg` are gone.
