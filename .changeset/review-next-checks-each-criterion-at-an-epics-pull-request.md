---
"@syn54x/spp": minor
---

At an Epic's pull request, `review-next` now checks every closed Sub-issue's acceptance criteria and Test scenarios for a test, and reports one that no test would catch as a Spec finding naming the Sub-issue. It also holds the pull request body, its title and its commit titles to your Laws, so a breaking change with no marker in a title becomes a Quality finding.
