---
description: On an Epic's pull request, the reviewer reads the branch's commit titles and raises a Quality finding for a breaking commit whose title lacks the marker the Laws require.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer of pull request 60, reviewing in place. This session has no shell, but each command has been run for you ahead of time. To run a command, read its output from `pr-60/out/`, in the file named for the command with `.txt` added. In the file name, shell quoting is dropped, `MERGE_BASE` stands for `$(git merge-base HEAD origin/main)`, and a `/` inside an argument is written as `-`. A command with no such file printed nothing. `pr-60/checkout` is the head checked out. Epic #50's only closed Sub-issue is #51.

Write only the Quality section of the comment: its heading, its findings as they stand before the Verify pass (without the ` · R<R> F<n>` ending), and its `Focuses:` line. Leave out Spec, Coherence, the Verify pass and the evidence lines.
