# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`~/.config` is the user's hand-built terminal workspace (Ghostty, tmux, zsh, Neovim, Claude Code). Not a distro: never suggest LazyVim, oh-my-zsh frameworks etc.; port ideas explicitly into the user's own files, with comments explaining why.

For checkups, updates, breakage after updates or theme mismatches, use the `workspace-checkup` skill (`~/.claude/skills/workspace-checkup/SKILL.md`): it holds the full workspace map, update procedure, Neovim health checks and the list of fragile spots.

## Dotfiles repo

`~/.config` is **not** a git repo. Dotfiles live in a bare repo with work tree `$HOME`:

```sh
dot status --short -- ~/.config/nvim   # alias: git --git-dir=$HOME/.dot/ --work-tree=$HOME; defined in ~/.bashrc too, so it works in the Bash tool
# relative pathspecs resolve against cwd: use absolute paths or run from ~
```

- `status` hides untracked files; new config files must be added explicitly (`dot ls-files --error-unmatch <path>`).
- `dot status -sb` shows how far `main` is ahead of GitHub's (`origin/main`, updated by `dot fetch` and `dot push`).
- `~/.config/ghostty/theme.ghostty` is intentionally untracked (written by `theme`).
- Generated files have their own commands: `~/.Brewfile` → `brew-store-installed`. Check `zsh/aliases.zsh` before hand-editing generated files.
- When to commit and the commit message format: `~/.claude/rules/dotfiles-commits.md` (Claude commits here without being asked).

## How the pieces connect

**Ghostty → tmux sessions.** `ghostty/config.ghostty` `command` starts every window in tmux: the first attaches/creates session `bart` (`new-session -A`), each further window gets its own session grouped with `bart` (`bart-1`, …, `destroy-unattached`). `tmux/tmux.conf` also runs `new-session -s bart` whenever the server starts, so anything that creates `bart` must tolerate it already existing.

**Light/dark theme.** One switch drives everything: the `theme dark|light|toggle` zsh function (`zsh/theme.zsh`) writes `ghostty/theme.ghostty` and `~/.claude/themes/terminal.json` (Claude Code's custom theme, untracked) and sources `tmux/theme-<mode>.conf`. On load, `tmux.conf` picks its theme by grepping `theme.ghostty`. Neovim follows the terminal background via OSC 11 (`nvim/lua/config/theme.lua`); delta, bat, fzf, lazygit, starship and eza follow the terminal by themselves. New tool configs must work in both modes, preferably by following the terminal. `CLAUDE_CODE_TMUX_TRUECOLOR` in `~/.claude/settings.json` lifts Claude Code's 256-color limit inside tmux; with the limit, black text becomes palette color 16, which is orange in `github-light-bart`.

**Claude's shell is bash, the user's is zsh.** Claude Code's Bash tool runs Homebrew bash 5 (`CLAUDE_CODE_SHELL` in `~/.claude/settings.json`), so commands follow bash rules in every project. It inherits PATH and exported variables from the zsh terminal; `~/.bashrc` only adds what Claude needs (`dot`, `theme`, mise shims). Aliases for the user go in `zsh/aliases.zsh`; anything Claude must call also goes in `~/.bashrc`, as a function (non-interactive bash skips aliases).

**Claude Code's LSP plugins have their own servers, separate from Neovim's Mason.** Claude keeps working when the nvim setup breaks. `~/.claude/lsp/typescript/` pins `typescript-language-server` and TypeScript 6 (TypeScript 7, the Go port, has no `tsserver.js`); its `install.sh` installs them and links the server into `~/.local/bin`. A Homebrew `typescript-language-server` would come first on PATH and pull in TypeScript 7, so it stays uninstalled.

**Claude usage in tmux.** `~/.claude/statusline.sh` writes two caches, each via rename so readers never see half a file:
- `~/.cache/claude-usage`: the 5-hour window, `<used_pct> <resets_at>`. `tmux/claude-usage.sh` renders it in `status-right`; the format must stay as it is for tmux.
- `~/.cache/claude-usage-7d`: the weekly window, same format. Both limit caches keep the highest value per window: a lower value is stale (an idle session redrawing), a later reset time is a new window.

**Prompt cache (cache-keeper).** `~/.claude/mods/cache-keeper/` is a Claude Code mod (design in its `DESIGN.md`, tests with `claude plugin test`). It sends keep-alive pings for 3 hours after a session's last real work and asks before a typed prompt wakes a cold session.

**diffpane** (live view of files Claude changed) is not in this repo: it lives in `~/Dev/diffpane`, loaded as a local-directory Claude Code plugin. Only personal glue lives here: `diffpane/config` and the `prefix+C` / `prefix+g` bindings in `tmux.conf`.

## Neovim

`nvim/init.lua` loads `lua/config/options`, bootstraps lazy.nvim with `require("lazy").setup("plugins")` (one plugin spec per file in `lua/plugins/`, lazy by default), then `config/theme`, `config/lsp` (capabilities for all servers via `vim.lsp.config("*")`), `config/keymap`, `config/icons`. LSP servers are enabled explicitly with `vim.lsp.enable` (mason-lspconfig `automatic_enable = false`). `lazy-lock.json` is tracked. Lua: 2-space indent.

## Reload / verify

```sh
tmux source-file ~/.config/tmux/tmux.conf      # "duplicate session: bart" here is expected
zsh -ic exit                                   # shows zsh config errors
bash -lc 'type dot'                            # ~/.bashrc loads (Claude's shell): a function, not Graphviz
nvim --headless "+Lazy! sync" +qa              # update nvim plugins
NVIM=1 nvim --headless +'checkhealth vim.lsp' +qa   # NVIM=1 keeps auto-session from overwriting the user's session
```

Ghostty reloads with Cmd+Shift+, (user does this). Keep UI verification light: syntax/load checks, then hand over to the user.

## Safety

- The user and this Claude session run inside the default tmux server: never `tmux kill-server` or kill sessions/panes you didn't create. Test tmux behavior on a private socket: `tmux -L claude-test -f /dev/null …`.