// A keep-alive ping's done shows as idle, unless real work finished before it and nobody has looked yet.
// `ping`: the agent's last turn was a ping (cache-keeper's state file), or null when unknown.

// Whether real work finished that nobody has looked at: set by a done that is not a ping, cleared by idle.
export function nextUnseen(unseen, status, ping) {
  if (status === "idle") return false;
  if (status === "done" && ping === false) return true;
  return unseen;
}

export function shownStatus(status, ping, unseen) {
  return status === "done" && ping === true && !unseen ? "idle" : status;
}
