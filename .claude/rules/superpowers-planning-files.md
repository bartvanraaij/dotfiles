# Superpowers planning files: one shared folder per repo

Specs, plans, briefs and roadmaps (`docs/superpowers/`) are gitignored working files. In a repo where work happens in worktrees, they live in one folder outside every checkout, linked into each one, so every session reads and writes the same files with relative `docs/superpowers/...` paths.

- Folder: `~/Dev/<repo>/superpowers`, next to `main/` and the worktrees (`worktree-layout.md`), its own local git repository (no remote, never pushed).
- `docs/superpowers` in every checkout and worktree is a symlink to it.
- `.git/hooks/post-checkout` (shared by all worktrees) creates the link in each new worktree. A repo with a `core.hooksPath` inside the checkout (husky, vite-hooks) gets no hook, because a new worktree doesn't have that folder yet: the repo's memory says to `ln -s` the link after `git worktree add`.
- `docs/superpowers` (without trailing slash, so the symlink matches) goes in `.git/info/exclude`: local, shared by all worktrees, no tracked change.
- Sessions commit there themselves, without asking, whenever they write or update a planning file (one-line subject). Code repositories follow `git-pr-conventions.md`.
- Briefs and plans refer to `docs/superpowers/...`, never to an absolute path in one checkout.
- Only work that leads to code in that repo. Estimates, analyses and pages for management go in `~/Dev/notes` (`notes-folder.md`).

## Setting it up

A session that needs planning files in a repo with worktrees but without the shared folder offers to set it up, then:

1. Lists `docs/superpowers` in every checkout (`git worktree list`). Identical copies merge silently; files that differ go to me before anything is removed.
2. Copies everything into `~/Dev/<repo>/superpowers`, checks the copy with `diff -r`, then `git init` and a first commit there.
3. Replaces each checkout's `docs/superpowers` with the symlink, adds the hook (`ln -s "$HOME/Dev/<repo>/superpowers" docs/superpowers` when the link is missing and the shared folder exists) and the exclude line.
4. Checks: `git status` shows nothing for it in any checkout; a throwaway `git worktree add` gets the link.

Reference: merlin-api (`~/Dev/merlin-api/superpowers`, `merlin-api/main/.git/hooks/post-checkout`), set up 2026-12-10; merlin-web (`~/Dev/merlin-web/superpowers`, no hook), set up 2026-12-16.

**Why:** in merlin-api the planning files sat only in the main checkout while phases were built in worktrees. Sessions needed absolute paths, stray copies piled up in three worktrees (two files existed nowhere else), and `git clean -fdX` in main would have deleted all of it (2026-12-10).
