`spp wave` plans the next Wave, and records waves, their pull requests, the review panel's rounds and the outcome
of each review finding on the Epic's one `<!-- sdd-wave -->` comment.

Its forms:

- `spp wave plan <epic> [--max N] [--running T,...] [--json]` runs the parallel safety check over the ready
  Sub-issues: Files owned that overlap in one repo, and Consumes and Produces pairs across repos. Work in flight
  (claimed, assigned or with its pull request open, until it merges) takes part too, so a ready ticket that overlaps
  it stays held. `--running` names the tickets the build started a worker on, until that worker reports back; spp
  holds each, in any state until it lands, with the reason `running, its worker has not reported back`, and holds a
  ready ticket that overlaps one.
  It prints the tickets that can run together (at most `--max`, default 4) and the held ones with why; with `--json`
  it prints [WavePlan](#waveplan). It writes nothing.
- `spp wave <epic> add --n N --tickets ... --workers ... --started ISO8601 --edges ...` records a Wave, replacing
  any wave with the same `--n`.
- `spp wave <epic> pr --ticket T --pr URL|#n` records a pull request on the last wave holding `--ticket`, in any
  of its forms: a number in the Epic's repo, `owner/repo#N` or the issue URL.
- `spp wave <epic> panel [--pr URL] --round R --verdict V [--report URL] ...` records a review panel round,
  replacing the entry with the same `--pr` and `--round`. `--pr` is the main-gate pull request the round reviewed,
  as its URL (`https://github.com/<owner>/<repo>/pull/<n>`, since a bare number is ambiguous across a Multi-repo
  epic's repos; anything else is a usage error), so each repo's pull request keeps its own round 1. A call with no
  `--pr` keys the round among the entries with no `pr`, as the trailers written before `--pr` hold them. The comment
  lists the entries with no `pr` first, then each pull request's rounds in round order, pull requests in URL order.
- `spp wave <epic> outcomes --gate slice|main --pr URL --round R [--merged <file>] [--set F1=fixed,N2=dismissed]`
  records what became of each review finding at one gate (a Slice gate or the Main gate), on one pull request, in
  one round, so a hit rate (how many raised findings turned out real) can be computed over Epics. `--merged` takes
  the `--json` output of `spp findings merge ... --verified` and records each finding that carries `verify` as
  `confirmed` or `refuted`; a finding with no `verify` (a Minor one) is not recorded. A raced gate's `--merged`
  file, the output of `spp findings merge ... --race`, is told by a `source` on any finding: every finding in it is
  recorded, Minor ones included, with its `source` (`review`, `review-next` or `both`), `file`, `line` and, on a
  shared finding, the `N<n>` ids it took in `next` and, in `nextFindings`, review-next's side of each with its own
  `id`, `severity`, `title`, `outcome` and `line`. Each side's outcome follows its own answer: `confirmed` or
  `refuted` when it carries `verify` and `raised` when it does not, so a review-next answer never marks today's
  finding. The file is read as `spp findings merge` writes it, and an entry missing a field, any other `source` or
  any other answer exits 1 naming the file. `--set` marks findings already
  recorded for that gate, pull request and round `fixed` or `dismissed`, by `F<n>` or by `N<n>`: an `N<n>` names
  the recorded finding with that id or review-next's side with that id in a shared finding's `nextFindings` (on an
  entry recorded before `nextFindings`, the shared finding whose `next` holds it). A `--merged` write replaces the
  whole entry with the same gate, `pr` and round, and a `--set` write changes only the findings it names. A `--set`
  that changes an outcome on a raced entry also appends a line to the checkout's race log, so the pull request's
  Race record is pending again (`spp race pending`) and the next `spp race file` rebuilds it from the outcomes now
  on the comment; when the checkout's repository cannot be told, a line on stderr says the record was not reopened
  and the exit stays 0. Entries
  list `slice` before `main`, then by `pr` URL, then by round. A raced gate's line ends with its `raised` count
  first and the three source counts last, as in `Slice gate round 1 on acme/shop#31: raised 2, confirmed 1,
  refuted 1, fixed 0, dismissed 0; review 1, review-next 1, both 1`: the outcome counts take every side, the
  source counts every finding. The record holds no finding body and no code.

Waves, panel rounds and outcome entries are lists inside the comment's data trailer, so a retried call replaces its own entry and
never duplicates one. The writing forms print the comment's URL, and take `--by "<skill> <step>"`: the trailer's
`by` records the write's maker, build or the skill and step `--by` names.

## Functions

### run()

```ts
function run(args): Promise<number>;
```

Plans the next Wave, or records a wave, a pull request, a panel round or a gate's finding outcomes on the wave
comment.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args` | `string`[] | `plan <epic>` with `--max N`, `--running` with the tickets whose workers the build started and that have not reported back, and `--json` for the [WavePlan](#waveplan) shape; or the Epic (an issue number in the current repo or an issue URL), then `add`, `pr`, `panel` or `outcomes` and that form's flags. |

#### Returns

`Promise`\<`number`\>

0 when the plan is printed or the comment written; 2 on a usage error (a `pr` for a ticket no wave holds
  included, and an `outcomes` `--set` naming a finding no entry holds), with the usage on stderr; 1 when `gh` fails,
  the stored trailer does not decode or an `outcomes` `--merged` file cannot be used (the reason names the file), on
  stderr.

#### Example

```bash
spp wave plan 197 --max 3 --json
spp wave 197 add --n 1 --tickets 200,201 --workers w1,w2 --started 2026-11-02T09:00:00Z --edges none
spp wave 197 panel --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --verdict MERGE
spp wave 197 outcomes --gate slice --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --merged merged.json
spp wave 197 outcomes --gate slice --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --set F1=fixed,N2=dismissed
```

## Variables

### USAGE

```ts
const USAGE: string;
```

The usage text `spp wave --help` prints.

```text
usage: spp wave plan <epic> [--max N] [--running 101,owner/repo#7] [--json]
       spp wave <epic> add  --n N --tickets 101,owner/repo#7 --workers w1,w2 --started ISO8601
                             --edges "104<103,owner/repo#7<101" | --edges none
       spp wave <epic> pr    --ticket 101|owner/repo#7 --pr URL|#n
       spp wave <epic> panel [--pr https://github.com/owner/repo/pull/N] --round R
                             --verdict "FIX FIRST"|"HUMAN DECISION"|MERGE [--report URL]
                             [--severity critical=1,important=2,minor=3] [--persona name=count,...] [--dropped D]
       spp wave <epic> outcomes --gate slice|main --pr https://github.com/owner/repo/pull/N --round R
                             [--merged <file>] [--set F1=fixed,N2=dismissed]
wave plan prints the ready tickets that can run together (at most --max, default 4) and the held ones with why;
a ready ticket that overlaps work in flight (claimed, assigned or with its PR open) is held until that merges;
--running names the tickets the build started a worker on, until that worker reports back; spp holds each, in any
state until it lands, as "running, its worker has not reported back", and holds a ready ticket that overlaps one.
wave add replaces every wave with the same --n; wave panel replaces the entry with the same --pr and --round, so each
pull request of a Multi-repo epic keeps its own rounds (--pr takes the pull request URL, never a bare number, and
without it a round is keyed among the rounds with no PR; a round shown but never posted has no --report and renders unposted);
wave outcomes records each finding's outcome at one gate (slice or main) on one pull request in one round: --merged takes the
--json output of spp findings merge ... --verified and records every verified finding as confirmed or refuted, replacing
the entry with the same gate, --pr and --round; a raced gate's --merged file (the --race output, whose findings carry
a source) records every finding with its source (review, review-next or both), file, line and next, and each shared
finding's review-next sides in nextFindings, each side as confirmed, refuted, or raised when no verifier answered it;
--set marks findings already recorded fixed or dismissed, by F<n> or by an N<n> that is a review-next finding or a
review-next side of a shared finding (at least one of --merged and --set is
needed, --pr takes the pull request URL, and a --merged file that cannot be used exits 1); a --set that changes a
raced entry's outcome makes that pull request's Race record pending again, to be filed afresh;
wave pr records the PR on the last wave whose tickets hold --ticket, in any of its forms (number, owner/repo#N, URL).
A wave ticket is a number, owner/repo#N or an issue URL, stored and rendered as given.
add, pr, panel and outcomes take --by "<skill> <step>", which records the write as that skill's (default build), the rest as its step.
```

## Type Aliases

### GateOutcomes

```ts
type GateOutcomes = object;
```

What became of each review finding at one gate, on one pull request, in one round. `gate` is `slice` (a slice or fix
pull request into the integration branch) or `main` (the Epic's pull request to main). Stored in the wave comment's
trailer under `outcomes`, one entry per gate, `pr` and round.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-gate"></a> `gate` | `"slice"` \| `"main"` | - |
| <a id="property-pr"></a> `pr` | `string` | - |
| <a id="property-round"></a> `round` | `number` | - |
| <a id="property-findings"></a> `findings` | `object`[] | An entry is a raced gate's when its findings carry `source`; then each also carries `file` and `line`, and a `both` finding the `N<n>` ids it took in `next` and, in `nextFindings`, review-next's side of each with that side's own severity, title, line and outcome. A shared finding's own fields are today's side. `raised` means no verifier answered it and nobody has marked it yet. |

***

### WavePlan

```ts
type WavePlan = object;
```

The next Wave: the `--json` shape of `spp wave plan`. A ticket is its number, or `owner/repo#N` outside the Epic's repo.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-wave"></a> `wave` | `string`[] | The ready tickets that can run together, lower Layer and lower number first. |
| <a id="property-held"></a> `held` | `object`[] | The tickets left out, each with why. A ready ticket: a shared path, a Consumes and Produces pair, no Files owned, or a full wave. A ticket `--running` names, in any state until it lands: `running, its worker has not reported back`. |
