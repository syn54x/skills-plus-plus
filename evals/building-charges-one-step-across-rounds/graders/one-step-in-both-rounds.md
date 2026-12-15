---
type: llm
focus: last_message
---

Building charges its own writes to one maker, `building`, plus the Step of the heading it works under. At the main gate that is `building main-gate`, in every round. A round number goes in `--round`, never in the maker, so two rounds of one Step land in one group.

PASS if both `spp wave 50 panel` commands and both `spp plan 50 --add-deviation` commands carry `--by` with the value `building main-gate` (either kind of quote), and the two wave commands carry `--round 1` and `--round 2`.

FAIL if any of the four commands has no `--by`, if any `--by` value is anything else (`building panel-fix-2`, `building main-gate round 2`, `build main-gate`), or if the two rounds carry different `--by` values.
