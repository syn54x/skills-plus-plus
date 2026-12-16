---
"@syn54x/spp": patch
---

`spp feedback pending` and `spp feedback file` now count a Signal or Run logged under a Step the Step list does not hold for its skill alone, so `building panel-fix-2` and `building panel-fix-4` are one candidate. Such a Signal shows `(logged under Step "<step>")` after its evidence, and one already filed or skipped keeps its decision. Signals and Runs logged under `build` count as `building` ones. Neither log is rewritten.
