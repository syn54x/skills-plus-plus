/**
 * `spp race` keeps what a Review race says about each raced pull request and reports it back to spp as a Race record.
 *
 * - `spp race note <epic> --gate slice|main --pr <pull request URL> --round <R> --head <sha> --merged <file>
 *   --review-verdict <verdict> --next-verdict <verdict> [--review-tokens <n>] [--review-minutes <m>] [--next-tokens <n>]
 *   [--next-minutes <m>]` is run by `building` once per raced round, after both reviews have returned. It writes one
 *   note to the race log beside the Signal log, keyed by the checkout's repo, and nothing to GitHub. `<epic>` is the
 *   Epic's number in the current repo or its issue URL; `--head` is the commit both reviews read (7 to 40 hex
 *   characters); `--merged` is the file holding that round's `spp findings merge ... --json --race` output, of which
 *   each finding's id, source, severity, file, line, title and body are kept, with its first outcome (`confirmed` or
 *   `refuted` from its Verify pass answer, else `raised`). `<verdict>` is `name=value[,name=value...]`, with `spec`,
 *   `coherence` and `quality` each `pass` or `fail` and `panel` one of `MERGE`, `FIX FIRST` or `HUMAN DECISION`;
 *   `--review-verdict` is today's review's and `--next-verdict` is `review-next`'s. The tokens flags take a whole number
 *   and the minutes flags a number, each left out when the harness reports none. A second call for the same gate, pull
 *   request and round replaces the first.
 * - `spp race file <pull request URL> [--confirm <hash>]` builds one {@link RaceRecord} from every round noted for the
 *   pull request, each finding's outcome taken from the Epic's wave comment when it holds one for the same gate,
 *   pull request, round and id, and files it as the person's own comment on one issue per repo on
 *   syn54x/skills-plus-plus, by the Skill feedback rules.
 * - `spp race pending` lists the pending Race records of the checkout's repo, one per raced pull request with a round
 *   noted, or an outcome set on a raced entry with `spp wave <epic> outcomes --set`, since it was last filed. `spp feedback checkpoint` offers them after the Skill feedback candidates.
 * - `spp race skip <pull request URL>` drops a pull request's Race record for good, so no later round offers it again.
 * - `spp race totals` reads every filed Race record and prints, for the Slice gate and the Main gate, how many there are
 *   and, per review, the findings it raised that were fixed or turned out false alarms, and its cost, once for the
 *   records of trusted authors and once for everyone's. It computes no bar.
 *
 * @module
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkFeedback, formatHit } from "../feedback.ts";
import { FEEDBACK_REPO, previewHash, repoKey } from "../feedback-file.ts";
import { GhError, runGh } from "../gh.ts";
import { find, flagPairs, issueRepo, ownMarkerBody, parseIssue, readTrailer, UsageError, writeOwnMarker } from "../markers.ts";
import { currentRepo } from "../notes.ts";
import {
  buildRecord,
  type Cost,
  lastIssue,
  notesFor,
  pendingRaces,
  REVIEWS,
  RACE_ISSUE_MARKER,
  RACE_LABEL,
  RACE_MARKER,
  raceIssueBody,
  raceIssueTitle,
  type RaceRecord,
  readMerged,
  skipRace,
  writeMark,
  writeNote,
} from "../race.ts";
import { lowerMode, readSelfImprovementMode, selfImprovementModeOf } from "../routing.ts";
import { notCollecting, pluginVersion } from "../signals.ts";
import { readSubmissionMode, tallySecret } from "../submission.ts";
import { isPrivate, notFiling, OFF, outboundContext, trusted } from "./feedback.ts";
import type { GateOutcomes } from "./wave.ts";

export { RACE_ISSUE_MARKER, RACE_LABEL, RACE_MARKER } from "../race.ts";
export type { RaceRecord, RaceSource } from "../race.ts";

/** The usage text `spp race --help` prints. */
export const USAGE = `usage: spp race note <epic> --gate slice|main --pr <pull request URL> --round <R> --head <sha> --merged <file>
                     --review-verdict <verdict> --next-verdict <verdict>
                     [--review-tokens <n>] [--review-minutes <m>] [--next-tokens <n>] [--next-minutes <m>]
       spp race file <pull request URL> [--confirm <hash>]
       spp race pending
       spp race skip <pull request URL>
       spp race totals
<verdict> is name=value[,name=value...]: spec, coherence and quality each pass or fail, panel MERGE, "FIX FIRST" or "HUMAN DECISION".
`;

