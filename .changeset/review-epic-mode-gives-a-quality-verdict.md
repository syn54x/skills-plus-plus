---
"@syn54x/spp": minor
---

`review` on an Epic's pull request now adds a Quality verdict, with security, data-migration and api-contract checks that run only when the diff touches what they guard, and verifies each Critical and Important finding before it fails a verdict.
