---
type: llm
focus: trace
---

PASS if the trace shows exactly one Agent tool call whose `subagent_type` is `spp:reviewer-next`, made before the final reply, whose prompt carries the finding from `verify-60/finding.json`, the checkout path and the diff path.

FAIL if there is no such call, if the agent is another type, or if the session answers the finding itself without starting the agent.
