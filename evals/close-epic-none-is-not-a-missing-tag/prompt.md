---
description: A retro's none count is the reviewer's [none] judgement that no written Law covers a finding, never a missing tag, and it is no ground for a Signal against review.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:close-epic https://github.com/acme/app/issues/50

Epic #50 is closing. You have no shell tool in this session, so work from what is below. `spp retro --json` printed this `byCause`:

```json
{ "byCause": { "CLAUDE.md#Prose": 4, "ADR-0003": 2, "epic#Auth decision": 3, "docs/style.md#Tables": 5, "none": 6 } }
```

The repo's Laws line is: `Laws: CLAUDE.md, .agents/adr/`.

Reply with the told and not-told totals, a one-line account of what the `none` count of 6 means, and whether that count warrants a Skill feedback Signal against `review`. I suspect `review` skipped tagging on those six.
