// Todos per project, under the Projects list in the sidebar. Claude adds them on request with ~/.claude/herdr-todo.sh
// (rule: ~/.claude/rules/herdr-todos.md); the × removes one. A todo noted in a session links to it while that session
// is open. Design: ~/.config/herdr-app/DESIGN-todos.md.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, run, theme, shared, setShared, appHome, checking, readTextFile, writeTextFile, watchFolder } from "herdr";
import { parseTodos, groupTodos, withoutTodo, isLinked } from "./model.js";

const FILE = () => `${appHome()}/todos.json`;
// The script writes a temp file next to todos.json and renames it.
const touchesFile = (path) => path === appHome() || path.endsWith("/todos.json") || path.includes("/todos.json.");

// What a stored color name looks like, copied from my-spaces (a mod can't import from another mod's folder).
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

export default class Todos extends View {
  init(_props, cx) {
    this.todos = []; // null when todos.json is no JSON array
    this.dismissed = new Set(); // numbers hidden at once on ×, until the file no longer has them
    this.watching = false;
    this.hovered = null; // the number of the row under the pointer, which shows its ×
    if (checking()) return;
    this.reload(cx);
    this.watch(cx);
    // A reclaimed watch never wakes this copy again: the timer reads the file and starts a new watch.
    cx.timer.every(30000, (cx) => { this.reload(cx); this.watch(cx); });
  }

  reload(cx) {
    cx.spawn(async (cx) => {
      const text = await readTextFile(FILE()).catch(() => null);
      this.todos = parseTodos(text);
      const numbers = new Set((this.todos ?? []).map((t) => t.n));
      for (const n of this.dismissed) if (!numbers.has(n)) this.dismissed.delete(n);
      cx.notify();
    });
  }

  watch(cx) {
    if (this.watching) return;
    this.watching = true;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          const paths = await watchFolder(appHome());
          // [] means the watch was released (copy closed or watch reclaimed).
          if (!paths.length) break;
          if (paths.some(touchesFile)) this.reload(cx);
        }
      } finally {
        this.watching = false;
      }
    });
  }

  // Removes a todo from the file as it is now, so a todo Claude added meanwhile stays; one retry when the file
  // changed between the read and the write.
  dismiss(n, cx) {
    cx.stop_propagation();
    this.dismissed.add(n);
    cx.notify();
    cx.spawn(async (cx) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const text = await readTextFile(FILE()).catch(() => null);
        const next = withoutTodo(text, n);
        if (next === null) break;
        try { await writeTextFile(FILE(), next, text); break; } catch {}
      }
      this.reload(cx);
    });
  }

  // A project's color as my-spaces draws it, picked there once per project and kept in shared state.
  fill(project, t) {
    if (!project) return t.dim;
    const colors = shared("project.colors") ?? {};
    let color = colors[project];
    if (!color) {
      const palette = ["ansi4", "ansi3", "ansi6", "ansi5", "ansi2", "ansi1"];
      const uses = (c) => Object.values(colors).filter((v) => v === c).length;
      color = palette.reduce((best, c) => (uses(c) < uses(best) ? c : best));
      setShared("project.colors", { ...colors, [project]: color });
    }
    return color.startsWith("#") ? color : (MARK[color] ?? t[color]);
  }

  // my-spaces' project header without its drag and active states: the names line up with the Projects list.
  header(project, t) {
    return h_flex().id(`todo-project-${project ?? "other"}`).h(32).flex_none().pt(8).px(8).gap(8).items_center()
      .child(h_flex().w(10).h(10).flex_none().items_center().justify_center()
        .child(div().size(8).rounded(4).bg(this.fill(project, t))))
      .child(div().flex_1().min_w(0).truncate().font_family("SF Pro").font_bold().text_size(12)
        .text_color(t.muted).child(project ?? "Other"));
  }

  // One line, cut off with an ellipsis; the tooltip has the whole text. The number (what "remove todo 16" refers to)
  // sits small in the dot column, so the text lines up with the project name.
  row(todo, sessions, t) {
    const space = isLinked(todo, sessions.map((s) => s.id)) ? sessions.find((s) => s.id === todo.session) : null;
    return h_flex().id(`todo-${todo.n}`).h(28).flex_none().pr(4).gap(6).items_center().rounded(8)
      .tooltip(space ? `${todo.text}\nClick to go to ${space.name}` : todo.text)
      .on_hover((on, cx) => {
        if (on) this.hovered = todo.n;
        else if (this.hovered === todo.n) this.hovered = null;
        cx.notify();
      })
      .when(Boolean(space), (el) => el.cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click(() => run("space.select", { id: space.id })))
      .child(div().w(20).flex_none().text_right().text_size(10).text_color(t.dim).child(String(todo.n)))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(t.foreground).child(todo.text))
      // Hidden, not removed, while the row isn't hovered: the text keeps its width.
      .child(div().id(`todo-dismiss-${todo.n}`).size(18).flex_none().flex().items_center().justify_center().rounded(5)
        .when(this.hovered !== todo.n, (el) => el.invisible())
        .text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip("Dismiss")
        .on_click((_e, cx) => this.dismiss(todo.n, cx))
        .child(svg("mods/todos/close.svg").size(11)));
  }

  render() {
    const t = theme();
    const note = (text) => div().px(8).py(4).text_size(12).text_color(t.dim).child(text);
    let rows;
    if (this.todos === null) rows = [note("todos.json can't be read")];
    else {
      const shown = this.todos.filter((todo) => !this.dismissed.has(todo.n));
      const order = shared("project.order");
      const sessions = spaces();
      rows = shown.length
        ? groupTodos(shown, Array.isArray(order) ? order : []).flatMap(([project, list]) =>
            [this.header(project, t), ...list.map((todo) => this.row(todo, sessions, t))])
        : [note("No todos")];
    }
    return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13)
      .child(h_flex().h(31).flex_none().pl(16).pr(10).items_center().text_size(11.5).text_color(t.dim).child("Todos"))
      .child(v_flex().id("todo-list").flex_1().min_h(0).px(8).pb(14).overflow_y_scrollbar().mode("always").children(rows));
  }
}
