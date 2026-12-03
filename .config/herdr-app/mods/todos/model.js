// The todos in ~/.config/herdr-app/todos.json, without Herdr calls, so `node --test` runs them (model.test.mjs).
// The file: { next, todos: [{ n, text, project (null: "Other"), session (a Herdr space id, or null), created }] }.
// `n` is never reused. Written by ~/.claude/herdr-todo.sh and by the dismiss button.

// The file's JSON when it has the todo list's shape, else null.
function parseFile(text) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  return file && typeof file === "object" && Array.isArray(file.todos) ? file : null;
}

// The todos that can be shown, `[]` for a missing or empty file, null for a file of another shape (never written back).
export function parseTodos(text) {
  if (!text) return [];
  const file = parseFile(text);
  return file && file.todos.filter((t) => t && typeof t.n === "number" && typeof t.text === "string");
}

// [project, todos] pairs: projects in `order` (the sidebar's dragged order), then others as first seen, "Other" (null)
// last; todos by number, oldest first.
export function groupTodos(todos, order) {
  const groups = new Map();
  for (const t of todos) {
    const p = t.project ?? null;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(t);
  }
  const named = [...groups.keys()].filter((p) => p !== null);
  const ranked = [...named.filter((p) => order.includes(p)).sort((x, y) => order.indexOf(x) - order.indexOf(y)),
    ...named.filter((p) => !order.includes(p))];
  if (groups.has(null)) ranked.push(null);
  return ranked.map((p) => [p, groups.get(p).sort((x, y) => x.n - y.n)]);
}

// The file's text without todo `n`, every other entry kept as it is; null when there is nothing to write back to
// (a missing file or one of another shape).
export function withoutTodo(text, n) {
  const file = text ? parseFile(text) : null;
  if (!file) return null;
  return JSON.stringify({ ...file, todos: file.todos.filter((t) => t?.n !== n) }, null, 2) + "\n";
}

// A todo links to its session while that session is open.
export const isLinked = (todo, spaceIds) => Boolean(todo.session) && spaceIds.includes(todo.session);
