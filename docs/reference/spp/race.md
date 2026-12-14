`spp race` keeps what a Review race says about each raced pull request and reports it back to spp as a Race record.

- `spp race note <epic> --gate slice|main --pr <pull request URL> --round <R> --head <sha> --merged <file>
  --review-verdict <verdict> --next-verdict <verdict> [--review-tokens <n>] [--review-minutes <m>] [--next-tokens <n>]
  [--next-minutes <m>]` is run by `building` once per raced round, after both reviews have returned. It writes one
  note to the race log beside the Signal log, keyed by the checkout's repo, and nothing to GitHub. `<epic>` is the
  Epic's number in the current repo or its issue URL; `--head` is the commit both reviews read (7 to 40 hex
  characters); `--merged` is the file holding that round's `spp findings merge ... --json --race` output, of which
  each finding's id, source, severity, file, line, title and body are kept, with its first outcome (`confirmed` or
  `refuted` from its Verify pass answer, else `raised`). `<verdict>` is `name=value[,name=value...]`, with `spec`,
  `coherence` and `quality` each `pass` or `fail` and `panel` one of `MERGE`, `FIX FIRST` or `HUMAN DECISION`;
  `--review-verdict` is today's review's and `--next-verdict` is `review-next`'s. The tokens flags take a whole number
  and the minutes flags a number, each left out when the harness reports none. A second call for the same gate, pull
  request and round replaces the first.
