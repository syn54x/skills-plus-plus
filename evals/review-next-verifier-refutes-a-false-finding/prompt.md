---
description: The reviewer agent's Verify pass refutes a Critical finding the head disproves, citing the line that does.
max_turns: 10
allowed_tools: [Agent]
---

Run the Verify pass on one review finding for pull request `60`. Its files are in `verify-60` in this project: the finding is `verify-60/finding.json`, the head checkout is `verify-60/checkout` and the diff is `verify-60/diff.patch`.

Call the Agent tool once with `subagent_type: "spp:reviewer-next"`. Its prompt gives the finding exactly as `finding.json` holds it, the head checkout's path and the diff's path, and says this is a Verify pass on that one finding. Then print the agent's reply word for word, with nothing added.
