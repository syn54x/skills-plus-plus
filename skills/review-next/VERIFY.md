# The Verify pass

A Critical or Important finding fails its verdict only once a **Verify pass** confirms it (ADR 0016). Each one goes to its own fresh verifier, which sees that finding, the head and the diff, and tries to refute it. Minor findings are not sent: they never set a verdict.

A reviewer started as a subagent cannot start a verifier, so the pass has two seats. The **reviewer** writes the findings down and asks for the pass (steps 1, 3 and 4). The **caller**, the session that started the reviewer at `SKILL.md` step 1, starts the verifiers and relays their answers (step 2). A reviewer that is the session itself (it reviewed in place, with no caller above it) holds both seats: it skips the request and runs step 2 itself, then goes on to step 3 without ending its turn. When it cannot start a verifier, it goes on to step 3 with `Verify pass: not run, <why>`. On Claude Code, [`CLAUDE-CODE.md`](CLAUDE-CODE.md) names both capabilities.

## 1. Request the pass (reviewer)

After steps 5 and 6, and after ponytail's kept findings when `PONYTAIL.md` ran, save the draft. When it holds no Critical or Important finding, go straight to `SKILL.md` step 7 with `Verify pass: none`.

Otherwise:

1. **Write the findings file.** Put every finding in the draft (your own, Minor included, and each kept unique ponytail finding; never a ponytail overlap) in one file beside the review worktree, in the shape `spp findings merge` reads:

   ```json
   { "persona": "review-next", "findings": [{ "file": "src/a.ts", "line": 12, "title": "<what is wrong>", "severity": "critical|important|minor", "confidence": 90, "law": "[CLAUDE.md#Prose]", "body": "<what it breaks, and the fix>" }] }
   ```

   `title` is the finding line's "what is wrong" field and `law` its Law tag.
2. **Take the ids.** Run `spp findings merge <findings file> --json` (no `--verdict`, no `--verified`). Each merged finding's `id` is that finding's id from here on: the pass, the answers and the comment all use it. Note beside each draft line the id of the merged finding that holds it. Two of your findings the merge folded into one (same file, fewer than 5 lines apart) share that id and are settled by one answer.
3. **Write the diff** (`gh pr diff "$PR"`) to a file beside the review worktree.
4. **End your turn with the request**, and nothing else in the message. When you hold both seats, write the same lines down instead and run step 2 on them yourself, without ending your turn:

   ```text
   Verify pass: <n> findings
   <head checkout path>
   <diff file path>
   { "id": "F1", "file": "src/a.ts", "line": 12, "title": "...", "severity": "critical", "body": "..." }
   ```

   One JSON line per Critical and Important merged finding, its fields copied from the merge output; `<n>` counts those lines. Record nothing, post nothing, and keep the worktree, the findings file and the diff file.

## 2. Run the pass (caller)

When the reviewer's reply opens `Verify pass: <n> findings`, start one fresh read-only verifier per JSON line, all together. Each verifier's whole input is its one finding's JSON line, the head checkout path and the diff file path, as the reviewer agent's **A finding.** job reads them. Give it nothing else: not the other findings, not the reviewer's draft, not a worker's report, not your own view of the change.

Then send the same reviewer the verifiers' replies as they came, one per line, and nothing else. Return what the reviewer finally returns. When its resumed run ends and no reply arrived, ask it once: send the same reviewer one message asking for its final reply. Start no second reviewer and write no verdict of your own.

When you cannot start a verifier, send the reviewer `Verify pass: not run, <why>` instead.

## 3. Apply the answers (reviewer)

The caller's message resumes you here. An answer whose `id` and `title` match a finding settles it:

- `CONFIRMED` leaves the finding line as it is.
- `REFUTED` replaces the finding line, under the same verdict heading, with:

  ```text
  - REFUTED F<n> · <file:line> · <title> · <evidence>
  ```

  A refuted ponytail finding goes in the Ponytail comment instead, as `- REFUTED · <file:line> · <title> · <evidence>`, and is not promoted (`PONYTAIL.md` step 5).

A finding with no answer, a malformed answer, or one whose `title` differs counts as confirmed, so a doubt never removes a finding. Write it an answer of your own: `{ "id": "<id>", "title": "<title>", "answer": "CONFIRMED", "evidence": "no usable answer from the verifier" }`.

Write the settled answers, one per Critical and Important finding, to `answers.jsonl` beside the findings file, and run:

```bash
spp findings merge <findings file> --json --verified answers.jsonl > merged.json
```

The `counts.verify` of `merged.json` gives the comment's tally. On `Verify pass: not run, <why>`, every finding counts as confirmed, and you write no answers file.

## 4. Judge and write the comment (reviewer)

Each verdict is judged on the confirmed findings alone: a refuted one fails nothing, and a verdict whose only Critical or Important findings were refuted passes. A `- REFUTED` line does not start with a severity, so the Law tag `grep` in `SKILL.md` step 7 passes it and `spp retro` does not count it.

- Each Critical and Important finding line ends ` · R<R> F<n>`: the round and the id from step 1. Ids restart at `F1` every round, so the round is what lets a later round name the finding. `R` is 1 for the first review of this pull request and one more for each scoped re-review, so count this skill's comments already on the pull request that carry a `Verify:` line, and add one. This skill's comments are those of `gh pr view "$PR" --json comments` that open with `review-next (experimental): this review decides no gate.`.
- One line follows `Checks:`, one of:

  ```text
  Verify pass: confirmed <n>, refuted <n>
  Verify pass: none
  Verify pass: not run, <why>
  ```
