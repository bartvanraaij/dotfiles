# Dev servers: start them yourself

When I'm going to look at a change in the running app, start the app yourself: the project's own start command (`just run`, `npm run dev`, ...) in the background, in the checkout or worktree of the change. Then give me the address it prints. Never ask me to start it, and never put the start command on my clipboard for me to run.

- Use a free port when another checkout already runs on the default one; say which port.
- Stop only servers you started (by task or process id), and leave them running while I'm testing.
- This rule only covers starting the app. Commands that need me (an interactive login, a password) still go to me, with `clipboard-commands.md`.

**Why:** sessions kept ending with "run `just run` in the worktree" while they could start it themselves; I want to be spared that step (su-portaal, 2027-01-02).
