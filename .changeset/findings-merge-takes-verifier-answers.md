---
"@syn54x/spp": minor
---

`spp findings merge --verified <answers.jsonl>` reads the Verify pass's answers, one CONFIRMED or REFUTED per Critical or Important finding: a confirmed finding counts toward the verdict, a refuted one counts toward no verdict, a finding with no answer counts as before, and the output gains confirmed and refuted tallies.
