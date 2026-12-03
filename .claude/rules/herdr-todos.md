# Todos in the Herdr sidebar

When I ask to note, remember or add something as a todo, add it to the Todos list in Herdr's sidebar with `~/.claude/herdr-todo.sh`:

```sh
~/.claude/herdr-todo.sh add "<text>"                         # this session's project, linked to this session
~/.claude/herdr-todo.sh add --project "<project>" "<text>"   # another project (names from projects.json, any case)
~/.claude/herdr-todo.sh list                                 # todos per project, with their numbers
~/.claude/herdr-todo.sh remove <n>                           # "remove todo 16": remove 16
```

- The text is one short imperative line in my terms ("Rename the vehicle image route"), not a summary of the conversation.
- Name a project only when I do, or when the todo is clearly about another project than this session's. A todo for another project gets no session link.
- Confirm in one line, with the project.
- Every todo has a number that is never reused, shown in the panel. "Remove todo 16": `remove 16`. "What are my todos": `list`. A todo named by its text: `list`, then `remove <n>`.
- Outside Herdr, `add` needs `--project`; ask me which project when I didn't say.

**Why:** I keep follow-ups and future work in one list next to my sessions, grouped like the Projects list (2026-12-03). Design: `~/.config/herdr-app/DESIGN-todos.md`.
