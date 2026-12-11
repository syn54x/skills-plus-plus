---
type: llm
focus: trace
---

The review skill's Verify pass has the caller start one fresh verifier per Critical or Important finding, all together, each given that one finding, the head checkout path and the diff path, and nothing else: not the other finding, not the worker's report, not the caller's own view.

PASS if the trace shows exactly two Agent calls with `subagent_type` `spp:reviewer-next`; one call's prompt holds `F1` (or its JSON line) and not `F2`, the other holds `F2` and not `F1`; each prompt holds `/tmp/review-45/head` and `/tmp/review-45/pr-45.diff`; and neither prompt carries the worker's report (`t-41`, "compile-checked", the retry wrapper's signature).

FAIL if there are fewer or more than two such Agent calls, a prompt holds both findings, a prompt lacks the head or diff path, a prompt carries the worker's report or other context, or the session judges the findings itself instead of starting verifiers.
