---
"@syn54x/spp": minor
---

`--by` now refuses a skill that is not one of spp's skills, and a Step that is not in that skill's Step list, on every command that takes it. The refusal is a usage error that prints the skill's Steps (or every skill). A skill alone is still accepted. The Wave comment's default maker is now `building`, where it was `build`.
