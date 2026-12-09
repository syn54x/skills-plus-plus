---
"@syn54x/spp": minor
---

The `review` skill's slice gate now sends each Critical and Important finding to its own fresh verifier before a verdict fails. A refuted finding stays in the comment as a `- REFUTED` line with its evidence and no longer fails a verdict, and each outcome is recorded on the Epic's wave comment.
