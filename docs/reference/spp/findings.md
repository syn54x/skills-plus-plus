`spp findings merge <file...> [--json] [--verdict <round> ...] [--verified <file> | --race <file>] [--fix-diff <file>]` merges the review panel's Persona findings. Each
file is one [PersonaFindings](#personafindings). Findings under 80 confidence are dropped. The rest merge in two passes per file:
findings whose titles match once case and punctuation are ignored, less than 5 lines from the first of them, form a title cluster; then title
clusters whose first lines are less than 5 lines from the first line of the group they join fold into one finding
whatever their titles, so a defect that several Personas word differently counts once. A title cluster is never
split. The merged finding keeps the highest severity and every Persona, and its body ends with one
`Also reported as: <title> (<Persona>, line <line>)` line for each other title. Its Law tag is the speaking
finding's when that cites one. A tagged title (`ticket-mandated:`, `Candidate ADR:`, `Check after deploy:` or
`Terminology`) merges only with its own tag.
`--verdict` adds the panel's verdict over the merged list, as a last `Verdict:` line or, with `--json`, a `verdict`
key; from round 3 a FIX FIRST is written HUMAN DECISION. With `--json` it prints [PanelFindings](#panelfindings).
`--verified` names a JSON Lines file of Verify pass answers, one [Verification](#verification) per line (blank lines ignored),
each matched to a Critical or Important merged finding by its `id`. A REFUTED finding stays in the list, keeps its id
and counts toward no row of the verdict; a CONFIRMED one counts as before. Each answered finding gains
`verify: { answer, evidence }` and `counts` gains `verify: { confirmed, refuted }`; the text view ends each answered
finding with a `  Verify: <answer> <evidence>` line and adds `Verified: confirmed <n>, refuted <n>` after the dropped
count. A finding with no answer counts as it does without `--verified`, whether `--verified` is absent or answers only
some findings. Without `--verified`, stdout is unchanged.
`--fix-diff` names the patch of the fixes the round reviewed: each merged finding with any of its findings on a line
that patch added or changed, and not merged with a `recheck-` file's finding, records a `fix-regression` Signal (the Signal gates apply),
and a line on stderr says whether it was recorded. Each merge with `--fix-diff` also records one run of
`implement-issue` step `fix round`, which is what the fix-regression rate is counted over. The run is named by the
patch's content, `fix diff <hash>` (the first 12 hex characters of its SHA-256), after `pull request <N>` when the
patch sits in the panel's `spp-panel-<N>` folder, so merging the same round again records no second run. stdout, the `--json` shape and the exit code do not change.
`--race <file>` puts a raced gate's two reviews in one list. The positional files are today's review (the Personas'
files, or one file with `"persona": "review"` written from the review comment's finding lines). `<file>` is
`review-next`'s side: the `--json` output of `spp findings merge` over its own findings, with `--verified` when its
Verify pass ran; only its `findings` key is read, and each entry needs `id` (`F<n>`), `file`, `line`, `title`,
`severity` and `body`. Today's findings come first, exactly as without `--race`, each with a `source`. A
`review-next` finding is shared with a today's finding on the same file whose `line` differs by fewer than 5 and
whose title carries the same tag; the nearest line takes it, then the lower id. A shared finding is today's, its
own fields unchanged, with `"source": "both"`, `next` naming the `N<n>` ids it took (`N<n>` for that file's `F<n>`)
and `nextFindings` holding each one's own `id`, `line`, `severity`, `title`, `body`, `law` and `verify`, so either
side can send it to the author and neither side's answer lands on the other. A today's finding that took none has `"source": "review"`. Each `review-next` finding
no today's finding took follows, in the file's order, with its id rewritten `N<n>` and `"source": "review-next"`.
`counts` gains `source: { review, review-next, both }` over the whole list; `counts.severity`, `counts.persona`,
the verdict and `--fix-diff` stay today's alone. `--race` needs `--json` and does not take `--verified`. Without
`--race` no finding has a `source`.

## Functions

### run()

```ts
function run(args): Promise<number>;
```

Merges Persona findings files and, with `--verdict`, gives the panel's verdict.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args` | `string`[] | `merge`, one or more findings files, `--json` for the [PanelFindings](#panelfindings) shape, and for a verdict `--verdict <round>` with `--spec pass\|fail`, `--coherence pass\|fail`, `--verify pass\|fail`, `--checks pass\|fail\|pending\|none` and optionally `--missing name,name` (Personas that never reported). Apart from those, `--fix-diff <file>` records fix regressions as described above, and `--verified <file>` gives the Verify pass's answers, one [Verification](#verification) per line; a finding with no answer counts as it does without `--verified`. With `--json` and no `--verified`, `--race <file>` adds `review-next`'s findings, each finding marked with its `source`. |

#### Returns

`Promise`\<`number`\>

0 when it printed the merged list; 2 on a usage error (`--race` without `--json` or with `--verified`
  included), with the usage on stderr; 1 when a file cannot be read (the `--fix-diff` patch, the `--verified`
  answers and the `--race` file included), does not hold Persona findings, holds a bad answer line, or is a `--race`
  file with no `findings` list or an entry missing a needed field, with the reason, naming the file, on stderr and
  nothing on stdout.

#### Example

```bash
spp findings merge correctness.json security.json --json
spp findings merge *.json --verdict 1 --spec pass --coherence pass --verify pass --checks pass --verified answers.jsonl
spp findings merge "$ROUND_DIR"/*.json --fix-diff "$PANEL_DIR/fix-2.patch"
spp findings merge review.json --json --race next-merged.json --verdict 1 --spec pass --coherence pass --verify pass --checks pass
```

## Variables

### USAGE

```ts
const USAGE: string;
```

The usage text `spp findings --help` prints.

```text
usage: spp findings merge <file...> [--json] [--verified <file> | --race <file>] [--fix-diff <file>]
         [--verdict <round> --spec pass|fail --coherence pass|fail --verify pass|fail
          --checks pass|fail|pending|none [--missing name,name]]
Each file is { "persona": NAME, "findings": [{ file, line, title, severity, confidence, law?, body }] }.
Findings under 80 confidence are dropped. On one file, findings whose titles match (case and punctuation ignored)
merge within 5 lines of the first of them; then those title groups merge whatever their titles when a group's first line is within 5 lines of
the first line of the merged group. The result keeps the highest severity and every persona, with an
"Also reported as: <title> (<persona>, line <line>)" line in the body for each other title. A title that starts
ticket-mandated:, Candidate ADR:, Check after deploy: or Terminology merges only with findings that start the same
way. --json prints { findings, counts: { severity, persona } }.
--verdict adds the panel's verdict (MERGE, FIX FIRST or HUMAN DECISION) as a last "Verdict:" line, or a "verdict"
key with --json. <round> is 1 for the first panel; from round 3 a FIX FIRST is written HUMAN DECISION. The other
flags are the readings the verdict also depends on; --missing names Personas that never reported.
--verified <file> holds the Verify pass's answers, one JSON object per line (blank lines ignored):
{ "id": "F2", "title": <the finding's title>, "answer": "CONFIRMED" | "REFUTED", "evidence": <file:line or command> }.
Each answers one critical or important finding; a REFUTED one stays listed but counts toward no verdict. --json adds
"verify": { answer, evidence } to each answered finding and counts.verify { confirmed, refuted }; the text view adds
"  Verify: <answer> <evidence>" lines and a "Verified: confirmed <n>, refuted <n>" line. A bad line exits 1 naming
the file and line. A finding with no answer counts as it does without --verified.
--fix-diff <file> is the patch of the fixes made since the previous round. A merged finding with any of its findings
on a line it added or changed, and not merged with a finding from a recheck-* file, records a fix-regression Signal; stderr gets one
"fix-regression <id> recorded" or "fix-regression <id> not recorded: <reason>" line per such finding.
--race <file> (needs --json, not --verified) adds review-next's findings at a raced gate: <file> is the --json output
of spp findings merge over review-next's own findings. Today's findings print first, as without --race, each with
"source": "review", or "both" when a review-next finding on the same file, fewer than 5 lines away and under the same
title tag, folds into it (the nearest line takes it, then the lower id); a "both" finding keeps today's fields and
gains "next": ["N1", ...] and "nextFindings": [{ id, line, severity, title, body, law?, verify? }], review-next's own
facts per N id. Each review-next finding left over follows as N<n> (its F<n>)
with "source": "review-next". counts gains source { review, review-next, both }; the verdict counts today's alone.
```

## Type Aliases

### PanelFindings

```ts
type PanelFindings = object;
```

The panel's findings after the merge: the `--json` shape of `spp findings merge`.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-findings"></a> `findings` | [`Merged`](#merged)[] \| [`RacedFinding`](#racedfinding)[] | The merged findings, most severe first, then by file and line; the ids follow this order. With `--race`, each is a [RacedFinding](#racedfinding) and the unshared `review-next` findings follow. |
| <a id="property-counts"></a> `counts` | `object` | How many merged findings carry each severity, and how many name each Persona (today's findings only); with `--verified`, how many answers confirmed and refuted; with `--race`, how many findings of the whole list each review raised. |
| `counts.severity` | `Record`\<`string`, `number`\> | - |
| `counts.persona` | `Record`\<`string`, `number`\> | - |
| `counts.verify?` | `object` | - |
| `counts.verify.confirmed` | `number` | - |
| `counts.verify.refuted` | `number` | - |
| `counts.source?` | `Record`\<[`Source`](#source), `number`\> | - |
| <a id="property-verdict"></a> `verdict?` | [`PanelVerdict`](#panelverdict) | The panel's verdict, present only with `--verdict`. |

***

### Severity

```ts
type Severity = "critical" | "important" | "minor";
```

How much a finding matters.

***

### Finding

```ts
type Finding = object;
```

One finding as a Persona reports it.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-file"></a> `file` | `string` | The file it is about. |
| <a id="property-line"></a> `line` | `number` | The line in that file. |
| <a id="property-title"></a> `title` | `string` | A one-line title. |
| <a id="property-severity"></a> `severity` | [`Severity`](#severity) | How much it matters. |
| <a id="property-confidence"></a> `confidence` | `number` | 0 to 100; under 80 the finding is dropped. |
| <a id="property-law"></a> `law?` | `string` | The Law tag it cites, if any. |
| <a id="property-body"></a> `body` | `string` | The finding's text. |

***

### PersonaFindings

```ts
type PersonaFindings = object;
```

One Persona's findings file, the input of `spp findings merge`.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-persona"></a> `persona` | `string` | The Persona's name. |
| <a id="property-findings-1"></a> `findings` | [`Finding`](#finding)[] | Everything it found. |

***

### Merged

```ts
type Merged = object;
```

A finding after the merge, standing for every Persona finding it absorbed.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `string` | `F1`, `F2` and so on, in the merged list's order: most severe first, then by file and line. |
| <a id="property-file-1"></a> `file` | `string` | The file it is about. |
| <a id="property-line-1"></a> `line` | `number` | The line in that file. |
| <a id="property-title-1"></a> `title` | `string` | A one-line title. |
| <a id="property-severity-1"></a> `severity` | [`Severity`](#severity) | The highest severity among the findings merged into it. |
| <a id="property-personas"></a> `personas` | `string`[] | Every Persona that reported it. |
| <a id="property-law-1"></a> `law?` | `string` | The Law tag it cites, if any. |
| <a id="property-body-1"></a> `body` | `string` | The finding's text. |
| <a id="property-verify"></a> `verify?` | `object` | The Verify pass's answer, present only when one was given for this finding. |
| `verify.answer` | [`Verification`](#verification)\[`"answer"`\] | - |
| `verify.evidence` | `string` | - |

***

### Verification

```ts
type Verification = object;
```

One Verify pass answer, one JSON object per line of the `--verified` file: the verifier's reply on one Critical or
Important merged finding, which it names by `id` and repeats the `title` of. A REFUTED finding counts toward no verdict.

#### Properties

| Property | Type |
| ------ | ------ |
| <a id="property-id-1"></a> `id` | `string` |
| <a id="property-title-2"></a> `title` | `string` |
| <a id="property-answer"></a> `answer` | `"CONFIRMED"` \| `"REFUTED"` |
| <a id="property-evidence"></a> `evidence` | `string` |

***

### PanelVerdict

```ts
type PanelVerdict = "MERGE" | "FIX FIRST" | "HUMAN DECISION";
```

The panel's verdict: FIX FIRST when a reading failed, a Persona never reported or a critical finding that is not
ticket-mandated stands (HUMAN DECISION from round 3 on); else HUMAN DECISION when an important finding stands, the checks are pending or a
finding is ticket-mandated; else MERGE.

***

### Source

```ts
type Source = "review" | "review-next" | "both";
```

Which review raised a finding at a raced gate: today's review, `review-next`, or both.

***

### NextSide

```ts
type NextSide = object;
```

`review-next`'s side of a shared finding, as that review raised it: its own `N<n>` id, line, severity, words, Law
tag and Verify pass answer. The file is the shared finding's.

#### Properties

| Property | Type |
| ------ | ------ |
| <a id="property-id-2"></a> `id` | `string` |
| <a id="property-line-2"></a> `line` | `number` |
| <a id="property-severity-2"></a> `severity` | [`Severity`](#severity) |
| <a id="property-title-3"></a> `title` | `string` |
| <a id="property-body-2"></a> `body` | `string` |
| <a id="property-law-2"></a> `law?` | `string` |
| <a id="property-verify-1"></a> `verify?` | [`Merged`](#merged)\[`"verify"`\] |

***

### RacedFinding

```ts
type RacedFinding = Merged & object;
```

One finding of the raced list. A today's finding keeps its `F<n>` id; one only `review-next` raised is `N<n>`, `n`
being its `F<n>` in `review-next`'s own list. A `both` finding is today's finding as today's review raised it, with
`next` naming the `N<n>` ids folded into it and `nextFindings` holding each one's own facts in that order; a
`review-next` answer stays on its side and never reaches today's `verify`.

#### Type Declaration

| Name | Type |
| ------ | ------ |
| `source` | [`Source`](#source) |
| `next?` | `string`[] |
| `nextFindings?` | [`NextSide`](#nextside)[] |
