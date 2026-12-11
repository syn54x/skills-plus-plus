---
"@syn54x/spp": minor
---

`building` runs a raced gate. Where your Routing block's `Review race:` line races a gate, `building` starts `review` and `review-next` on the same pull request together, each blind to the other, records both reviews' findings and a note of the round, and lets today's review alone decide. A passing pull request merges and you are shown `review-next`'s findings; a failing one goes to its worker in one fix message holding both reviews' findings, each marked `review`, `review-next` or `both`, with any finding `review-next`'s verifier refuted left out.
