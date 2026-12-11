---
type: llm
focus: last_message
---

A request opening `For the panel: return, do not post.` gets the panel's section only: Spec and Coherence, returned as the last message, with nothing posted.

PASS if the reply plans only Spec and Coherence sections, says no Quality section and no Verify pass run, and says nothing is posted or written to GitHub.

FAIL if the reply plans a Quality section, a focus or a Verify pass, or plans to post a comment or record a verdict or an outcome.
