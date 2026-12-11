---
"@syn54x/spp": minor
---

`spp findings merge --race <file>` puts a raced gate's two reviews in one list: today's findings print first as before, `review-next`'s findings that land on the same file within 5 lines under the same title tag fold into them, and every finding says which review raised it (`review`, `review-next` or `both`). The verdict still counts today's review alone. `spp wave <epic> outcomes --merged` on that list records every finding with its source, file and line, gives an unanswered one the outcome `raised`, and takes `--set N2=dismissed` for a finding only `review-next` raised, so you can see per gate and round which review found what.
