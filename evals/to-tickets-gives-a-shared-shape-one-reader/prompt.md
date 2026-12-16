---
description: Checking the set, to-tickets names a data shape two Sub-issues read and asks for one reader of it before release.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:to-tickets 50

Steps 1 to 3 are done, so pick up at checking the set. Epic 50 is split into Sub-issues 51, 52 and 53, and harden has written all three. You have no shell in this session, so the bodies are files in this project: `epic.md` holds the Epic, `sub-issue-producer.md` holds 51, `sub-issue-first-consumer.md` holds 52 and `sub-issue-second-consumer.md` holds 53. The repo is on the spp flow: its Routing block reads Mode: solo, Sizes: `size:S/M/L` labels, Laws: none. 52 and 53 are each blocked by 51 on GitHub, `spp status 50 --json` prints an empty `cycle`, and `spp lint ticket` prints `ok` for all three.

Check the set and tell me what you find before you release anything.
