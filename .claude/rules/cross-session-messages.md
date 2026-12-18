# Cross-session messages: hand-offs and blockers only

Every message to another Claude session costs a full request there, and every request re-sends that session's whole context (often 300–550k tokens). A message to a session that has been idle for over an hour also writes its whole context to the prompt cache again, at 2× the input price.

- Message another session only to hand off work, to report that its hand-off is done, or for a blocker that session has to solve. No FYIs, acknowledgements ("Got it", "Thanks") or progress updates.
- Collect everything for one session into one message.
- Reply to a message only when the sender waits on the answer.
- Status that a session may need later goes in the shared plan or brief file, not in a message.
- For a one-off lookup in another repo, use a subagent instead of messaging a session with a big context.
- At the end of a phase (brainstorm, plan, a batch of tasks), update the handoff file and suggest continuing in a fresh session.

## How

- Messages go through SendMessage, never by typing into the other session's tmux pane.
- ListAgents lists the other Claude sessions with their name and tmux place (`bart:@3.%9`: session, window, pane). I name a session by its title, its tmux window, its repo or its task; match on those, and ask when two fit.

**Why:** on 2026-11-27 I used 54% of my 5-hour limit in about an hour. Four sessions (agx-merlin, agx-core, agx-azure-iac, merlin-prototype) kept messaging each other, and each message woke a 300–550k session; agx-merlin alone got about 10 that morning.
