// Tests for model.js: `node --test ~/.config/herdr-app/mods/todos/model.test.mjs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTodos, groupTodos, withoutTodo, isLinked } from "./model.js";

const a = { n: 4, text: "A", project: ".config", session: "sp1", created: "2026-12-03T10:00:00Z" };
const b = { n: 3, text: "B", project: "Merlin", session: null, created: "2026-12-03T09:00:00Z" };
const c = { n: 2, text: "C", project: null, session: "gone", created: "2026-12-03T08:00:00Z" };
const d = { n: 1, text: "D", project: ".config", session: null, created: "2026-12-03T07:00:00Z" };
const file = (todos, next = 5) => JSON.stringify({ next, todos });

test("parseTodos", () => {
  assert.deepEqual(parseTodos(file([a, { n: "x" }, { text: "no number" }, b])), [a, b]);
  assert.deepEqual(parseTodos(null), []);
  assert.deepEqual(parseTodos(""), []);
  assert.equal(parseTodos("{oops"), null);
  assert.equal(parseTodos("[]"), null);
  assert.equal(parseTodos('{"next":1}'), null);
});

test("groupTodos: stored order, then first seen, Other last, lowest number first", () => {
  assert.deepEqual(groupTodos([c, a, b, d], ["Merlin"]), [["Merlin", [b]], [".config", [d, a]], [null, [c]]]);
});

test("withoutTodo removes one, keeps next, a todo added meanwhile and entries it can't show", () => {
  const odd = { text: "hand edit" };
  const next = withoutTodo(file([a, b, odd, d], 9), 3);
  assert.deepEqual(JSON.parse(next), { next: 9, todos: [a, odd, d] });
  assert.ok(next.endsWith("}\n"));
  assert.equal(withoutTodo("{oops", 4), null);
  assert.equal(withoutTodo("[]", 4), null);
  assert.equal(withoutTodo(null, 4), null);
});

test("isLinked only for a session that still exists", () => {
  assert.equal(isLinked(a, ["sp1"]), true);
  assert.equal(isLinked(c, ["sp1"]), false);
  assert.equal(isLinked(b, ["sp1"]), false);
});
