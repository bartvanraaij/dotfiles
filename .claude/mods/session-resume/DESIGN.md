# session-resume: design

Date: 2026-12-02. Status: built.

## Intent

The user works in the Herdr app with many work sessions, each with one or more Claude Code sessions in different repos. After a macOS reboot, Herdr brings back every space, tab and split, each terminal as a shell in its last folder with the same address (`t2`, `t1w`, ...). Its original command is never run again. The user then has to remember which Claude session ran where and type `claude --resume <id>` in the right folder.

session-resume remembers which Claude session ran in each Herdr terminal. After a reboot, a pane whose Claude session stopped without the user quitting it shows a "Resume Claude session" button in its header. One click resumes that session in its own folder.

## Goals

1. Each Herdr terminal that runs Claude Code has a record: session id, Claude's folder, session title, last activity.
2. A pane that is a bare shell again, and whose Claude session ended without the user quitting it (reboot, crash, logout of macOS), shows a resume button in its header, with a tooltip that names the session.
3. A click types `cd '<folder>' && claude --resume <id>` into that terminal. The button goes away once Claude runs there.

## Non-goals

1. Restoring spaces, tabs, splits and folders. Herdr does that itself.
2. Restoring programs other than Claude Code (nvim, dev servers).
3. tmux. The record is per Herdr terminal; outside Herdr the hooks do nothing.
4. Resuming all sessions at once, or automatically.

## Anti-goals

1. No dependency on cache-keeper. Either one can be switched off without the other.
2. Nothing is typed into a terminal without a click, and never into a pane that runs something other than a bare shell.
3. A Claude session the user quit on purpose (`/exit`, Ctrl+C or Ctrl+D at the prompt) gets no button.
4. A failing hook never disturbs the Claude session.

## Approaches considered

A. Its own Claude Code mod with three hooks that write a record per terminal; `my-pane` reads it and shows the button (chosen). It knows the real session id and whether the user quit, and is switched off as one unit.

B. Extend `~/.claude/statusline.sh`, which already writes a file per terminal and gets the session id and folder. The status line never runs on exit, so noticing a deliberate quit still needs a separate hook; the feature would be split over two places and mixed into the usage caches.

C. Herdr only: `my-pane` watches a pane change from Claude to a shell and reads folder and title from `hc get`. Herdr never learns the session id; guessing it from the newest transcript in a folder fails when two sessions run in the same repo, which is common (Merlin).

## Design

### Record (Claude Code mod `~/.claude/mods/session-resume/`)

The plugin is named `session-resume`, as Claude Code reserves plugin names that start with `claude-`. The cache folder keeps the `claude-` prefix of the other caches.

One file per terminal: `~/.cache/claude-resume/<HC_TERMINAL_ID>.json`, written by rename so readers never see half a file. Only written when `HC_TERMINAL_ID` is set.

```json
{ "session": "7dea445a-...", "cwd": "/Users/bartvanraaij/Dev/agx_core",
  "transcript": "/Users/bartvanraaij/.claude/projects/-Users-bartvanraaij-Dev-agx-core/7dea445a-....jsonl",
  "title": "merlin-api PR #2 feedback", "lastActiveAt": 1796137480, "ended": null }
```

- `SessionStart` (every source: startup, resume, clear, compact, fork): writes `session`, `cwd` and `transcript` (`transcript_path`) from the hook input, sets `ended` to null. After `/clear` this switches the record to the new session.
- `Stop` (end of each turn): writes `lastActiveAt` and `title`. The title is the terminal title Claude Code sets, read with `hc get $HC_TERMINAL_ID`; `session_title` from the hook input wins when present.
- `SessionEnd`: reason `prompt_input_exit` or `logout` sets `ended` to `"quit"`. `clear` and `resume` change nothing (a `SessionStart` follows). `other` (shutdown, signal, crash) changes nothing, so the button shows.

Only the terminal's foreground Claude writes: the nearest process named `claude` above the hook must be `hc get`'s `foreground.pid`, so a `claude -p` run inside a session leaves the record alone.

`cwd` is set on `SessionStart` only, as `claude --resume` finds a session from the folder it started in, not from a subfolder Claude moved into later. It is Claude's own folder, not the terminal's start folder: `hc get` reports the start folder as `cwd` (in `t2`: `homeops` while Claude runs in `agx_core`).

### Button (Herdr mod `my-pane`)

The button shows when all of these hold:
- the pane's program is a shell (`program.shell`), so nothing else is running in it;
- a record exists for its terminal with `ended` null;
- the record's transcript file still exists.

Click: `hc(["send", terminal, "cd '<cwd>' && claude --resume <session>"])`. `hc send` waits while the user has unfinished text typed in the shell. Run from inside a terminal (with `HC_TERMINAL_ID` set), it wraps the text in `<hc from="…">` and the shell fails on it; the Herdr app has no `HC_TERMINAL_ID`. Once Claude starts, the pane's program is Claude and the button goes away; `SessionStart` refreshes the record.

Tooltip: session title, folder (`~` for home), last active time, and context size when `~/.cache/claude-context/<terminal>` has it (written by `statusline.sh`; left out when missing).

Look, chosen with the user in Herdr: a pill in Claude orange (`#d97757` dark, `#c15f3c` light, as the ✻ in claude-usage) on a 12% tint of it, a refresh arrow (`my-pane/resume.svg`) and the label "Resume Claude session", right of the folder.

## Claude's calls (the user may correct these)

- The record lives in `~/.cache`, which survives a reboot, like the other caches.
- Records of terminals that no longer exist are pruned on `SessionStart` when older than 14 days.
- The button resumes only the latest session of a terminal; older sessions in the same terminal are not offered.

## Left to the builder

- Whether the mod uses the `register.ts` mod API (like cache-keeper) or plain shell hooks; whichever is simplest for three hooks.
- Checked 2026-12-02 (Claude Code 2.1.334): SIGHUP and SIGTERM leave the record open; Ctrl+C twice at the prompt marks it `"quit"`.
- After the next real reboot: check that terminals keep their address and that the button shows. A terminal address that Herdr reuses for a new terminal could show a stale button; if that happens, also record the terminal's `created_ms` from `hc get` and compare it.
