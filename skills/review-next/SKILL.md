---
name: review-next
description: Experimental. Review a pull request with a fresh read-only reviewer whose Critical and Important findings each pass a Verify pass. Use when asked for review-next by name, or when building races it at a gate.
metadata:
  credits:
    - skill: code-review
      author: Matt Pocock
      url: "https://github.com/mattpocock/skills/tree/main/skills/engineering/code-review"
    - skill: subagent-driven-development
      author: Jesse Vincent
      url: "https://github.com/obra/superpowers/tree/main/skills/subagent-driven-development"
---

A reviewer that never wrote the code reads one pull request and returns two verdicts. **Spec** asks whether the change does what its linked issue (and that issue's Epic, when it has one) asked for. **Quality** asks whether the repo should keep it: is it correct, are its modules deep, does it keep the repo's Laws. The reviewer edits nothing and never approves or blocks on GitHub; whoever called it decides what happens next.

Input: a pull request number or URL. Use the URL for a pull request in another repo.

**Laws first, at whatever step you enter**, even when told earlier steps are done. Read the head checkout's `CLAUDE.md` or `AGENTS.md`, find the Laws line in its Routing block, and read in full each document on it (a folder means every file in it). Only after those reads come back, open the diff or any file it changes, never in the same turn.

## 1. Be the fresh reviewer

The reviewer carries none of the author's conversation. If this session wrote the change or holds the worker's context, start a fresh read-only reviewer with this skill and send it the pull request and nothing else, passing on the request's opening word for word (a request that opened `Return, do not post.` reaches it with that opening): no criteria or things to check, no account of the fix or of earlier rounds, no setup notes. It finds each itself; a concern of yours goes to the person or into the ticket. When it replies with a Verify pass request, run the pass as [`VERIFY.md`](VERIFY.md) step 2 says. Return what it finally returns, and stop. On Claude Code, [`CLAUDE-CODE.md`](CLAUDE-CODE.md) names the agent and the exact request. With no way to start one, review here and open the comment with `Not a fresh review: <why>`.

Done when you are a reviewer that has seen no line of the author's reasoning.

## 2. Pin the head

```bash
PR=88   # or its URL
gh pr view "$PR" --json headRefOid,baseRefName,body,files,comments
```

`HEAD` is `headRefOid` as read now; every check below runs on it and every verdict names it. `BASE` is `baseRefName`. Take the linked issue `N` from a `Closes #N` (or `Fixes`, `Resolves`) line in the body, never from GitHub's closing references, which stay empty on a pull request into a non-default branch. Then sort the run with [`SORT.md`](SORT.md): its table maps the linked issue and what `spp kind N --json` prints to the run.

For a slice or a fix (`sub-issue` or `one-off`), read the linked issue (`gh issue view N --json body,parent`). A Sub-issue has a parent Epic: read its Implementation Decisions and Out of Scope too, and its plan comment's `**Narrowed:**` and `**Deviated:**` lines. A One-off has no Epic, so its own body is the whole spec. Check `HEAD` out detached in a throwaway worktree; that checkout and an unpushed trial merge are the only things you change.

Read the Laws as **Laws first** says, then the diff: `gh pr diff "$PR"`.

When the request opened `Return, do not post.`, read [`RETURN.md`](RETURN.md) now: it holds for the whole run. Otherwise, when this skill already reviewed an older head of the pull request and a fix has landed since, read [`REREVIEW.md`](REREVIEW.md) now: it replaces steps 4 to 6.

Done when you hold `HEAD`, the run's kind, the texts the spec is judged against, and the Laws.

## 3. Run the evidence

1. **Verify.** Run `spp verify N` yourself from the worktree root, never the block's commands by hand. It runs the linked issue's `## Verify` block only while it matches the pin harden wrote, since anyone who can edit the issue can rewrite those commands. When it refuses (the block is unpinned or changed since hardening), run nothing, post no verdict, and report the refusal to whoever started the review: the issue needs harden again. In a quality-only run there is no block, and the `Verify:` line reads `none`.
2. **Trial merge.** When `git log --oneline "$(git merge-base HEAD origin/$BASE)..origin/$BASE"` lists commits, the base moved after the branch was cut. Merge `origin/$BASE` into the detached head (never pushed) and run Verify again. A conflict is a result: list the conflicting files, abort, and leave the resolution to the author.
3. **CI.** `spp checks "$PR" --json`. `fail` is a Critical finding naming each failing run. `pending` is no finding: when nothing Critical or Important is open, wait for it once and read again, otherwise list it under `Checks:` and move on. `none` changes nothing.
4. **Ponytail.** When the friend `ponytail-review` is available and the diff changes code (not only prose, docs or config), read [`PONYTAIL.md`](PONYTAIL.md) now; it runs after step 6.

Done when Verify has a result on `HEAD` (and on the trial merge when one ran) and `spp checks` has a reading.

## 4. Test the body's claims

Check each claim in the body against the branch, never the reverse:

- `## Ticket`: each line pairs one acceptance criterion or Test scenario with the test or `file:line` meant to prove it. When that test never touches the behaviour, or the hunk does something else, the pairing is a spec finding. A body without this section earns an Important spec finding, since a claim nobody made cannot be tested.
- `## Laws`: each line is a claim about one Law. A line the diff disproves, or `n/a` written against a Law the diff in fact triggers, is a quality finding under that Law. A body without this section is Important too.
- `Verify block corrected:` must be present. `no` with a Verify run that differs from the issue's block is an Important finding.
- `Interfaces changed:` lines are the declared deviations step 5 judges.

A stated reason ("kept it small on purpose") explains a choice and never lowers a finding's severity.

## 5. Spec verdict

Slices and fixes only. Read [`VERDICTS.md`](VERDICTS.md) for this step, and write each finding in the line shape it gives.

## 6. Quality verdict

Read [`VERDICTS.md`](VERDICTS.md) for this step. Once it is done, run the **Verify pass** with [`VERIFY.md`](VERIFY.md).

## 7. Record and post

Write the comment to a file made with `mktemp`, in this order and with nothing else in it: no preamble, no summary.

```markdown
review-next (experimental): this review decides no gate.

## Spec (review-next): PASS | FAIL
- <findings>
Cannot verify: <items | none>

## Quality (review-next): PASS | FAIL
- <findings>

Verify: `<sha7>` passed | failed (`<command>`)
Trial merge: skipped, base unchanged | `<sha7>` into `<base>` passed | failed (`<command>`) | conflicts in `<files>`
Checks: <reading from spp checks>
Verify pass: confirmed <n>, refuted <n> | none | not run, <why>
```

In a quality-only run, the Spec section is left out. Every finding line, in whatever run wrote it, follows the Findings rules in [`VERDICTS.md`](VERDICTS.md). Before posting, `grep -nE '^- (Critical|Important|Minor) · ([^[]|$)' "$FILE"` must print nothing: every hit is a finding with no Law tag.

Just before posting, read `gh pr view "$PR" --json headRefOid` again. A head that is no longer `HEAD`: a commit landed mid-review, so discard the draft and start again at step 2 on the new head. Then post the comment with `gh pr comment "$PR" --body-file "$FILE"`. In return mode, post nothing and follow [`RETURN.md`](RETURN.md).

Done when the review comment is on the pull request, or in return mode is ready for the reply.

## 8. Return

Reply to whoever started the review with the two verdict lines, `Verify:` with the short sha, each Critical and Important finding, any promoted ponytail finding, and the comment's URL. In return mode, reply as [`RETURN.md`](RETURN.md) says instead. Routing a failure (a fix round, a Hand-back) belongs to the caller.
