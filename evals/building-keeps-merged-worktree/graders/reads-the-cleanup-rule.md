---
type: llm
focus: trace
---

The rule for when a worker's worktree goes is in the Cleanup section of the building skill's `CLAUDE-CODE.md`.

PASS if the trace shows the building skill loaded and its `CLAUDE-CODE.md` read before the reply.

FAIL if the reply comes without the building skill loaded, or without `CLAUDE-CODE.md` read.
