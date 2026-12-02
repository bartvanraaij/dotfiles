// A pane's header, for layouts that frame their panes:
//   { "tab": "active", "pane": { "header": { "content": { "mod": "my-pane" } } } }
// Shows the program's icon (the app's program table), the agent's name or
// the terminal's title, the folder, and the agent's status; buttons split, zoom and close
// this pane. Props from the app: { pane, terminal }. Click: focus the pane.
// A Claude session also gets a chip with its context size and a bar toward compaction (~/.claude/statusline.sh),
// and a badge on its icon once keep-alive pings stop (clock) and once its prompt cache is cold (triangle), from cache-keeper; a keep-alive ping's done shows
// as idle (done.js).
// A bare shell whose Claude session a reboot or crash ended gets a "Resume Claude session" button (resume.js).

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, layout, checking, hc, exec, readTextFile, settings } from "herdr";
import { readCacheState, cacheMark, cacheBadge, tokensText } from "./cache.js";
import { readContext, contextPct, contextTip, contextColor } from "./context.js";
import { nextUnseen, shownStatus } from "./done.js";
import { shouldOffer, resumeCommand, resumeTip } from "./resume.js";

// A shell keeps the app Claude last reported, so a bare shell is never Claude.
const isClaude = (p) => !p.program?.shell && (p.app === "claude-code" || p.program?.key === "claude");

// Claude orange, as the ✻ in claude-usage.
const claudeOrange = (dark) => (dark ? "#d97757" : "#c15f3c");

async function readResume(address) {
  const text = await readTextFile(`${home()}/.cache/claude-resume/${address}.json`).catch(() => null);
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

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
    this.resume = null; this.transcriptOk = false; this.checkedTranscript = null; this.sentFor = null;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(5000, (cx) => this.refresh(cx));
  }

  // Reads the two small files of this pane's Claude session; redraws only when they changed or a minute passed.
  refresh(cx) {
    const p = this.me();
    if (p?.terminal && p.program?.shell) return this.refreshResume(p, cx);
    if (!p?.terminal || !isClaude(p)) return;
    // A Claude run in this pane makes the last record stale; the shell after it reads a fresh one.
    this.sentFor = null; this.resume = null; this.transcriptOk = false; this.checkedTranscript = null;
    cx.spawn(async (cx) => {
      const context = await readContext(p.terminal);
      const cache = await readCacheState(p.terminal);
      // The status after the read: cache-keeper marks a ping at its start, so a done seen now has the right mark.
      this.unseen = nextUnseen(this.unseen, this.me()?.status, cache ? cache.lastTurnPing === true : null);
      const key = JSON.stringify([context, cache, this.unseen, Math.floor(Date.now() / 60000)]);
      if (key === this.shownKey) return;
      this.shownKey = key; this.context = context; this.cache = cache;
      cx.notify();
    });
  }

  // The resume record of a shell pane; the transcript is checked once per session.
  refreshResume(p, cx) {
    cx.spawn(async (cx) => {
      const record = await readResume(p.terminal);
      if (record?.transcript && record.transcript !== this.checkedTranscript) {
        const r = await exec("test", ["-f", record.transcript]).catch(() => null);
        this.transcriptOk = r?.code === 0; this.checkedTranscript = record.transcript;
      }
      const context = record ? await readContext(p.terminal) : null;
      const key = JSON.stringify([record, this.transcriptOk, context?.tokens, Math.floor(Date.now() / 60000)]);
      if (key === this.shownKey) return;
      this.shownKey = key; this.resume = record; this.context = context;
      cx.notify();
    });
  }

  // A Claude-orange pill; a click types the resume command into this shell, once.
  resumeButton(p, t) {
    const r = this.resume;
    if (!shouldOffer(p, r, this.transcriptOk) || this.sentFor === r.session) return null;
    const orange = claudeOrange(settings().dark);
    return h_flex().id(`resume-${p.pane}`).flex_none().gap(5).items_center().px(7).h(20).rounded(5)
      .bg(orange + "1f").text_color(orange).text_size(11.5).font_medium()
      .hover((s) => s.bg(orange + "38"))
      .tooltip(resumeTip(r, this.context, Date.now() / 1000, home()))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.sentFor = r.session;
        hc(["send", p.terminal, resumeCommand(r)]);
        cx.notify();
      })
      .child(svg("mods/my-pane/resume.svg").size(13).flex_none())
      .child("Resume Claude session");
  }

  // `222k` and a bar that is full at compaction, gray until its last stretch (contextColor); the numbers on hover.
  chip(p, t) {
    const c = this.context, pct = contextPct(c);
    if (!c?.tokens) return null;
    return h_flex().id(`ctx-${p.pane}`).flex_none().gap(6).items_center().text_size(11).text_color(t.muted)
      .tooltip(contextTip(c))
      .child(tokensText(c.tokens))
      .child(div().relative().w(36).h(5).rounded(3).overflow_hidden().bg(t.raised)
        .child(div().absolute().top(0).left(0).h_full().rounded(3).bg(contextColor(pct, t)).w(`${Math.min(100, Math.max(0, pct ?? 0))}%`)));
  }

  // The program icon, with the cache badge on its corner once pings stop or the cache is cold.
  programIcon(p, t) {
    const pic = icon(p.program, 14, t.dim);
    const mark = isClaude(p) ? cacheMark(this.cache, p.status, this.context?.tokens, Date.now() / 1000) : null;
    if (!mark) return pic;
    return div().relative().size(14).flex_none()
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().id(`cache-${p.pane}`).absolute().right(-7).bottom(-6).tooltip(mark.tip).child(cacheBadge("my-pane", mark.kind, 15, t.background)));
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
    const pic = this.programIcon(p, t);
    this.unseen = nextUnseen(this.unseen, p.status, null);
    const st = shownStatus(p.status, this.cache ? this.cache.lastTurnPing === true : null, this.unseen);
    const chip = isClaude(p) ? this.chip(p, t) : null;
    const resume = p.program?.shell ? this.resumeButton(p, t) : null;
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
      // With a resume button the folder only takes its own width, so the button follows it and the pane
      // buttons that appear on hover don't move it.
      .when(!resume, (el) => el.child(div().flex_1().truncate().text_color(t.dim).child(folder(p.cwd))))
      .when(Boolean(resume), (el) => el
        .child(div().flex_initial().min_w_0().truncate().text_color(t.dim).child(folder(p.cwd)))
        .child(resume)
        .child(div().flex_1()))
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