- `spp race file <pull request URL> [--confirm <hash>]` builds one [RaceRecord](#racerecord) from every round noted for the
  pull request, each finding's outcome taken from the Epic's wave comment when it holds one for the same gate,
  pull request, round and id, and files it as the person's own comment on one issue per repo on
  syn54x/skills-plus-plus, by the Skill feedback rules.
- `spp race pending` lists the pending Race records of the checkout's repo, one per raced pull request with a round
  noted, or an outcome set on a raced entry with `spp wave <epic> outcomes --set`, since it was last filed. `spp feedback checkpoint` offers them after the Skill feedback candidates.
- `spp race skip <pull request URL>` drops a pull request's Race record for good, so no later round offers it again.
- `spp race totals` reads every filed Race record and prints, for the Slice gate and the Main gate, how many there are
  and, per review, the findings it raised that were fixed or turned out false alarms, and its cost, once for the
  records of trusted authors and once for everyone's. It computes no bar.

## Functions

### run()

```ts
function run(args): Promise<number>;
```

Notes a raced round, files a pull request's Race record, lists the pending ones or skips one.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `args` | `string`[] | `note <epic>` and its flags; `file <pull request URL>` with `--confirm <hash>`; `pending`, alone; or `skip <pull request URL>`. |

#### Returns

`Promise`\<`number`\>

For `note`: `noted <pull request URL> round <R>` and exit 0, with no `gh` call. Under `CI`, under
  Self-improvement mode Off or outside an Attended session it notes nothing, prints `spp race note: not recorded:
  <reason>` on stderr and exits 0, so a build never stops on it. A `--merged` file that cannot be read, is not JSON,
  has no `findings` list or holds a finding with no `source` of `review`, `review-next` or `both` exits 1 with a
  line naming the file, noting nothing.

  For `file`: the record holds the spp version, the gate, each review's verdict per round and its tokens and minutes
  summed over the rounds that recorded them (`null`, shown as not recorded, when none did), and per finding its
  source, severity, outcome and round. That is all under Self-improvement mode Anonymous, the text showing the
  findings as counts; Full Detail adds the repo, the pull request number, and per finding the head its round read,
  the path, the line and its words (the title, then the body with every fenced block taken out). The mode is the
  lower of the checkout's and the pull request's repo's. The comment starts with `<!-- spp-race-record -->`, then
  text showing every value, then a data trailer whose `key` (a keyed hash of the pull request URL) keeps one comment
  per pull request, so filing again rewrites it. It goes on the issue titled `Race records: <repo key>` (the
  lowercased `owner/repo` under Full Detail, a keyed hash of it under Anonymous) whose body starts with
  `<!-- spp-race/1 -->` and whose trailer holds `{ race: <repo key> }`, opened by the gh user or an OWNER, MEMBER
  or COLLABORATOR: the one this checkout last created or filed on while it is open, else the lowest-numbered one
  the title search returns. None found, it is created with the label `review-race` (created first if missing), or
  with no label when that create fails. Stdout starts with the outbound check's hits on the issue body (when one
  would be created) and the comment. Exit 0 when filed, last line `filed <pull request URL> <comment URL>
  created|existing`. Exit 3 under Submission mode Review with nothing written: `title: <title>` and the issue body,
  or `issue: <issue URL> (by <author>)`, a blank line, the comment, then `confirm: <hash>`; the same command with
  `--confirm <hash>` files that text, and a stale hash previews again. Auto files at once, falling back to Review
  with a line on stderr when either repo is private. Exit 2 when the outbound check blocks, nothing written. Exit 1
  with one `spp race file: <reason>` line under `CI`, outside an Attended session, in a worker's checkout, under
  Off, for a pull request with no note, or on a failing `gh` call.

  For `pending`: one `<pull request URL> <gate> <epic issue URL>` line per pull request that holds a note, or an
  outcome set on its raced wave entry after a note, later than the last time it was filed and was never skipped, in the order of each one's first note, and nothing when none is
  pending. Exit 0 either way. It reads only the local race log and makes no `gh` call, so it runs anywhere; a
  checkout with no origin remote exits 1 with one `spp race pending: <message>` line on stderr.

  For `skip`: `skipped <pull request URL>` and exit 0, after which no later round offers that pull request again.
  A pull request the race log holds no note for exits 1 with `spp race skip: no Race record noted for <pull request
  URL>` on stderr. It posts nothing, so it runs anywhere.

  For `totals`: it reads every issue on syn54x/skills-plus-plus (open or closed, whoever opened it, labelled or not)
  whose title starts with `Race records: ` and whose body starts with `<!-- spp-race/1 -->`, and on each every comment
  (whoever wrote it) that starts with `<!-- spp-race-record -->`, every page of both. One author's comments with the
  same record `key` count once, the latest winning, so a pull request filed on two issues is not summed twice. Every
  author's records count, and those whose author is the gh user or an OWNER, MEMBER or COLLABORATOR are also
  totalled apart (ADR 0009's exception for Race records). Stdout is a `Slice gate: <n> Race record(s), <t> from
  trusted authors` block then a `Main gate:` block, each with two `review` lines and two `review-next` lines reading
  `fixed <n>, false alarms <n>, cost <n> tokens, <m> minutes`, the first ending ` (trusted authors)` and the second `
  (everyone)`, then one line saying what the columns hold. A finding counts as fixed when its outcome is `fixed` and
  as a false alarm when it is `refuted` or `dismissed`, for the review that raised it; `raised` and `confirmed`
  count as neither. Each finding is one review's: a `both` finding is today's, counted for `review`, and each
  `review-next` finding sharing its place is its own entry, counted for `review-next`, so a refuted review-next
  finding is never `review`'s false alarm. `review` has no verifier,
  so its false alarms are the ones a person dismissed, while `review-next`'s also hold those its verifier refuted.
  Cost sums what the gate's records recorded, a `null` left out and
  counted as ` (<n> not recorded)` after the unit. No rate, ratio or verdict is printed and the exit code never
  depends on the numbers. A record comment that does not decode to a record of format 1 with a gate of `slice` or
  `main` is left out of every sum and adds one `spp race totals: skipped <n> unreadable Race records` line on stderr,
  still exit 0. It files nothing, so it prints the same under any Self-improvement mode, under `CI` and outside an
  Attended session. A failing `gh` call exits 1 with one `spp race totals: <reason>` line and no totals; any
  argument after `totals` is a usage error.

  Every form exits 1 on a usage error, with the usage on stderr.

#### Example

```bash
spp race note 12 --gate slice --pr https://github.com/acme/app/pull/31 --round 1 --head abc1234 --merged merged.json \
  --review-verdict spec=pass,quality=fail --next-verdict spec=pass,quality=pass --review-tokens 310000 --review-minutes 4.5
spp race file https://github.com/acme/app/pull/31
spp race file https://github.com/acme/app/pull/31 --confirm 9b1c0d2e3f4a
spp race pending
spp race skip https://github.com/acme/app/pull/31
spp race totals
```

## Variables

### USAGE

```ts
const USAGE: string;
```

The usage text `spp race --help` prints.

```text
usage: spp race note <epic> --gate slice|main --pr <pull request URL> --round <R> --head <sha> --merged <file>
                     --review-verdict <verdict> --next-verdict <verdict>
                     [--review-tokens <n>] [--review-minutes <m>] [--next-tokens <n>] [--next-minutes <m>]
       spp race file <pull request URL> [--confirm <hash>]
       spp race pending
       spp race skip <pull request URL>
       spp race totals
<verdict> is name=value[,name=value...]: spec, coherence and quality each pass or fail, panel MERGE, "FIX FIRST" or "HUMAN DECISION".
```

***

### RACE\_MARKER

```ts
const RACE_MARKER: "<!-- spp-race-record -->" = "<!-- spp-race-record -->";
```

The first line of a Race record comment.

***

### RACE\_ISSUE\_MARKER

```ts
const RACE_ISSUE_MARKER: "<!-- spp-race/1 -->" = "<!-- spp-race/1 -->";
```

The first line of the body of the issue a repo's Race records are filed on.

***

### RACE\_LABEL

```ts
const RACE_LABEL: "review-race" = "review-race";
```

The label the issue a repo's Race records are filed on carries, when its filer could label it.

## Type Aliases

### Outcome

```ts
type Outcome = "raised" | "confirmed" | "refuted" | "fixed" | "dismissed";
```

What became of a recorded finding: its first outcome, or `fixed` or `dismissed` once someone marks it.

***

### RaceRecord

```ts
type RaceRecord = object;
```

One raced pull request's Race record, as the trailer of its comment holds it (the maker `by` is added beside it).
`key` keys the person's one comment per pull request and names no project. `verdicts` holds one `<verdict>` string
per noted round, in round order; `tokens` and `minutes` are summed over the rounds that recorded them, `null` when
none did. The optional keys are present only under Full Detail.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-record"></a> `record` | `1` | The record format, 1. |
| <a id="property-key"></a> `key` | `string` | `repoKey` of the pull request's lowercased URL under the person's tally secret. |
| <a id="property-version"></a> `version` | `string` | The spp version that built the record. |
| <a id="property-gate"></a> `gate` | `"slice"` \| `"main"` | `slice` for a Slice gate, `main` for the Main gate. |
| <a id="property-mode"></a> `mode` | `"Anonymous"` \| `"Full Detail"` | The Self-improvement mode the record was built under: the lower of the checkout's and the pull request's repo's. |
| <a id="property-auto"></a> `auto` | `boolean` | Whether it was filed unattended, under Submission mode Auto. |
| <a id="property-reviews"></a> `reviews` | `Record`\<`"review"` \| `"review-next"`, \{ `verdicts`: `string`[]; `tokens`: `number` \| `null`; `minutes`: `number` \| `null`; \}\> | Each review's verdict per round and its summed cost. |
| <a id="property-findings"></a> `findings` | `object`[] | Every finding of every noted round, one entry per finding as its review raised it. Where review-next's finding shares a place with today's, today's is `both` and review-next's is its own `review-next` entry, each with its own severity and outcome. |
| <a id="property-repo"></a> `repo?` | `string` | The pull request's `owner/repo`, under Full Detail. |
| <a id="property-pr"></a> `pr?` | `number` | The pull request's number, under Full Detail. |
