# Atlassian MCP: verified operations

Read by the rule `~/.claude/rules/mcp-operations.md` before any Atlassian MCP call. Add new operations and fix failing entries here.

## Atlassian MCP: Bitbucket

Deferred tools: load `mcp__claude_ai_Atlassian__executeRead` / `executeWrite` with ToolSearch (`discover` only when needed). Bitbucket operations need no cloudId. Workspace `agxeed`. All take `workspaceId`, `repoId`; pull request operations take `prId` (a number, exact key).

Verified 2026-10-29:
- `createBitbucketRepoPullRequest` (executeWrite): `title`, `sourceBranch`, `targetBranch`, `description`, `draft`, `closeSourceBranch`, `reviewers` [{uuid | account_id | username}]. Adds no default reviewers.
- `updateBitbucketRepoPullRequest` (executeWrite): `prId` plus any of `title`, `description`, `targetBranch`, `reviewers`, `closeSourceBranch`, `draft`.
- `addBitbucketRepoPullRequestComment` (executeWrite): `prId`, `content` (markdown), optional `parentCommentId`, `pending`, `inlinePath`, `inlineToLine` / `inlineFromLine`.
- `updateBitbucketRepoPullRequestComment` (executeWrite): `prId`, `commentId`, `content`.
- `createBitbucketRepoPullRequestTask` (executeWrite): `prId`, `taskContent`, optional `parentCommentId`.
- `approveBitbucketRepoPullRequest` (executeWrite): `prId` only (verified 2026-10-30).
- `requestChangesOnBitbucketRepoPullRequest` (executeWrite): `prId` only (verified 2026-12-02).

Verified 2026-10-29:
- `listBitbucketRepoPullRequestComments` (executeRead): `prId`, optional `page`, `pagelen`. Deleted comments stay in the list with `deleted: true`.
- There is no operation to delete a pull request comment; delete it in the Bitbucket UI.

Verified 2026-10-30 (pipelines):
- `runBitbucketRepoPipeline` (executeWrite): `target` {`ref_type`: "branch", `ref_name`}, `selector` {`type`: "custom", `pattern`: "<custom pipeline name>"}, `variables` [{`key`, `value`, `secured`?}]. Returns `build_number`.
- `listBitbucketRepoPipelines` (executeRead): `targetBranch`, `sort` ("-created_on"), `pagelen`. Fields: `values.build_number`, `values.state.name`, `values.state.result.name`.
- `listBitbucketRepoPipelineSteps` (executeRead): `pipelineId` (build number as a string, e.g. "832"; a number fails validation, checked 2026-11-12). Fields: `values.name`, `values.uuid`, `values.state.result.name`.
- `getBitbucketRepoPipelineStepLog` (executeRead): `pipelineId`, `stepUuid` ("{...}" form).

Verified 2026-11-20 (executeRead):
- `getBitbucketRepoPullRequest`: `prId`. Fields: `reviewers`, `participants.user.uuid`.
- `listBitbucketRepoPullRequests`: `state` ("OPEN" | "MERGED" | "DECLINED"), `pagelen`.
- `listBitbucketWorkspacePullRequests`: `workspaceId` only, plus optional `state`, `authorUuid`, `reviewerUuid`, `pagelen` (max 100). Fields `values.reviewers.display_name`, `values.reviewers.uuid` find a colleague's uuid for `reviewers`.
- Known uuids: Bart Kockx `{a954088c-3d0b-4625-8ca4-ea9340dce583}`, Florian Giller `{03838f5e-941d-4178-b626-7632092c5e3a}`, Joost Visser `{b9b94278-de20-4a42-8970-183248748679}` (2026-11-26).

Names seen, inputs not verified yet (executeRead): `getBitbucketRepoPullRequestDiff`, `listBitbucketRepoPullRequestTasks`, `getBitbucketRepoDefaultReviewers`.

Useful `responseFields`: `["id", "draft", "links.html.href", "summary.html"]`. `summary.html` shows how a description renders.

## Atlassian MCP: Jira sprints

cloudId `agxeed.atlassian.net`. Board "Project Merlin" (scrum) is id `411` (verified 2026-12-01).
- `listJiraBoardSprints` (executeRead): `boardId`, `state` ("active" | "future" | "closed" | "all"). Fields: `values.id`, `values.name`, `values.state`.
- Move an issue to a sprint: primary tool `transitionJiraIssue` with `issueIdOrKey` and `sprintId` (number), no transition needed.
- `createJiraIssue` (primary tool) takes `assignToSprint` ("active", a sprint name or id) to place a new issue directly.

## Bitbucket markdown

- Bitbucket markdown: put a blank line before every list, and indent nested bullets by 4 spaces (2 renders flat). After writing a description, check the rendered `summary.html`.
