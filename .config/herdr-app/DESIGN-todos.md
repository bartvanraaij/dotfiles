# Todos in Herdr: design

Date: 2026-12-03. Status: approved.

## Intent

While working in a session the user thinks of things to do later: a follow-up in this session's work, or future work in another project. They say "note that as a todo" to Claude, and it shows up in a Todo list in the sidebar, under the Projects list, grouped per project. The list is a reminder for the user, not a work queue for Claude.

## Goals

1. Claude adds a todo when the user asks, from any Claude session in Herdr.
2. The sidebar shows the todos under a header per project, in the same order as the Projects list.
3. A todo noted in a session links to it: clicking the todo selects that session. When the session is closed, the todo stays as a plain note.
4. A todo for future work in another project has no session link.
5. A small dismiss button removes a todo.

## Non-goals

1. A field in the panel to type a todo. Every todo goes through Claude.
2. A done list, undo, due dates, priorities or editing a todo's text.
3. Claude picking up todos as work (starting a session from a todo).

## Anti-goals

1. Todos lost or duplicated by a write that went wrong.
2. A panel that pushes the Projects list out of view.

## Constraints

- Shipped mods and layouts stay untouched; the panel is a new own mod `todos`, placed in the clone `layouts/my-main.json`.
- A mod can't import from another mod's folder; shared code (project colors, project order) is copied from `my-spaces`.
- The mod passes `herdr-app check`; `herdr-app status` shows no errors. The user checks the look.

## Approaches

Where the todos are kept:

- A. One file, `~/.config/herdr-app/todos.json`, rewritten whole by the script and by the mod (chosen by the user: the risk of two writes at the same moment is negligible, and the file is easy to read and edit by hand).
- B. One file per todo in `~/.config/herdr-app/todos/`; add creates a file, dismiss deletes it. No write can overwrite another, but it is messier to read by hand.
- Dropped: the mod's own storage (`localStorage`, `shared`). A Claude session can't put text there; mod commands take no arguments.

## Design

**Data.** `~/.config/herdr-app/todos.json` is `{"next": <n>, "todos": [...]}`. Each todo: `n` (a number, never reused, so the user can say "remove todo 16"), `text`, `project` (a name from `projects.json`, or null for "Other"), `session` (a Herdr space id, or null), `created` (ISO time). Writers write via rename, as `herdr-session.sh` does, so the mod never reads half a file. Tracked in dot: no (app data, like `sessions.json`).

**Script.** `~/.claude/herdr-todo.sh`, next to `herdr-session.sh`, which it follows for finding this session (`HC_TERMINAL_ID`, `herdr-app ls`) and its project (`sessions-live.json`).
- `add "<text>"`: project and session of this Claude session.
- `add --project "<project>" "<text>"`: that project. The session link is kept only when the project is this session's own project.
- Outside Herdr, `add` without `--project` fails; with `--project` it adds without a session link.
- `list`: the todos, grouped per project, with their numbers. `remove <n>`: removes one ("remove todo 16" from a session).

**Rule.** `~/.claude/rules/herdr-todos.md`: when the user asks to note, remember or add something as a todo, run `herdr-todo.sh add`; with a project named that differs from the session's, pass `--project`. Claude writes the todo as one short imperative line in the user's terms. Confirm in one line.

**Mod.** `mods/todos/`, a block `todos` in `my-main.json`'s `sidebar-lists` column under `spaces` (where the hidden `agents` block sits), resizable against the Projects list.
- Reads `todos.json`, reloads on `watchFolder` of `~/.config/herdr-app` filtered to that file.
- A section title "Todos", then a header per project in the style of `my-spaces` (dot in the project's color, order from `shared("project.order")`, "Other" last), then the todos, oldest first.
- A todo whose session still exists is clickable and selects that session (`space.select`). Otherwise it is plain text.
- Each row is one line: the number small and dim in the dot column, the text cut off with an ellipsis, the whole text in the tooltip.
- Each row has a small × dismiss button that removes the todo from the file (`writeTextFile` with `expected`, retried once on a mismatch).
- No todos: the section shows one dim line.

```
 PROJECTS
 ● Merlin
   GitHub migration of Merlin
   ...
 ─────────────────────────────
 TODOS
 ● Merlin
  1 Check the PR #6 conflicts again     ×
  4 Rename the vehicle image route      ×
 ● .config
  2 Add a "+" field to the todo pan…   ×
```

## Left to the builder

- Sizes, spacing, colors and the hover look of rows and the × button, matching `my-spaces`.
- The `todos` block's starting weight against `spaces` and its minimum height.
- How the mod learns which sessions still exist (the API `my-spaces` uses).
- Updating `~/.config/CLAUDE.md` (Herdr section) and `AGENTS.local.md` with the new mod, script and rule.
