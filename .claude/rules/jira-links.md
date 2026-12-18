# Jira tickets in messages: always as a link

Every time a message mentions a Jira ticket, in any project, write it as a markdown link with the key as label: `[MERLIN-519](https://agxeed.atlassian.net/browse/MERLIN-519)`. Every project on the AgXeed Jira site uses the same pattern (`[CPC-254](https://agxeed.atlassian.net/browse/CPC-254)`). This holds for chat answers, summaries and questions, also when the ticket came up earlier in the conversation.

- The label is the bare key; the URL stays out of sight.
- A bare "MERLIN-519" without a link is not enough.
- Exceptions: text where a link doesn't belong, such as commit subjects, branch names and code. Files read outside the terminal (handoff files, docs) follow their own format; a PR description already links tickets (merlin-api AGENTS.md §11).

**Why:** same reason as `pr-links.md`: one click to open the ticket from the terminal (2026-12-17).
