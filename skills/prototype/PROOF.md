# Proof prototype

A **Proof prototype** settles one claim about behaviour that only a run can show: how two concurrent calls interleave, whether a rollback undoes a write. The question is the claim itself, in one sentence. The judge is one command, red without the proposed change and green with it, and no person gives a verdict. Questions a person must judge belong in [`LOGIC.md`](LOGIC.md) or [`UI.md`](UI.md).

Running example: the epic board shows each Sub-issue's latest note. The claim is "ordering same-second notes by arrival makes the later-posted one the latest."

## Check there is a shell

The judge is a command, so the proof needs a shell to run it. With no shell, build nothing: tell your caller that no Proof prototype was built and that the claim is still unchecked.

Done when you have a shell, or your caller has been told there is none.

## Write the test, see it red

Cut `prototype/<slug>` from the branch the proposed change would start from, `prototype/same-second-notes` for the example. The first commit adds only the test: one test that asserts the claim, run by one command.

```bash
node --test spp/test/notes.test.ts
```

For the example, the test posts two notes stamped with the same second and asserts that the later-posted one is the latest. Run the command on this commit. Red counts only when the test fails on its own assertion about the claim. A failure from an import, a typo or a missing fixture is not red yet: fix the test, amend the commit, and run again.

Done when the first commit holds only the test and the command fails on the test's assertion about the claim.

## Make the change, see it green

The second commit adds the smallest change that makes the claim true, here ordering notes of the same second by arrival. The test and this change are the only code written: no abstraction, no polish, and nothing outside what the command needs. Run the same command, unchanged.

A reader can check out either commit and repeat the run, so neither may depend on anything left uncommitted.

Done when the second commit holds the change and the same command passes on it.

## Record and push

The record is the last commit's message. It gives the claim, the command, and the short SHA and result of each run:

```text
prototype: same-second notes are ordered by arrival

Claim: ordering same-second notes by arrival makes the later-posted one the latest.
Command: node --test spp/test/notes.test.ts
Red: 1a2b3c4, the test failed on its assertion (exit 1)
Green: this commit, 1 passed (exit 0)
```

A commit cannot hold its own SHA, so the green run names "this commit"; wherever the proof is cited, give its short SHA (`5d6e7f8` here) from the pushed branch. Push the branch and name it wherever the proof is cited. It never merges and never gets a pull request.

Done when the pushed branch's last commit message gives the claim, the command and both runs.

## When the command stays red

If the command is still red with the change in place, the claim is false as stated. Record that the same way, with the second run's result as red, and push the branch so the evidence survives. A proof that stays red is never cited as proof: tell your caller the claim is false and what the run printed.

Done when the red-red record is pushed and your caller knows the claim failed.

## What crosses over

The test crosses to the real branch, rewritten test-first by whoever builds the change, so it is seen red there on its own. The prototype's commits never cross: no cherry-pick, no merge.
