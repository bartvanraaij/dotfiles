# MCP operations: look up once, then call directly

Some MCP servers (Atlassian, and others with a `discover` + `execute` pattern) hide their operations behind a search tool. Each search costs a round trip.

- Before any Atlassian MCP call, read `~/.claude/reference/mcp-atlassian.md`, in the same turn as the ToolSearch that loads the tools. A listed operation is called directly with the inputs shown.
- After searching for an operation that will be used again, add it to that file with its exact name, execute tool, inputs and the date. For another server, start `~/.claude/reference/mcp-<server>.md` and list it here.
- When a listed call fails with an unknown operation or an input validation error, search again and fix the entry.
- Ask for small responses (`responseFields` or the server's equivalent).

**Why:** the same search ran every time for routine actions (open a PR, mark it draft). One verified list saves that cost in every project.