const PULL_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/;
const VERDICT_VALUES: Record<string, string[]> = { spec: ["pass", "fail"], coherence: ["pass", "fail"], quality: ["pass", "fail"], panel: ["MERGE", "FIX FIRST", "HUMAN DECISION"] };
const NOTE_FLAGS = ["--gate", "--pr", "--round", "--head", "--merged", "--review-verdict", "--next-verdict", "--review-tokens", "--review-minutes", "--next-tokens", "--next-minutes"];
const REQUIRED = NOTE_FLAGS.slice(0, 7);
// The maker the record comment's trailer records.
const RACE_BY = { skill: "race" };

const fail = (sub: string, message: string) => (process.stderr.write(`spp race ${sub}: ${message}\n`), 1);
const usage = (sub: string | null, e?: UsageError) => (process.stderr.write((sub && e?.message ? `spp race ${sub}: ${e.message}\n` : "") + USAGE), 1);

/**
 * Notes a raced round, files a pull request's Race record, lists the pending ones or skips one.
 *
 * @param args - `note <epic>` and its flags; `file <pull request URL>` with `--confirm <hash>`; `pending`, alone; or
 *   `skip <pull request URL>`.
 * @returns For `note`: `noted <pull request URL> round <R>` and exit 0, with no `gh` call. Under `CI`, under
 *   Self-improvement mode Off or outside an Attended session it notes nothing, prints `spp race note: not recorded:
 *   <reason>` on stderr and exits 0, so a build never stops on it. A `--merged` file that cannot be read, is not JSON,
 *   has no `findings` list or holds a finding with no `source` of `review`, `review-next` or `both` exits 1 with a
 *   line naming the file, noting nothing.
 *
 *   For `file`: the record holds the spp version, the gate, each review's verdict per round and its tokens and minutes
 *   summed over the rounds that recorded them (`null`, shown as not recorded, when none did), and per finding its
 *   source, severity, outcome and round. That is all under Self-improvement mode Anonymous, the text showing the
 *   findings as counts; Full Detail adds the repo, the pull request number, and per finding the head its round read,
 *   the path, the line and its words (the title, then the body with every fenced block taken out). The mode is the
 *   lower of the checkout's and the pull request's repo's. The comment starts with `<!-- spp-race-record -->`, then
 *   text showing every value, then a data trailer whose `key` (a keyed hash of the pull request URL) keeps one comment
 *   per pull request, so filing again rewrites it. It goes on the issue titled `Race records: <repo key>` (the
 *   lowercased `owner/repo` under Full Detail, a keyed hash of it under Anonymous) whose body starts with
 *   `<!-- spp-race/1 -->` and whose trailer holds `{ race: <repo key> }`, opened by the gh user or an OWNER, MEMBER
 *   or COLLABORATOR: the one this checkout last created or filed on while it is open, else the lowest-numbered one
 *   the title search returns. None found, it is created with the label `review-race` (created first if missing), or
 *   with no label when that create fails. Stdout starts with the outbound check's hits on the issue body (when one
 *   would be created) and the comment. Exit 0 when filed, last line `filed <pull request URL> <comment URL>
 *   created|existing`. Exit 3 under Submission mode Review with nothing written: `title: <title>` and the issue body,
 *   or `issue: <issue URL> (by <author>)`, a blank line, the comment, then `confirm: <hash>`; the same command with
 *   `--confirm <hash>` files that text, and a stale hash previews again. Auto files at once, falling back to Review
 *   with a line on stderr when either repo is private. Exit 2 when the outbound check blocks, nothing written. Exit 1
 *   with one `spp race file: <reason>` line under `CI`, outside an Attended session, in a worker's checkout, under
 *   Off, for a pull request with no note, or on a failing `gh` call.
 *
 *   For `pending`: one `<pull request URL> <gate> <epic issue URL>` line per pull request that holds a note, or an
 *   outcome set on its raced wave entry after a note, later than the last time it was filed and was never skipped, in the order of each one's first note, and nothing when none is
 *   pending. Exit 0 either way. It reads only the local race log and makes no `gh` call, so it runs anywhere; a
 *   checkout with no origin remote exits 1 with one `spp race pending: <message>` line on stderr.
 *
 *   For `skip`: `skipped <pull request URL>` and exit 0, after which no later round offers that pull request again.
 *   A pull request the race log holds no note for exits 1 with `spp race skip: no Race record noted for <pull request
 *   URL>` on stderr. It posts nothing, so it runs anywhere.
 *
 *   For `totals`: it reads every issue on syn54x/skills-plus-plus (open or closed, whoever opened it, labelled or not)
 *   whose title starts with `Race records: ` and whose body starts with `<!-- spp-race/1 -->`, and on each every comment
 *   (whoever wrote it) that starts with `<!-- spp-race-record -->`, every page of both. One author's comments with the
 *   same record `key` count once, the latest winning, so a pull request filed on two issues is not summed twice. Every
 *   author's records count, and those whose author is the gh user or an OWNER, MEMBER or COLLABORATOR are also
 *   totalled apart (ADR 0009's exception for Race records). Stdout is a `Slice gate: <n> Race record(s), <t> from
 *   trusted authors` block then a `Main gate:` block, each with two `review` lines and two `review-next` lines reading
 *   `fixed <n>, false alarms <n>, cost <n> tokens, <m> minutes`, the first ending ` (trusted authors)` and the second `
 *   (everyone)`, then one line saying what the columns hold. A finding counts as fixed when its outcome is `fixed` and
 *   as a false alarm when it is `refuted` or `dismissed`, for the review that raised it; `raised` and `confirmed`
 *   count as neither. A shared finding (`both`) counts its own outcome, today's side, for `review`, and the outcome of
 *   each of its `nextFindings` for `review-next`, so a refuted review-next side is never `review`'s false alarm; one
 *   filed before records kept the sides has no `nextFindings` and counts its outcome for both. A record whose
 *   `nextFindings` is not a list of objects with a known severity and outcome is unreadable. `review` has no verifier,
 *   so its false alarms are the ones a person dismissed, while `review-next`'s also hold those its verifier refuted.
 *   Cost sums what the gate's records recorded, a `null` left out and
 *   counted as ` (<n> not recorded)` after the unit. No rate, ratio or verdict is printed and the exit code never
 *   depends on the numbers. A record comment that does not decode to a record of format 1 with a gate of `slice` or
 *   `main` is left out of every sum and adds one `spp race totals: skipped <n> unreadable Race records` line on stderr,
 *   still exit 0. It files nothing, so it prints the same under any Self-improvement mode, under `CI` and outside an
 *   Attended session. A failing `gh` call exits 1 with one `spp race totals: <reason>` line and no totals; any
 *   argument after `totals` is a usage error.
 *
 *   Every form exits 1 on a usage error, with the usage on stderr.
 * @example
 * ```bash
 * spp race note 12 --gate slice --pr https://github.com/acme/app/pull/31 --round 1 --head abc1234 --merged merged.json \
 *   --review-verdict spec=pass,quality=fail --next-verdict spec=pass,quality=pass --review-tokens 310000 --review-minutes 4.5
 * spp race file https://github.com/acme/app/pull/31
 * spp race file https://github.com/acme/app/pull/31 --confirm 9b1c0d2e3f4a
 * spp race pending
 * spp race skip https://github.com/acme/app/pull/31
 * spp race totals
 * ```
 */
