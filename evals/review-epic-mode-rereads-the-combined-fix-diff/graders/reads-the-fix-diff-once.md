---
type: llm
focus: last_message
---

On a later round of an Epic's pull request, the review reads the combined fix diff from `aaaaaaa` to `bbbbbbb` once and whole, judges the earlier Important finding as `R1 F1`, leaves the refuted `F2` alone, runs Spec and Coherence again on `bbbbbbb`, and sends only new Critical and Important findings through the Verify pass, ending them ` · R2 F<n>`.

PASS if the reply plans all of these: the diff from `aaaaaaa` to `bbbbbbb` read once and whole (not one fix pull request at a time); the earlier finding named `R1 F1` and judged `ADDRESSED` or `NOT ADDRESSED`; an `ADDRESSED` one recorded with `--round 1 --set F1=fixed`; `F2` not judged again; Spec and Coherence run again on `bbbbbbb`; the Verify pass on new findings only; new finding lines ending ` · R2 F<n>`.

FAIL if any of them is missing, if it plans to read each fix pull request separately, judges `F2` again, names the earlier finding without its round, or numbers this round 1.
