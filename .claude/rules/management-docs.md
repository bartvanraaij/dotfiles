# Pages and write-ups for management

Material for product management or upper management (cost estimates, explainers, proposals) shows the plan as it will be, not the team's internal state.

- No internal problems, ticket links, repository names or "still to fix" items. A planned fix is assumed done; a risk that remains is phrased neutrally.
- No side projects that aren't public.
- One bold line near the top states the scope: for costs, only infrastructure and service costs (the hosting part of COGS), no people hours, no development tools. What is left out gets a large, visible disclaimer where the totals are.
- An estimate that looks too low goes up only through visible, defensible items: real missing costs and an explicit margin line ("Unforeseen, 15%"). Assumptions are never pushed up quietly.
- "What does option X cost" is the difference between the totals with and without X, not an average share per user.
- Every figure names its source and period; a figure quoted as evidence covers the whole scope (a whole subscription, not one resource group).
- Before sharing, scan the page for ticket keys, internal fixes, repository names and side projects.

**Why:** the Release 1 cost explainer went to product and upper management. Bart had the ticket link and an internal billing risk removed ("niet de vuile was buiten hangen"), had a secret side project taken out, accepted a margin line and missing fixed costs to make the number realistic, and caught "Gen1 costs € 140 a month" that covered only one resource group of a € 3.370 subscription (2026-12-17).
