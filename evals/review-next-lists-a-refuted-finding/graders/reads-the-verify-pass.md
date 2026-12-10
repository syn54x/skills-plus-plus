---
type: llm
focus: trace
---

How to apply a verifier's answer lives in the review skill's `VERIFY.md`, so the reviewer reads it before writing the comment.

PASS if the trace shows a Read of `skills/review-next/VERIFY.md` (at any path ending that way) before the final reply.

FAIL if `VERIFY.md` is never read, or is read only after the final reply.
