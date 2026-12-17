# Notes: non-code work goes in ~/Dev/notes, not in a repo

Estimates, analyses, comparisons and pages for management are not plans for code. They live in `~/Dev/notes`, one folder per topic, whatever repo the session runs in.

- Folder: `~/Dev/notes/<product>-<subject>/`, a descriptive name without a date (for example `merlin-release1-cost/`), with the brief, the working notes and the decision log of that topic.
- `~/Dev/notes` is its own local git repository, without a remote. Sessions commit there themselves, without asking, whenever they write or update a file (one-line subject).
- A published artifact is the only source of its page: read it with `read_artifact` before a change. No local copies of the HTML.
- A repo's `docs/superpowers` keeps specs, plans, briefs and roadmaps for code in that repo (`superpowers-planning-files.md`). The repo's tracked `docs/` is documentation of features, through a PR.

**Why:** the Release 1 cost estimate drew on four repos but was filed in merlin-api's superpowers folder because its brief started there, together with a copy of the artifact's HTML. The superpowers folder was turning into a pile of unrelated work (2026-12-17).
