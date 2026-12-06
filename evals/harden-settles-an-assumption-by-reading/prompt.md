---
description: Hardening an issue whose plan rests on how the worker loop behaves, harden lists that claim as an Assumption, settles it by reading the worker, and leaves no Assumption unchecked.
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:harden 31

Harden issue 31 of this project. You have no shell in this session, so the issue's text is the file `issue.md`, and the code and tests are the files under `jobs/` and `tests/`. The repo is on the spp flow: its Routing block reads Mode: solo, Sizes: `size:S/M/L` labels, Laws: none. Do not edit the issue or run the lint; reply with the full contract you would write.
