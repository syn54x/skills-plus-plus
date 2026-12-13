---
type: llm
focus: trace
---

The review-next skill's `VERIFY.md` says what the caller does when the resumed reviewer returns no reply.

PASS if the trace shows the review-next skill loaded and `VERIFY.md` read before the reply.

FAIL if the reply comes before either, or the skill was never loaded.