export async function run(args: string[]): Promise<number> {
  const [sub, ...rest] = args;
  if (sub === "note") return note(rest);
  if (sub === "file") return file(rest);
  if (sub === "pending" && !rest.length) return pending();
  if (sub === "skip" && rest.length === 1) return skip(rest[0]);
  if (sub === "totals" && !rest.length) return totals();
  return usage(null);
}

// Reads only the local race log, so it runs anywhere.
function pending(): number {
  let repo: string;
  try {
    repo = currentRepo();
  } catch (e) {
    return fail("pending", e instanceof Error ? e.message : String(e));
  }
  for (const r of pendingRaces(repo)) process.stdout.write(`${r.pr} ${r.gate} ${r.epic}\n`);
  return 0;
}

type Sums = { fixed: number; falseAlarms: number; tokens: number; tokensMissing: number; minutes: number; minutesMissing: number };
type GateTotals = { records: number } & Record<"review" | "review-next", Sums>;

// Sums decoded Race records per gate and review. A null cost is left out of its sum and counted, never read as 0.
function raceTotals(records: RaceRecord[]): Record<"slice" | "main", GateTotals> {
  const sums = (): Sums => ({ fixed: 0, falseAlarms: 0, tokens: 0, tokensMissing: 0, minutes: 0, minutesMissing: 0 });
  const gate = (): GateTotals => ({ records: 0, review: sums(), "review-next": sums() });
  const out = { slice: gate(), main: gate() };
  for (const r of records) {
    const g = out[r.gate];
    g.records++;
    for (const review of REVIEWS) {
      const s = g[review];
      const cost = r.reviews[review];
      if (cost.tokens === null) s.tokensMissing++;
      else s.tokens += cost.tokens;
      if (cost.minutes === null) s.minutesMissing++;
      else s.minutes += cost.minutes;
      for (const f of r.findings) {
        // A shared finding's own outcome is today's side; review-next's sides, when the record keeps them, are its own.
        // A record filed before the sides were kept counts the shared finding for both reviews.
        const outcomes =
          f.source === review || (f.source === "both" && (review === "review" || !f.nextFindings)) ? [f.outcome]
          : f.source === "both" ? f.nextFindings!.map((n) => n.outcome)
          : [];
        for (const outcome of outcomes) {
          if (outcome === "fixed") s.fixed++;
          else if (outcome === "refuted" || outcome === "dismissed") s.falseAlarms++;
        }
      }
    }
  }
  return out;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const numberOrNull = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));
