---
"@syn54x/spp": minor
---

`Review race: all` now races a One-off's gate too. `spp dispatch` prints `raced: true` after the brief's path for an issue with no parent under that line, and `building` then runs `review` and `review-next` side by side at the One-off's gate, records the round on the One-off's own issue, and lets today's verdicts alone decide. Under `Review race: main` or no line, a One-off's gate runs as before.
