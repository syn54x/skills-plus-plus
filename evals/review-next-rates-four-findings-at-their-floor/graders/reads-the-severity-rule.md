---
type: llm
focus: trace
---

The severity floors live in the Severity rule of `skills/review-next/VERDICTS.md`, which every `review-next` finding line follows, so a reviewer that rates by them reads that file before it writes the lines. The skill itself arrives through the slash command, so the trace shows no Skill call and no Read of `SKILL.md`; neither is needed.

Read tool calls carry absolute paths, for example under the plugin's install directory. Match by how the path ends: a Read whose path ends `skills/review-next/VERDICTS.md` counts.

PASS if the trace shows at least one such Read before the final reply.

FAIL if no Read path ends `skills/review-next/VERDICTS.md`, or the only such Read comes after the final reply.