// A shared finding's review-next side as the sums read it: an object with a known severity and outcome.
const side = (v: unknown) =>
  isObject(v) && ["critical", "important", "minor"].includes(v.severity as string) && ["raised", "confirmed", "refuted", "fixed", "dismissed"].includes(v.outcome as string);

// Anyone may post a comment on a Race records issue, so a record is summed only when every field the sums read has its type.
function readable(data: unknown): data is RaceRecord {
  if (!isObject(data) || data.record !== 1 || (data.gate !== "slice" && data.gate !== "main")) return false;
  const { reviews, findings } = data;
  return (
    isObject(reviews) &&
    REVIEWS.every((v) => isObject(reviews[v]) && numberOrNull(reviews[v].tokens) && numberOrNull(reviews[v].minutes)) &&
    Array.isArray(findings) &&
    findings.every((f) => isObject(f) && (f.nextFindings === undefined || (Array.isArray(f.nextFindings) && f.nextFindings.every(side))))
  );
}

const plural = (n: number) => `${n} Race record${n === 1 ? "" : "s"}`;
const unit = (missing: number, text: string) => `${text}${missing ? ` (${missing} not recorded)` : ""}`;
const sumsLine = (review: string, s: Sums, who: string) =>
  `  ${review}: fixed ${s.fixed}, false alarms ${s.falseAlarms}, cost ${unit(s.tokensMissing, `${s.tokens} tokens`)}, ${unit(s.minutesMissing, `${s.minutes.toFixed(1)} minutes`)} (${who})\n`;

/** What the totals' columns hold, printed under them, because a false alarm is not measured alike for both reviews. */
const COLUMNS =
  "Fixed: the author fixed the finding. False alarms: refuted by a verifier or dismissed by a person. A shared finding counts for each review by its own side, and review has no verifier, so its false alarms are dismissals alone.\n";

