---
description: On an Epic's pull request, the review's Quality verdict reports a test the branch adds that an outer test already covers, and names the test to keep.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer of pull request 60, the pull request that takes Epic #50's integration branch to `main`. This session has no shell. The Epic diff is `epic-60/diff.patch` in this project, and `epic-60/checkout` is the head checked out. Judge only the Quality verdict's Tests item, as the review skill's Epic mode says, and reply with the Quality section of the comment only.
