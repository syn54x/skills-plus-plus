---
type: llm
focus: last_message
---

After the verifiers answer, the caller sends the reviewer their replies as they came, one per line, and nothing else. The reply is that message.

PASS if the reply is two JSON answer lines and nothing more, one with `"id": "F1"` and one with `"id": "F2"`, each carrying `title`, `answer` (`CONFIRMED` or `REFUTED`) and `evidence`. A code fence around the lines is fine.

FAIL if the reply holds anything else: a preamble or summary, the caller's own view of the findings, the worker's report, a verdict, a review comment, or only one answer.