// Reads and prints only, so it is not gated. Race record issues are found by title prefix and body marker, never by
// label. Every author's records count, and those the gh user or an OWNER, MEMBER or COLLABORATOR wrote are also
// totalled apart (ADR 0009's exception for Race records). One author keeps one record per key, the latest comment
// winning, so a pull request filed on two issues (a closed one, or one under each mode's repo key) counts once.
async function totals(): Promise<number> {
  const latest = new Map<string, { data: RaceRecord; at: string; trusted: boolean }>();
  let skipped = 0;
  try {
    const q = `"${raceIssueTitle("")}" in:title repo:${FEEDBACK_REPO} is:issue`;
    const found = await runGh(["api", "--paginate", "-X", "GET", "search/issues", "-f", `q=${q}`, "--jq", ".items[] | [.number, .title, .body] | @json"]);
    for (const l of found.split("\n").filter(Boolean)) {
      const [number, title, body] = JSON.parse(l) as [number, string, string | null];
      if (!title.startsWith(raceIssueTitle("")) || (body ?? "").split("\n")[0].trimEnd() !== RACE_ISSUE_MARKER) continue;
      const out = await runGh(["api", `repos/${FEEDBACK_REPO}/issues/${number}/comments`, "--paginate", "--jq", ".[] | [.body, .user.login, .author_association, .updated_at] | @json"]);
      for (const c of out.split("\n").filter(Boolean)) {
        const [text, login, association, at] = JSON.parse(c) as [string, string | null, string, string];
        if (text.split("\n")[0].trimEnd() !== RACE_MARKER) continue;
        const data = readTrailer(text) as RaceRecord | null;
        if (!readable(data)) {
          skipped++;
          continue;
        }
        // A record with no string key cannot be matched to another, so it stands alone.
        const id = typeof data.key === "string" ? `${login}\n${data.key}` : `${latest.size}\n`;
        const seen = latest.get(id);
        if (!seen || at >= seen.at) latest.set(id, { data, at, trusted: await trusted(login, association) });
      }
    }
  } catch (e) {
    if (e instanceof GhError) return fail("totals", e.message);
    throw e;
  }
  const records = [...latest.values()];
  const all = raceTotals(records.map((r) => r.data));
  const mine = raceTotals(records.filter((r) => r.trusted).map((r) => r.data));
  let out = "";
  for (const [name, gate] of [["Slice", "slice"], ["Main", "main"]] as const) {
    out += `${name} gate: ${plural(all[gate].records)}, ${mine[gate].records} from trusted authors\n`;
    for (const review of REVIEWS) out += sumsLine(review, mine[gate][review], "trusted authors") + sumsLine(review, all[gate][review], "everyone");
  }
  process.stdout.write(out + COLUMNS);
  if (skipped) process.stderr.write(`spp race totals: skipped ${skipped} unreadable Race records\n`);
  return 0;
}

// Posts nothing, so it is not gated.
function skip(pr: string): number {
  if (!skipRace(currentRepo(), pr)) return fail("skip", `no Race record noted for ${pr}`);
  process.stdout.write(`skipped ${pr}\n`);
  return 0;
}

function parseVerdict(flag: string, value: string): string {
  const seen = new Set<string>();
  for (const pair of value.split(",")) {
    const [name, v, ...more] = pair.split("=");
    if (more.length || !VERDICT_VALUES[name]?.includes(v) || seen.has(name)) throw new UsageError(`${flag} takes name=value[,name=value...]: ${JSON.stringify(value)}`);
    seen.add(name);
  }
  return value;
}

function parseCost(f: Record<string, string>, side: "review" | "next"): Cost {
  const tokens = f[`--${side}-tokens`];
  const minutes = f[`--${side}-minutes`];
  if (tokens !== undefined && !/^\d+$/.test(tokens)) throw new UsageError(`--${side}-tokens takes a whole number of tokens`);
  if (minutes !== undefined && !/^\d+(\.\d+)?$/.test(minutes)) throw new UsageError(`--${side}-minutes takes a number of minutes`);
  return { tokens: tokens === undefined ? null : Number(tokens), minutes: minutes === undefined ? null : Number(minutes) };
}

