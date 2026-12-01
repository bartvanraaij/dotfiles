// A pane's header, for layouts that frame their panes:
//   { "tab": "active", "pane": { "header": { "content": { "mod": "my-pane" } } } }
// Shows the program's icon (the app's program table), the agent's name or
// the terminal's title, the folder, and the agent's status; buttons split, zoom and close
// this pane. Props from the app: { pane, terminal }. Click: focus the pane.
// A Claude session also gets a chip with its context size and fill and its prompt cache state, from
// ~/.claude/statusline.sh (context) and cache-keeper (cache); a keep-alive ping's done shows as idle (done.js).

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, layout, checking, readTextFile } from "herdr";
import { readCacheState, cacheLabel, CACHE_ICON, ICE } from "./cache.js";
import { nextUnseen, shownStatus } from "./done.js";

const isClaude = (p) => p.app === "claude-code" || p.program?.key === "claude";
const tokensText = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

// Match the first visible tab frame, including the active child of a stack.
function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter(child => !child.hidden);
    children = [visible.find(child => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) {
    const frame = paneFrame(child);
    if (frame) return frame;
  }
  return null;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class Pane extends View {
  init(_props, cx) {
    this.hovered = false; this.context = null; this.cache = null; this.unseen = false; this.shownKey = "";
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(5000, (cx) => this.refresh(cx));
  }

  // Reads the two small files of this pane's Claude session; redraws only when they changed or a minute passed.
  refresh(cx) {
    const p = this.me();
    if (!p?.terminal || !isClaude(p)) return;
    cx.spawn(async (cx) => {
      const text = await readTextFile(`${home()}/.cache/claude-context/${p.terminal}`).catch(() => null);
      let context = null;
      try { context = text ? JSON.parse(text) : null; } catch {}
      const cache = await readCacheState(p.terminal);
      // The status after the read: cache-keeper marks a ping at its start, so a done seen now has the right mark.
      this.unseen = nextUnseen(this.unseen, this.me()?.status, cache ? cache.lastTurnPing === true : null);
      const key = JSON.stringify([context, cache, this.unseen, Math.floor(Date.now() / 60000)]);
      if (key === this.shownKey) return;
      this.shownKey = key; this.context = context; this.cache = cache;
      cx.notify();
    });
  }

  // `452k · 45%` and the cache glyph (crossed flame, snowflake), its details on hover; none while it works or is kept warm.
  chip(p, t) {
    const c = this.context, label = cacheLabel(this.cache, p.status, Date.now() / 1000);
    const parts = [c?.tokens ? tokensText(c.tokens) : null, c?.used != null ? `${Math.round(c.used)}%` : null].filter(Boolean);
    if (!parts.length && !label) return null;
    const color = label?.level === "cold" ? ICE : t.dim;
    return h_flex().flex_none().gap(6).items_center().text_size(11).text_color(t.muted)
      .when(parts.length > 0, (el) => el.child(parts.join(" · ")))
      .when(Boolean(label), (el) => el.child(div().id(`cache-${p.pane}`).flex_none().tooltip(label.tip)
        .child(svg(`mods/my-pane/${CACHE_ICON[label.level]}.svg`).size(13).text_color(color))));
  }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/my-pane/${icon}.svg`).size(14));
  }

  render(cx) {
    const t = theme();
    const p = this.me();
    if (!p) return div();
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || p.title || p.program?.name || "shell";
    const pic = icon(p.program, 14, t.dim);
    this.unseen = nextUnseen(this.unseen, p.status, null);
    const st = shownStatus(p.status, this.cache ? this.cache.lastTurnPing === true : null, this.unseen);
    const chip = isClaude(p) ? this.chip(p, t) : null;
    const pane = p.pane;
    const bottom = paneFrame(layout())?.header?.position === "bottom";
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .bg(t.background)
      .when(bottom, el => el.border_t(1))
      .when(!bottom, el => el.border_b(1))
      .border_color(t.border)
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().flex_none().truncate().max_w(260).font_medium().text_color(t.foreground).child(name))
      .child(div().flex_1().truncate().text_color(t.dim).child(folder(p.cwd)))
      .when(Boolean(chip), (el) => el.child(chip))
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().rounded(4).bg(t.done)))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })));
  }
}
