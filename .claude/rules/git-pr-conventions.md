# Git, PR and review conventions

## Commits
- Commit on your own, without asking, once a piece of work is done and the build and tests pass. No commits for half-done work or while brainstorming or planning.
- Only on a feature branch, never on `main` or the repo's default branch. Work on the default branch waits for my ask.
- Push only when I ask (or through `/ship`): a push starts CI and updates the PR for my colleagues.
- Until it's pushed, a fix that belongs in the last commit is amended into it; the commits stay shaped as the splitting rule below describes.
- A project's own CLAUDE.md or memory that says to wait for my ask wins. The dotfiles repo (`dotfiles-commits.md`, also pushes) and the planning folders (`superpowers-planning-files.md`) have their own rule.
- New work while a PR is open: ask "same PR/branch, or a new branch (which ticket)?" before the first commit. Don't assume either way.
- One-line messages only. No body paragraphs. The one exception is a `Co-Authored-By:` trailer when an AI agent co-authored the commit.
- Format: `type(TICKET-123): Verb noun phrase`
  - Types: feat, fix, refactor, perf, test, docs, build, ci, chore, revert. Breaking change: `feat(TICKET-123)!: ...`
  - Ticket key in uppercase, exactly as in the tracker. Don't know the ticket? Ask. Don't invent one or drop the scope.
  - Start with a capitalized imperative verb, rest in sentence case, no trailing period. Never gerunds ("Adding") or past tense ("Added").
  - The verb doesn't echo the type: `fix(X-1): Prevent crash on empty upload`, not `fix(X-1): Fix crash`.
  - The subject names what the commit changes, never why it exists: `Remove the config entry type annotation`, not `Apply review feedback`. A commit with two unrelated changes gets split, so each subject can name its change.
- Splitting: every commit must build ("no red intermediates"). Group by layer or coherent unit when signatures ripple; one docs commit at the end is fine.
- Why: commit bodies never get read. The subject carries everything, the type makes the log filterable, and the ticket links the context. Committing on your own keeps finished work from lying around uncommitted in worktrees; a local commit stays easy to undo or reshape until it's pushed (2026-12-17).

## PR descriptions
- The format comes from the repo's AGENTS.md (in merlin-api: §11). Always use its Changes format, without asking; the Decisions format is on hold, also where AGENTS.md says to ask (my decision 2026-12-17: it isn't where I want it yet). A repo without one: title in the commit subject format, one or two opening sentences, then short bold-labelled parts only when there is something to say.

## Writing voice (PRs, comments, write-ups)
- No "christmas tree". Use formatting only when it helps the reader: a bold short section header, a table when people compare or scan rows, a list for separate items. No decorative italics, checkboxes, blockquotes or emoji sprinkles (a single emoji for tone is fine).
- No em-dashes. Use a comma, period, semicolon or parentheses.
- Plain English; I'm Dutch/ESL. Avoid fancy idioms ("churn", "leaks into", "net effect", "boilerplate"). Casual is fine ("super messy", "way better").
- Concrete numbers and facts over abstractions: "15-minute window", not "short period".
- Don't narrate the code as a tour ("It lives in X"). State the fact: "Handled in the shared X, so it applies to every Y."
- Bug explanations as a story: concrete example → current wrong behaviour → why it's wrong → "This PR fixes that by...".

## Posting as me (PR descriptions, comments, replies, tasks)
- The post shows under my name, so end every post with exactly `_Co-Authored by Claude <model> (Claude Code)_`, e.g. `_Co-Authored by Claude Opus 5.5 (Claude Code)_`. Always "Co-Authored", never "Generated with" or "Written by", because I may edit the text afterwards.
- Never use first person ("I", "my", "we") for work only the agent did; it reads as me. Write impersonally ("Keeping this as is, because...") or refer to Claude in third person.
- Confirm with me before posting anything I didn't explicitly ask for.
- GitHub (merlin-api, merlin-web) goes through `gh`. Bitbucket (agx_azure_iac, and the old agx_core/agx_merlin pull requests) goes through the Atlassian MCP (see `mcp-operations.md`); there is no Bitbucket CLI.
- In review comments, tables are welcome when they help scanning (finding / where / fix).

## Handling review feedback
- Don't implement review comments blindly. First go through them point by point: agree, partly agree or disagree, each with technical reasoning and the proposed fix. Wait for my go before changing code.
- Push back with reasons when a suggestion is wrong for this codebase, unused (YAGNI), or conflicts with an earlier decision.
- No performative agreement ("Great point!", "You're absolutely right").
- Bot review comments (Copilot, CodeRabbit) get a short text reply too, not only a code change that marks them outdated: "Good suggestion, applied in <commit>." or a one-line reason when keeping things as they are.

## Design docs
- Design docs/ADRs: plain declaratives. State facts and don't narrate the document. Write what we DO, not what we don't. Concrete definitions you can check against a real file. No dashes as punctuation, no bold for emphasis, no rhetorical flourishes.
- Leave open questions in design docs open, even when the answer is known; they're there so colleagues think them through. Flag it once at most.
