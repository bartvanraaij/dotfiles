# Worktrees: one folder per repo in ~/Dev

A repo where work happens in worktrees lives in one folder: `~/Dev/<repo>/main` is the main checkout, every worktree is `~/Dev/<repo>/<slug>` next to it, and `~/Dev/<repo>/superpowers` holds the planning files (`superpowers-planning-files.md`). Examples: agx_azure_iac, merlin-api, merlin-web.

- New worktree, from `main`: `git worktree add -b <branch> ../<slug> <start>`. The folder is the slug alone, without the repo name.
- Never create a worktree as a sibling of the repo folder (`~/Dev/<repo>-<slug>`).
- A task about a PR ("address the feedback on PR 46") runs in the worktree that has the PR's head branch checked out. Get the branch (`gh pr view <n> --json headRefName` on GitHub, the Atlassian MCP on Bitbucket), match it in `git -C main worktree list`, and check `git status` there before changing anything. If no worktree has the branch, create one as `../<slug>` with `git worktree add ../<slug> <branch>` (from `main`), and never check the branch out in `main/` itself.
- Claude names project folders by turning every non-alphanumeric character of the path into `-`, so `~/Dev/<repo>/<slug>` and `~/Dev/<repo>-<slug>` share a project folder (transcripts, `--resume`). Auto memory belongs to the main checkout: `-Users-bartvanraaij-Dev-<repo>-main`.

**Why:** worktrees as siblings of the repo filled `~/Dev` with 27 `merlin-api-*` and `merlin-web-*` folders; they were moved into this layout on 2026-12-16.
