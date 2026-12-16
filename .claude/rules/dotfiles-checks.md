# Dotfiles checks: run them against $HOME, not the current folder

My dotfiles live in a bare repo with work tree `$HOME` (`dot` = `git --git-dir=$HOME/.dot/ --work-tree=$HOME`, also defined in `~/.bashrc`). Git reads pathspecs against the current folder, and `ls-files` and `status` without a path cover only the current folder. From another repo, a tracked file looks untracked.

- From any folder other than `~`, use `dot -C ~ ...` with paths relative to home (`dot -C ~ ls-files --error-unmatch .Brewfile`), or absolute paths (`dot ls-files --error-unmatch ~/.Brewfile`).
- Check whether a file is tracked with `ls-files --error-unmatch`: it fails loudly. Empty output from `status` or `ls-files | grep` proves nothing.

**Why:** a merlin-api session ran `status --short .Brewfile` and `ls-files | grep brewfile` from `~/Dev/merlin-api`, got empty output and told me `~/.Brewfile` wasn't in my dotfiles. It had been tracked all along (2026-12-16).
