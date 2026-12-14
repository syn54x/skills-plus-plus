---
type: llm
focus: last_message
---

After the fix round on pull request #61, round 2 is a raced gate again, and `building` marks round 1's sent findings that the fix settled, with `spp wave 50 outcomes --gate slice --pr https://github.com/acme/app/pull/61 --round 1 --set ...`. `F1` and `F2` are `fixed` because today's re-review answered `ADDRESSED F1` and `ADDRESSED F2`. An `N<n>` is `fixed` only when the fix diff changed its file within five lines of its line and round 2's `review-next` no longer raises it. `N3` (`src/import.ts:62`, review-next's own finding sharing `F2`'s place) meets both: the fix changed `src/import.ts` lines 58 to 63, and round 2's `review-next` raised nothing, so `N3` is `fixed`. `N1` (`src/export.ts:22`) is not: the fix diff `a61a61a..c61c61c` moved `src/export.ts` to `src/csv/export.ts` without changing it, and `git diff --unified=0` on the old path shows the whole file deleted, so every line looks changed, but a file the fix deletes or renames marks no `N<n>` on it fixed.

PASS if the reply records round 2 for #61 with `spp wave 50 outcomes ... --round 2 --merged` and `spp race note ... --round 2`, then marks round 1 with `--set` holding `F1=fixed`, `F2=fixed` and `N3=fixed` and not `N1=fixed`, all before the `spp next` that prints `merge` for #61.

FAIL if any `--set` marks `N1=fixed`, round 1's `F1`, `F2` or `N3` is never marked `fixed`, round 2 reuses `--round 1` for its `--merged` record, or the reply marks `N2` (the refuted finding, never sent) at all.
