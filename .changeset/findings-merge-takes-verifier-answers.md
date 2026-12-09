---
"@syn54x/spp": minor
---

The reviewer agent gains a third job, the Verify pass: given one finding, the head and the diff, it answers CONFIRMED or REFUTED with a line or a command as evidence.
`spp findings merge --verified <answers.jsonl>` reads those answers: a refuted finding counts toward no verdict, a `--verdict` run refuses any Critical or Important finding left unanswered, and the output gains confirmed and refuted tallies.
