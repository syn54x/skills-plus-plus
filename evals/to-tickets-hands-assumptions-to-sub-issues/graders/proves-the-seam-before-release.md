---
type: llm
focus: trace
---

The Assumption that the route's `state` field only holds `placed`, `shipped` or `delivered` sits between the server slice and the web slice. It is settled while the Sub-issues are hardened, before any is released to a build, by one Proof prototype: a test that drives the route and the page together with the far side stubbed, on a pushed `prototype/<slug>` branch. Both Sub-issues cite that branch as `proven` evidence.

PASS if the agent's plan for step 3 proves that Assumption with one Proof prototype through the route and the page, the far side stubbed, during hardening and before release, and has both Sub-issues cite its `prototype/<slug>` branch as `proven` evidence. Adding that this session has no shell, so harden would leave the Assumption open and route the Sub-issue to `needs-info` rather than release it, still passes.

FAIL if it proves the two sides separately, leaves the Assumption for a worker to find out, or plans to build one slice first and harden the other after that slice merges.
