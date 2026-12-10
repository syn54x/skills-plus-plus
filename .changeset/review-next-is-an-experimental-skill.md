---
"@syn54x/spp": minor
---

The experimental `review-next` skill and its `reviewer-next` agent ship. `review-next` reviews a pull request with one fresh reviewer and sends each Critical and Important finding through a Verify pass, so only a confirmed finding fails a verdict. It decides no gate: it writes no verdict Marker, records no outcomes, and marks every comment it posts as experimental. `review` is unchanged.
