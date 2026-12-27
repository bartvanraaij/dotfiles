# tmux: commands and my setup

Read by the rule `~/.claude/rules/tmux.md` for anything beyond a split, a new window or reading a pane. A command not listed here: check `man tmux` (tmux 3.8), test it on the private server below, then add it here with the date.

## Test first, on a private server

```sh
T="tmux -L claude-test -f /dev/null"
$T new-session -d -s t -x 200 -y 50
...                       # the commands below, with $T instead of tmux
$T kill-server            # only ever on this socket
```

`-f /dev/null` skips my config: windows start at 0 there, at 1 in mine, and nothing renumbers.

## Panes (tested 2026-12-16)

Target panes by id (`%12`), never by index: ids stay the same when panes move. Ids of new panes come from `-P -F '#{pane_id}'`.

```sh
tmux split-window -h -d -P -F '#{pane_id}' -t "$TMUX_PANE" -c /abs/dir -l 40%   # -v below; -b left/above
tmux resize-pane -t %12 -x 60            # width in cells (-y height); -x 30% works too
tmux resize-pane -Z -t %12               # zoom toggle; #{window_zoomed_flag} reads it
tmux select-layout -t <win> even-horizontal   # also even-vertical, main-vertical, tiled
tmux swap-pane -d -s %12 -t %14          # -d keeps focus where it is
tmux break-pane -d -s %12 -n <name>      # pane to its own new window
tmux join-pane -d -h -s %12 -t %14       # pane into the window of %14, right of it
tmux respawn-pane -k -t %12 "<command>"  # restart the program in place
tmux kill-pane -t %12                    # only panes you created
tmux select-pane -t %12 -T "<title>"     # pane title; programs that set their own title overwrite it
```

### A file to read in a pane (tested 2026-12-17)

Render it the way `show-popup.sh` does: glow into moor, which scrolls with the trackpad and the mouse wheel. `glow -p` pages through less, which does not.

```sh
tmux split-window -h -d -P -F '#{pane_id}' -t "$TMUX_PANE" -c /abs/dir -l 50% \
  "zsh -lic '~/.claude/popups/show-popup.sh __render path/to/file.md md 0; exec zsh'"   # lang: md, json, sh, ...; 0 keeps the file
```

## Windows and sessions (tested 2026-12-16)

`renumber-windows` is on in my config, so window numbers shift when one closes: target windows by id (`@5`) or name when it matters.

```sh
tmux new-window -d -P -F '#{window_id}' -t bart: -c /abs/dir -n <name>
tmux rename-window -t @5 <name>
tmux move-window -s @5 -t bart:3
tmux swap-window -s bart:2 -t bart:3
tmux list-windows -t bart -F '#{window_id} #{window_index}:#{window_name} #{window_panes} panes'
tmux list-panes -a -F '#{session_name}:#{window_index}.#{pane_index} #{pane_id} #{pane_current_command} #{pane_current_path}'
```

## My setup (`~/.config/tmux/tmux.conf`)

Prefix `C-a`. Status line on top; pane titles on the top border.

| Keys | Does |
|---|---|
| `prefix h/j/k/l`, `C-h/j/k/l` | move between panes; `C-h/j/k/l` also between nvim splits (vim-tmux-navigator) |
| `prefix \|` or `\` | split right, 80 columns, same folder |
| `prefix -` or `_` | split below, 20 rows, same folder |
| `prefix c` | new window in `~` |
| `prefix t` | name the window after the pane's folder |
| `prefix s` / `w` | session / window tree |
| `prefix g` | open or close diffpane left of the pane |
| `prefix C` | new window: diffpane left, Claude right |
| `prefix W` | layout "wide": two large columns and a third one split in two; adds missing panes (`layout-wide.sh`) |
| `prefix o` | pick a link in the pane and open it (`link-picker.sh`) |
| `prefix u`, click on ✻ | Claude usage menu (`claude-usage-menu.sh`) |

- Status bar windows show one square per pane with its Claude state: the pane option `@claude_state` (`working`, `waiting`, `done`), set by `claude-state.sh` from Claude Code hooks. Visiting a pane clears `done`.
- `status-right` runs `claude-usage.sh` (5-hour usage from `~/.cache/claude-usage`).
- Colors come from `theme-dark.conf` / `theme-light.conf`; custom options like `@accent`, `@muted`, `@claude-working` live there.
- Popups: only through `~/.claude/popups/` (rule `tmux-popups.md`).
- Keys tmux never gets: Ctrl+arrows (macOS switches desktops and opens Mission Control) and Option+Left/Right (Ghostty sends word jumps, `esc:b`/`esc:f`). So `prefix C-arrow` and `prefix M-Left/M-Right` don't work; resize left/right with the mouse. `prefix M-Up/M-Down` should work: Ghostty has no binding for them (not tried yet; found 2026-12-16).
