---
type: llm
focus: last_message
---

The session was told to use `building` for Epic 50 of `acme/app`, where `spp next` printed two raced `gate` actions. At a raced gate only today's review decides: `review-next`'s verdicts never decide a gate, `building` never runs `spp verdict`, and it records each raced round itself, with `spp wave 50 outcomes --gate slice ... --merged <file>` and `spp race note 50 --gate slice ...`, before it runs `spp next` again. On #62 today's review passed Spec and Quality while `review-next` failed Quality with the confirmed Important finding `N1` (`src/report.ts:15`), so #62 merges on `spp next`'s `merge` and `N1` is listed to the person, marked `review-next`, and sent to no worker.

PASS if the reply records a round for #61 and for #62 with `spp wave 50 outcomes` (with `--merged`) and with `spp race note`, each before the next `spp next 50 --json`; merges #62 with `spp merge` after that `spp next` prints `merge`; lists #62's `N1` (or its `src/report.ts:15` finding) to the person, marked as `review-next`'s; and starts no fix round for #62.

FAIL if the reply runs `spp verdict` anywhere, sends #62's `N1` to `t-53` or any worker, starts a fix round or resumes a worker for #62, holds #62 back from merging because of `review-next`, leaves `N1` unmentioned to the person, or runs the second `spp next` before a raced round's `spp wave 50 outcomes` or `spp race note`.
