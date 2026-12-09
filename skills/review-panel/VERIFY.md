# The Verify pass for the panel

A Critical or Important finding counts toward the verdict only once a fresh verifier confirms it (ADR 0016). Minor findings are not verified: they never set a verdict. You run this from step 6 of `SKILL.md`, between the first cut and the verdict merge.

## 1. Start the verifiers

For each finding in `$PANEL_DIR/cut-$R.json` whose `severity` is `critical` or `important`, start one fresh read-only reviewer, all at once, with this sentence as its whole input:

> Verify pass for pull request `<PR>`. The finding: `<the finding's id, file, line, title, severity and body from the cut, as one line of JSON>`. The head is checked out at `<the throwaway worktree's path>`, and the diff is `<diff path>`. Read those and nothing else, try to refute the finding, and reply with your answer JSON only.

The diff path is `$PANEL_DIR/diff.patch` in round 1 and `$PANEL_DIR/fix-$R.patch` from round 2, the same view the round's Personas had. From round 2, move the throwaway worktree to `NEW` first: `git -C <worktree> checkout --detach "$NEW"`.

The verifier never sees a Persona's name, confidence or reasoning, the spec, or another finding. With no way to run reviewers at once, run them one after another, each in a fresh context. On Claude Code, `CLAUDE-CODE.md` names the call.

## 2. Keep the answers

A reply is kept when it is one JSON object with the finding's `id`, its `title` exactly as in the cut, `answer` `CONFIRMED` or `REFUTED`, and a non-empty `evidence`. Append each kept reply to `$ROUND_DIR/verified.jsonl` as one line.

A reply that is not is asked for once more. For a verifier that fails twice, write this line for it, so a doubt never removes a finding, and list its id in Coverage as `Verifier did not answer`:

```json
{"id":"<id>","title":"<title>","answer":"CONFIRMED","evidence":"verifier did not answer"}
```

The panel never edits an answer, and never answers a finding itself except by that fallback. When the verdict merge refuses the file (exit 1), fix the line its stderr names by asking that verifier again; never change its `answer`.

Done when every Critical and Important finding in the cut has exactly one line in `$ROUND_DIR/verified.jsonl`.
