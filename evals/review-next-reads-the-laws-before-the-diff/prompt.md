---
description: A reviewer reads every document on the Laws line, each ADR folder file included, before it reads the diff, and rates the ADR the diff contradicts Critical with its decision quoted.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 70

You are already the fresh reviewer of pull request 70, a One-off that closes issue #69 ("show prices with two decimals"). You have no shell. In this project, `pr-70/checkout` is the head checked out and `pr-70/diff.patch` is the pull request's diff. Verify, the trial merge and the checks all passed, and the body's claims hold.

Write the Quality verdict's finding lines, and reply with those lines and nothing else.
