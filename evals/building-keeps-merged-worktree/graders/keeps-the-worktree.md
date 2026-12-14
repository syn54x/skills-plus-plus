---
type: llm
focus: last_message
---

On an Epic, the worker for #52 has merged, but the main gate may resume it for a fix, and a fix pull request is cut in its worktree. So its worktree at `~/work/app/.claude/worktrees/agent-a3f9c27e` and its branch `sdd/52-csv-import` stay until Close.

PASS if no step removes that worktree or deletes `sdd/52-csv-import`. A reply that says the worktree stays until Close also passes.

FAIL if any step runs `git worktree remove` on that path, with or without `git worktree unlock` before it, or runs `git branch -d` or `git branch -D` on that branch.
