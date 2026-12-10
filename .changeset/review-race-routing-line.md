---
"@syn54x/spp": minor
---

A repo opts in to a Review race with a `- Review race: main` or `- Review race: all` line in its Routing block. `spp preflight --json` prints it as `reviewRace` (`off` when the line is absent), and `spp next` marks each gate it races with `raced`.
