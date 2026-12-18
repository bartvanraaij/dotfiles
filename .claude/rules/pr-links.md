# Pull requests in messages: always as a link

Every time a message mentions a pull request, in any project, write it as a markdown link with a short label and the full URL: `[merlin-api PR #45](https://github.com/AgXeed/merlin-api/pull/45)` or `[agx_azure_iac PR #116](https://bitbucket.org/agxeed/agx_azure_iac/pull-requests/116)`. This holds for chat answers, summaries and questions, also when the PR came up earlier in the conversation.

- The label names the repo and number; the URL stays out of sight.
- A bare "#45" or "PR 116" without a link is not enough.
- Several PRs: one line each, with the link, the title or subject and the state.
- Files that are read outside the terminal (handoff files, docs) follow their own format; a bare URL is fine there.

**Why:** I work across several repos and two hosts (GitHub, Bitbucket) and want to open a PR in one click. Claude Code renders markdown link labels as clickable links in my terminal (checked in tmux, 2026-12-16), so the label keeps messages short.
