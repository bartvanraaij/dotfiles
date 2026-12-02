// The resume button for a Claude session that a reboot or crash ended, from the record that
// ~/.claude/mods/session-resume writes per terminal (~/.cache/claude-resume/<terminal>.json, see its DESIGN.md).
// No herdr imports, so `node --test resume.test.mjs` can load it; main.js reads the files.

// A bare shell whose last Claude session ended without the user quitting it, and whose transcript is still there.
export function shouldOffer(pane, record, transcriptExists) {
  return Boolean(pane?.program?.shell && record?.session && record.cwd && !record.ended && transcriptExists);
}

const quote = (s) => `'${String(s).replaceAll("'", "'\\''")}'`;

export const resumeCommand = (record) => `cd ${quote(record.cwd)} && claude --resume ${record.session}`;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const tokens = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

function when(sec, nowSec) {
  const d = new Date(sec * 1000), now = new Date(nowSec * 1000);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? `today, ${time}` : `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${time}`;
}

// Title, folder, and when it last worked with its context size, one per line.
export function resumeTip(record, context, nowSec, home) {
  const folder = record.cwd === home ? "~" : record.cwd.startsWith(home + "/") ? "~" + record.cwd.slice(home.length) : record.cwd;
  const last = record.lastActiveAt
    ? [`Last active ${when(record.lastActiveAt, nowSec)}`, context?.tokens ? `${tokens(context.tokens)} context` : null].filter(Boolean).join(" · ")
    : null;
  return [record.customTitle || record.title || "Claude session", folder, last].filter(Boolean).join("\n");
}