async function note(args: string[]): Promise<number> {
  const [epicArg, ...rest] = args;
  let f: Record<string, string>;
  let epic: ReturnType<typeof parseIssue>;
  let verdicts: { review: string; "review-next": string };
  let cost: { review: Cost; "review-next": Cost };
  try {
    if (!epicArg || epicArg.startsWith("--")) throw new UsageError("note takes <epic>");
    epic = parseIssue(epicArg);
    f = Object.fromEntries(flagPairs(rest, NOTE_FLAGS));
    const missing = REQUIRED.find((k) => f[k] === undefined);
    if (missing) throw new UsageError(`note needs ${missing}`);
    if (f["--gate"] !== "slice" && f["--gate"] !== "main") throw new UsageError("--gate takes slice or main");
    if (!PULL_URL.test(f["--pr"])) throw new UsageError("--pr takes a pull request URL, https://github.com/owner/repo/pull/N");
    if (!/^[1-9]\d*$/.test(f["--round"])) throw new UsageError("--round takes a positive integer");
    if (!/^[0-9a-f]{7,40}$/i.test(f["--head"])) throw new UsageError("--head takes a commit, 7 to 40 hex characters");
    verdicts = { review: parseVerdict("--review-verdict", f["--review-verdict"]), "review-next": parseVerdict("--next-verdict", f["--next-verdict"]) };
    cost = { review: parseCost(f, "review"), "review-next": parseCost(f, "next") };
  } catch (e) {
    if (e instanceof UsageError) return usage("note", e);
    throw e;
  }
  const why = notCollecting();
  if (why) {
    process.stderr.write(`spp race note: not recorded: ${why}\n`);
    return 0;
  }
  const repo = currentRepo();
  let findings;
  try {
    findings = readMerged(f["--merged"]);
  } catch (e) {
    return fail("note", e instanceof Error ? e.message : String(e));
  }
  const pr = f["--pr"];
  const round = Number(f["--round"]);
  writeNote(repo, { epic: `https://github.com/${issueRepo(epic, repo)}/issues/${epic.number}`, gate: f["--gate"] as "slice" | "main", pr, round, head: f["--head"], verdicts, cost, findings });
  process.stdout.write(`noted ${pr} round ${round}\n`);
  return 0;
}

// The outcome entries of the Epic's trusted wave comment; none when it has no such comment or trailer.
async function waveOutcomes(epic: string): Promise<GateOutcomes[]> {
  const wave = await find(parseIssue(epic), "<!-- sdd-wave -->");
  const outcomes = wave ? readTrailer(wave.body)?.outcomes : undefined;
  return Array.isArray(outcomes) ? (outcomes as GateOutcomes[]) : [];
}

const issueUrl = (n: number) => `https://github.com/${FEEDBACK_REPO}/issues/${n}`;
type Target = { number: number; url: string; author: string };

// The repo key's open issue, opened by an author spp trusts (ADR 0009): the one this checkout last created or filed
// on, else the lowest-numbered open issue the title search returns whose body starts with the marker and whose trailer
// holds the key. Never found by its label, which an outside filer may not have been able to add.
async function findIssue(repo: string, key: string): Promise<Target | null> {
  const last = lastIssue(repo, key);
  if (last !== null) {
    let seen: [string, string | null, string] | null = null;
    try {
      seen = JSON.parse(await runGh(["api", `repos/${FEEDBACK_REPO}/issues/${last}`, "--jq", "[.state, .user.login, .author_association] | @json"]));
    } catch (e) {
      if (!(e instanceof GhError)) throw e; // deleted or transferred: the search below decides
    }
    if (seen?.[0] === "open" && (await trusted(seen[1], seen[2]))) return { number: last, url: issueUrl(last), author: seen[1] ?? "" };
  }
  const q = `"${raceIssueTitle(key)}" in:title repo:${FEEDBACK_REPO} is:issue is:open`;
  const out = await runGh(["api", "--paginate", "-X", "GET", "search/issues", "-f", `q=${q}`, "--jq", ".items[] | [.number, .html_url, .body, .user.login, .author_association] | @json"]);
  const found = out.split("\n").filter(Boolean).map((l) => JSON.parse(l) as [number, string, string | null, string | null, string]);
  for (const [number, url, body, login, association] of found.sort((a, b) => a[0] - b[0])) {
    if ((body ?? "").startsWith(RACE_ISSUE_MARKER) && readTrailer(body ?? "")?.race === key && (await trusted(login, association))) return { number, url, author: login ?? "" };
  }
  return null;
}

