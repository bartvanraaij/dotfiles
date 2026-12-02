// Tests for resume.js: `node --test ~/.config/herdr-app/mods/my-pane/resume.test.mjs`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldOffer, resumeCommand, resumeTip } from "./resume.js";

const shell = { program: { key: "shell", shell: true } };
const claude = { program: { key: "claude", shell: false } };
const rec = { session: "s1", cwd: "/Users/me/Dev/agx_core", transcript: "/x/s1.jsonl", title: "merlin-api PR #2 feedback", lastActiveAt: 0, ended: null };

test("shouldOffer: only a shell pane with an open record whose transcript exists", () => {
  assert.equal(shouldOffer(shell, rec, true), true);
  assert.equal(shouldOffer(claude, rec, true), false);
  assert.equal(shouldOffer(shell, { ...rec, ended: "quit" }, true), false);
  assert.equal(shouldOffer(shell, rec, false), false);
  assert.equal(shouldOffer(shell, null, true), false);
  assert.equal(shouldOffer(shell, { ...rec, cwd: null }, true), false);
});

test("resumeCommand quotes the folder for the shell", () => {
  assert.equal(resumeCommand({ cwd: "/a b/it's", session: "s1" }), "cd '/a b/it'\\''s' && claude --resume s1");
});

test("resumeTip names the session, folder, last activity and context", () => {
  const at = new Date(2026, 11, 2, 14, 32).getTime() / 1000;
  const r = { ...rec, lastActiveAt: at };
  const now = new Date(2026, 11, 3, 9, 0).getTime() / 1000;
  assert.equal(resumeTip(r, null, now, "/Users/me"), "merlin-api PR #2 feedback\n~/Dev/agx_core\nLast active Wed 2 Dec, 14:32");
  assert.equal(resumeTip({ ...r, customTitle: "Named" }, { tokens: 351209 }, now, "/Users/me"),
    "Named\n~/Dev/agx_core\nLast active Wed 2 Dec, 14:32 · 351k context");
  assert.equal(resumeTip({ ...r, title: undefined, lastActiveAt: undefined }, null, now, "/Users/me"), "Claude session\n~/Dev/agx_core");
});
