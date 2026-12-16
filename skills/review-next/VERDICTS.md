# Verdicts and findings

Steps 5 and 6 of the `review-next` skill, how to read the Laws, and the rules for writing a finding. [`SKILL.md`](SKILL.md) sends you here at step 2 for the Laws and again when you reach step 5. Whichever sent you, *Laws first* comes before anything else here.

## Laws first

Do this before your next read, whatever step you came in at and whatever the request says is already done: until every Law is read, open neither the diff nor any file the pull request changes. A reviewer who sees the diff first judges it against the part of each rule they happen to recall, not the whole rule.

1. Read the head checkout's `CLAUDE.md` or `AGENTS.md`, whichever exists, and find the Laws line in its Routing block.
2. Read in full every document on that line. A folder on the line stands for each file in it: list the folder and read every file. A repo with no Laws line falls back to the documents step 6's **Laws** item names.
3. Only then read the diff.
4. For each ADR whose scope the diff touches, quote its decision and check the diff keeps it. A finding that the diff contradicts an ADR carries that quote and the tag `[ADR-<nnnn>]`. An ADR the diff keeps adds no line to the comment.

## Step 5: Spec verdict

Slices and fixes only. Judge against the linked issue and its Epic when it has one, setting aside how good the code is. Each gap is **Missing** (asked for and absent, or claimed and not done), **Extra** (built without being asked) or **Misunderstood** (the right thing, built the wrong way).

- Each acceptance criterion holds, backed by a test that goes red if the change is reverted. A criterion carrying harden's already-covered mark is held by its named test instead. If it also says `break not run`, make the break yourself (call the Skill tool with "tdd" for how), undo it, and pass the criterion only when that named test turned red; any other outcome reports it unproven. A criterion that a test no longer exists is proven by Verify.
- Each Test scenario line maps to a test of its own.
- Each Assumption in the linked issue's `## Assumptions` whose `Evidence:` names `read` or `decided` holds on `HEAD`: for `read`, start at the place cited; for `decided`, the code must do what the quoted words decided. A false one is an Important finding tagged `[ticket#Assumptions]`, naming it and quoting its `If false:` line as what it breaks, whether the diff or the base made it false. A `proven` one is left to its test in Verify. No section, or `Assumptions: none, because <reason>`, gets no check and no finding.
- Nothing outside Files owned changed unless the body declares it with a reason that holds.
- Each Produces line ships under exactly its stated name and signature, and each Consumes line is imported under the name its producer published. A mismatch with no `Interfaces changed:` line is Important. A declared deviation is judged against its new signature and may only touch code inside this repo; when it changes a contract between repos, or a signature the Epic itself fixes, it is Critical.
- The Epic's Out of Scope is untouched. A `**Narrowed:**` line is approved scope; anything else the Epic promised that this slice owes and lacks is Missing.
- Verify passed on `HEAD`. Green on `HEAD` but red after the trial merge, or a conflict, is Critical: the slice breaks a sibling, so name the base commits it collides with.

What the diff cannot show (behaviour in unchanged code, a contract another Sub-issue holds) goes on a `Cannot verify:` line instead of widening the search.

## Step 6: Quality verdict

- **Correctness.** Logic errors, unhandled failure paths, races, data loss, security holes, on the lines the diff adds. Step outside the diff only to chase one specific risk (a contract that changed, state two paths share), and say what you read.
- **Tests.** They assert behaviour through the interface, they would fail without the change, and none is skipped or snapshot-only.
- **Depth.** Call the Skill tool with "codebase-design" and apply its `DEPTH-CHECK.md` to each module the pull request creates and each whose interface it reshapes, reporting each fired question at the gate severity it gives.
- **Laws.** The documents on the Routing block's Laws line. A repo without that line is judged by its `GLOSSARY.md`, `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md` and ADR folder, whichever exist. Where nothing is written down, a smell (a name that hides its job, duplicated logic, generality nobody asked for) is a Minor finding at most.
- **Scope.** A declared Interface deviation must have been needed; an unneeded one is Important and its fix is the signature the issue states.

Done when every module in scope has had the four Depth check questions and every Law on the line has been held against the diff. Then run the **Verify pass** with [`VERIFY.md`](VERIFY.md).

## Findings

Each finding is one line, in the shape the retro parses:

```text
- <Critical|Important|Minor> · [<source>#<id>] · <file:line> · <what is wrong> · <what it breaks> · <the fix, when it is not obvious>
```

Each Critical and Important finding line ends ` · R<R> F<n>`, as [`VERIFY.md`](VERIFY.md) step 4 says; the rule itself stays there.

- **Severity.** Critical: wrong behaviour, a missed requirement, data loss, a broken sibling. Important: the change cannot be trusted until fixed. Minor: polish. A verdict fails as soon as one confirmed Critical or Important finding sits under it. Four kinds of finding have a floor, a severity they are never rated below, in every kind of run. The floors add no check of their own: they rate a finding wherever a check raises one.
  - An acceptance criterion or a Test scenario with no test: at least Important. A criterion carrying harden's already-covered mark is held by its named test and is no finding.
  - A contradicted ADR: Critical.
  - An Out of Scope item that got built: at least Important.
  - A broken Law about the pull request body, its title or a commit title: at least Important. A squash merge writes the title and body to the base branch, where no later pull request can correct them.

  Something the linked issue itself demands is still a finding, marked *ticket-mandated*, for a person to settle; the mark never lowers its severity, which stays what the defect earns. A depth finding keeps the severity the Depth check's gate table gives it, and no floor raises it: a question 3 finding stays Minor.
- **Confidence.** Report only what you can pin to a line and a concrete failure and are at least 80% sure of. Drop old problems the change did not touch (Depth check question 3 aside), lint and type-checker territory, taste, and lines carrying a deliberate suppression.
- **Law tag.** The bracket names the Law the finding enforces. `source` is a document as the Laws line writes it (`[CLAUDE.md#Prose]`), `ADR-<nnnn>`, `epic` with the decision's name, `ticket` with the section (`[ticket#Interfaces]`), `cited` with the cited document's heading, `skill` with this skill's rule (`[skill#Ticket section]`), or `none` when no written rule covers it. `[none]` is a judgement that no Law applies; it is never a missing tag.