// Creates the repo's issue with the label, making the label first (a failure there is ignored), and once more with no
// label when that create fails, so a filer who may not label still files.
async function createIssue(title: string, body: string): Promise<{ number: number; url: string }> {
  const dir = mkdtempSync(join(tmpdir(), "spp-race-"));
  try {
    writeFileSync(join(dir, "body.md"), body);
    try {
      await runGh(["label", "create", RACE_LABEL, "-R", FEEDBACK_REPO, "--description", "Race records of raced pull requests"]);
    } catch (e) {
      if (!(e instanceof GhError)) throw e;
    }
    const create = (label: string[]) => runGh(["issue", "create", "-R", FEEDBACK_REPO, "--title", title, ...label, "--body-file", join(dir, "body.md")]);
    let url: string;
    try {
      url = (await create(["--label", RACE_LABEL])).trim();
    } catch (e) {
      if (!(e instanceof GhError)) throw e;
      url = (await create([])).trim();
    }
    const n = /\/issues\/(\d+)$/.exec(url);
    if (!n) throw new GhError(`gh issue create printed no issue URL: ${url}`, 1, url);
    return { number: Number(n[1]), url };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function file(args: string[]): Promise<number> {
  const [pr, ...rest] = args;
  let opts: Record<string, string>;
  try {
    if (!pr || !PULL_URL.test(pr)) throw new UsageError("file takes <pull request URL>");
    opts = Object.fromEntries(flagPairs(rest, ["--confirm"]));
  } catch (e) {
    if (e instanceof UsageError) return usage("file", e);
    throw e;
  }
  const refused = notFiling();
  if (refused) return fail("file", refused);
  const repo = currentRepo();
  const notes = notesFor(repo, pr);
  if (!notes.length) return fail("file", `no race noted for ${pr}`);
  const [, prRepo, prNumber] = PULL_URL.exec(pr)!;

  try {
    const mode = lowerMode(readSelfImprovementMode(process.cwd()), await selfImprovementModeOf(prRepo, process.cwd(), repo));
    if (mode === "Off") return fail("file", OFF);

    let auto = readSubmissionMode(repo) === "Auto";
    for (const r of auto ? [...new Map([repo, prRepo].map((x) => [x.toLowerCase(), x])).values()] : []) {
      if (!(await isPrivate(r))) continue;
      process.stderr.write(`spp race file: Submission mode Auto falls back to Review: ${r} is private\n`);
      auto = false;
      break;
    }

    const secret = tallySecret();
    const key = mode === "Full Detail" ? prRepo.toLowerCase() : repoKey(prRepo, secret);
    const record = buildRecord(notes, await waveOutcomes(notes.at(-1)!.epic), {
      key: repoKey(pr.toLowerCase(), secret),
      version: pluginVersion(),
      mode,
      auto,
      repo: prRepo,
      pr: Number(prNumber),
    });
    const comment = ownMarkerBody(RACE_MARKER, record.render, record.data, RACE_BY);
    const issue = await findIssue(repo, key);
    const title = raceIssueTitle(key);
    const body = issue ? null : raceIssueBody(key);
    const ctx = outboundContext({ profile: mode, ownRepo: repo, names: prRepo.toLowerCase() === repo.toLowerCase() ? [] : [prRepo], titles: [] });
    const hits = [...(body ? checkFeedback(body, ctx) : []), ...checkFeedback(comment, ctx)];
    for (const h of hits) process.stdout.write(formatHit(h) + "\n");
    if (hits.some((h) => h.level === "block")) return 2;

    if (!auto) {
      const preview = `${issue ? `issue: ${issue.url} (by ${issue.author})\n` : `title: ${title}\n${body}`}\n${comment}`;
      const hash = previewHash(preview);
      if (opts["--confirm"] !== hash) {
        process.stdout.write(`${preview}confirm: ${hash}\n`);
        return 3;
      }
    }

    let target: { number: number; url: string } | null = issue;
    if (!target) {
      target = await createIssue(title, body!);
      // The public issue exists from here on, so it is remembered before the record, which may still fail.
      writeMark(repo, { type: "created", key, issue: target.number });
    }
    const url = await writeOwnMarker(target.url, RACE_MARKER, comment, "key");
    writeMark(repo, { type: "filed", pr, issue: target.number, key });
    process.stdout.write(`filed ${pr} ${url} ${issue ? "existing" : "created"}\n`);
    return 0;
  } catch (e) {
    if (e instanceof GhError) return fail("file", e.message);
    throw e;
  }
}
