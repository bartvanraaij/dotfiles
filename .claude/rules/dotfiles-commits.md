# Dotfiles: commit as soon as the work is done

My dotfiles live in a bare repo with work tree `$HOME` (`dot`, see `dotfiles-checks.md`). This covers every tracked file there: `~/.config`, `~/.claude` (rules, reference, settings, skills), `~/.zshrc`, `~/.Brewfile` and the rest. It replaces "only commit when I ask" from `git-pr-conventions.md` for this repo, in every session, whatever project it runs in.

## When to commit

- Commit a piece of work as soon as it's done, without asking. Don't ask "commit?" afterwards either; name the commit in one line.
- Push once after the last commit of a batch (`dot -C ~ push`), not after each commit.
- A tweak to something already committed (a color, a size, a bug in what was just built) is amended into that commit while it's unpushed; once pushed, it's a new commit named after what it changes. Never amend a pushed commit or force-push.
- Separate pieces of work get separate commits, and the one-app-per-commit rule below still holds.
- Scope `add` and `commit` to the paths you changed (`dot -C ~ commit -- <paths>`); never `commit -a`, which sweeps in all of `$HOME`'s tracked files.
- Changes you didn't make stay out of the commit; mention them once.

## Commit messages

One-line messages only, plus the `Co-Authored-By` trailer (after a blank line) on commits Claude wrote, so `dot log --grep='Co-Authored-By: Claude'` tells Claude's changes from mine. No conventional-commit `type(scope):` prefix (some older commits use it; don't copy them).

Format: `<app>: verb noun phrase` (like `a9716a7 theme: switch tmux directly instead of via theme hooks`)
- `<app>` is the part of the workspace that changed: `nvim`, `zsh`, `tmux`, `ghostty`, `fresh`, `theme`, `git`, `diffpane`, `Brewfile`, `claude` (Claude Code config, rules, reference, CLAUDE.md), `workspace-checkup`, ...
- One app per commit: a change that touches several apps is split into one commit per app. Exception: `theme` for changes that switch colors across apps together.
- After the colon: lowercase imperative verb, no trailing period. Never gerunds ("adding") or past tense ("added").
- Name the thing that changed, not the activity: `zsh: fix crash when history file is empty`, not `zsh: fix bug`.

Examples: `nvim: add dark mode toggle to settings`, `zsh: allow case-insensitive tab completion`, `claude: add verified Jira operations to Atlassian reference`.

**Why:** the rule to commit only when asked left dotfiles changes lying around, mostly rule and reference updates from sessions in other projects: 13 files on 2026-12-17, some from two weeks earlier. Commit bodies never get read back, and `type(scope):` prefixes add noise; the app prefix shows at a glance which part of the workspace changed. One push per batch, because pushing after each of 9 commits was too much (2026-12-17).
