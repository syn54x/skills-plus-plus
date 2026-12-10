/**
 * `spp wave` plans the next Wave, and records waves, their pull requests, the review panel's rounds and the outcome
 * of each review finding on the Epic's one `<!-- sdd-wave -->` comment.
 *
 * Its forms:
 *
 * - `spp wave plan <epic> [--max N] [--running T,...] [--json]` runs the parallel safety check over the ready
 *   Sub-issues: Files owned that overlap in one repo, and Consumes and Produces pairs across repos. Work in flight
 *   (claimed, assigned or with its pull request open, until it merges) takes part too, so a ready ticket that overlaps
 *   it stays held. `--running` names the tickets the build started a worker on, until that worker reports back; spp
 *   holds each, in any state until it lands, with the reason `running, its worker has not reported back`, and holds a
 *   ready ticket that overlaps one.
 *   It prints the tickets that can run together (at most `--max`, default 4) and the held ones with why; with `--json`
 *   it prints {@link WavePlan}. It writes nothing.
 * - `spp wave <epic> add --n N --tickets ... --workers ... --started ISO8601 --edges ...` records a Wave, replacing
 *   any wave with the same `--n`.
 * - `spp wave <epic> pr --ticket T --pr URL|#n` records a pull request on the last wave holding `--ticket`, in any
 *   of its forms: a number in the Epic's repo, `owner/repo#N` or the issue URL.
 * - `spp wave <epic> panel [--pr URL] --round R --verdict V [--report URL] ...` records a review panel round,
 *   replacing the entry with the same `--pr` and `--round`. `--pr` is the main-gate pull request the round reviewed,
 *   as its URL (`https://github.com/<owner>/<repo>/pull/<n>`, since a bare number is ambiguous across a Multi-repo
 *   epic's repos; anything else is a usage error), so each repo's pull request keeps its own round 1. A call with no
 *   `--pr` keys the round among the entries with no `pr`, as the trailers written before `--pr` hold them. The comment
 *   lists the entries with no `pr` first, then each pull request's rounds in round order, pull requests in URL order.
 * - `spp wave <epic> outcomes --gate slice|main --pr URL --round R [--merged <file>] [--set F1=fixed,N2=dismissed]`
 *   records what became of each review finding at one gate (a Slice gate or the Main gate), on one pull request, in
 *   one round, so a hit rate (how many raised findings turned out real) can be computed over Epics. `--merged` takes
 *   the `--json` output of `spp findings merge ... --verified` and records each finding that carries `verify` as
 *   `confirmed` or `refuted`; a finding with no `verify` (a Minor one) is not recorded. A raced gate's `--merged`
 *   file, the output of `spp findings merge ... --race`, is told by a `source` on any finding: every finding in it is
 *   recorded, Minor ones included, with its `source` (`review`, `review-next` or `both`), `file`, `line` and, on a
 *   shared finding, the `N<n>` ids it took in `next` and, in `nextFindings`, review-next's side of each with its own
 *   `id`, `severity`, `title`, `outcome` and `line`. Each side's outcome follows its own answer: `confirmed` or
 *   `refuted` when it carries `verify` and `raised` when it does not, so a review-next answer never marks today's
 *   finding. The file is read as `spp findings merge` writes it, and an entry missing a field, any other `source` or
 *   any other answer exits 1 naming the file. `--set` marks findings already
 *   recorded for that gate, pull request and round `fixed` or `dismissed`, by `F<n>` or by `N<n>`: an `N<n>` names
 *   the recorded finding with that id or review-next's side with that id in a shared finding's `nextFindings` (on an
 *   entry recorded before `nextFindings`, the shared finding whose `next` holds it). A `--merged` write replaces the
 *   whole entry with the same gate, `pr` and round, and a `--set` write changes only the findings it names. A `--set`
 *   that changes an outcome on a raced entry also appends a line to the checkout's race log, so the pull request's
 *   Race record is pending again (`spp race pending`) and the next `spp race file` rebuilds it from the outcomes now
 *   on the comment; when the checkout's repository cannot be told, a line on stderr says the record was not reopened
 *   and the exit stays 0. Entries
 *   list `slice` before `main`, then by `pr` URL, then by round. A raced gate's line ends with its `raised` count
 *   first and the three source counts last, as in `Slice gate round 1 on acme/shop#31: raised 2, confirmed 1,
 *   refuted 1, fixed 0, dismissed 0; review 1, review-next 1, both 1`: the outcome counts take every side, the
 *   source counts every finding. The record holds no finding body and no code.
 *
 * Waves, panel rounds and outcome entries are lists inside the comment's data trailer, so a retried call replaces its own entry and
 * never duplicates one. The writing forms print the comment's URL, and take `--by "<skill> <step>"`: the trailer's
 * `by` records the write's maker, build or the skill and step `--by` names.
 *
 * @module
 */
import { readFileSync } from "node:fs";
import { derive, type EpicState, type Ticket } from "../derive.ts";
import { fetchSnapshot } from "../fetch-snapshot.ts";
import { firstOutcome, parseRacedFindings, SOURCES, type Severity, type Source } from "../findings.ts";
import { runGh } from "../gh.ts";
import { type Data, flagPairs, guarded, parseBy, parseIssue, print, updateMarker, UsageError } from "../markers.ts";
import { currentRepo } from "../notes.ts";
import { DEFAULT_WAVE_MAX, inFlight, RUNNING } from "../plan-next.ts";
import { reopenRace } from "../race.ts";
import { parseTicket } from "../ticket.ts";

/** The usage text `spp wave --help` prints. */
export const USAGE = `usage: spp wave plan <epic> [--max N] [--running 101,owner/repo#7] [--json]
       spp wave <epic> add  --n N --tickets 101,owner/repo#7 --workers w1,w2 --started ISO8601
                             --edges "104<103,owner/repo#7<101" | --edges none
       spp wave <epic> pr    --ticket 101|owner/repo#7 --pr URL|#n
       spp wave <epic> panel [--pr https://github.com/owner/repo/pull/N] --round R
                             --verdict "FIX FIRST"|"HUMAN DECISION"|MERGE [--report URL]
                             [--severity critical=1,important=2,minor=3] [--persona name=count,...] [--dropped D]
       spp wave <epic> outcomes --gate slice|main --pr https://github.com/owner/repo/pull/N --round R
                             [--merged <file>] [--set F1=fixed,N2=dismissed]
wave plan prints the ready tickets that can run together (at most --max, default ${DEFAULT_WAVE_MAX}) and the held ones with why;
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
`;

type Wave = { n: number; tickets: (string | number)[]; workers: string[]; started: string; edges: (string | number)[][]; prs: Record<string, string> };
type Round = { round: number; verdict: string; report: string | null; severity: Record<string, number>; persona: Record<string, number>; dropped: number; pr?: string };
/**
 * What became of each review finding at one gate, on one pull request, in one round. `gate` is `slice` (a slice or fix
 * pull request into the integration branch) or `main` (the Epic's pull request to main). Stored in the wave comment's
 * trailer under `outcomes`, one entry per gate, `pr` and round.
 */
export type GateOutcomes = {
  gate: "slice" | "main";
  pr: string;
  round: number;
  /**
   * An entry is a raced gate's when its findings carry `source`; then each also carries `file` and `line`, and a
   * `both` finding the `N<n>` ids it took in `next` and, in `nextFindings`, review-next's side of each with that side's
   * own severity, title, line and outcome. A shared finding's own fields are today's side. `raised` means no verifier
   * answered it and nobody has marked it yet.
   */
  findings: {
    id: string;
    severity: Severity;
    title: string;
    outcome: "raised" | "confirmed" | "refuted" | "fixed" | "dismissed";
    source?: Source;
    next?: string[];
    file?: string;
    line?: number;
    nextFindings?: { id: string; severity: Severity; title: string; outcome: "raised" | "confirmed" | "refuted" | "fixed" | "dismissed"; line: number }[];
  }[];
};
type WaveData = { waves: Wave[]; panel: Round[]; outcomes?: GateOutcomes[] };

const T = String.raw`(?:\d+|[\w.-]+/[\w.-]+#\d+|https://github\.com/[\w.-]+/[\w.-]+/issues/\d+)`;
const TICKETS = new RegExp(`^${T}(,${T})*$`);
const EDGES = new RegExp(`^(none|${T}<${T}(,${T}<${T})*)$`);
const COUNTS = /^([\w-]+=\d+(,[\w-]+=\d+)*)?$/;
const PULL_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/;
const FLAGS: Record<string, string[]> = {
  add: ["--n", "--tickets", "--workers", "--started", "--edges"],
  pr: ["--ticket", "--pr"],
  panel: ["--pr", "--round", "--verdict", "--report", "--severity", "--persona", "--dropped"],
  outcomes: ["--gate", "--pr", "--round", "--merged", "--set"],
};

const ref = (t: string | number) => (/^\d+$/.test(String(t)) ? `#${t}` : String(t));
const counts = (s: string) => Object.fromEntries(s ? s.split(",").map((kv) => [kv.split("=")[0], Number(kv.split("=")[1])]) : []);

// shortcut: JS lists integer-like object keys in ascending order, so PRs recorded for a higher ticket before a
// lower one render ascending where v1 kept insertion order; switch prs to an entry list if that order ever matters.
function render(data: Data): string {
  const d = data as WaveData;
  return [
    ...d.waves.flatMap((w) => [
      `Wave ${w.n}: ${w.tickets.map(ref).join(", ")} (${w.workers.join(", ")}), started ${w.started}`,
      `Edges added: ${w.edges.length ? w.edges.map((e) => `${e[0]} ← ${e[1]}`).join(", ") : "none"}`,
      ...(Object.keys(w.prs).length ? [`PRs: ${Object.entries(w.prs).map(([t, pr]) => `${ref(t)} → ${pr}`).join(", ")}`] : []),
    ]),
    ...d.panel.map((p) => `Panel round ${p.round}${p.pr ? ` on ${p.pr.replace(PULL_URL, "$1#$2")}` : ""}: ${p.verdict} (${p.report ?? "unposted"})`),
    ...(d.outcomes ?? []).map((o) => {
      // Outcomes count every side (a shared finding's review-next sides included); sources count the findings.
      const n = (outcome: string) => o.findings.flatMap((f) => [f, ...(f.nextFindings ?? [])]).filter((f) => f.outcome === outcome).length;
      const raced = o.findings.some((f) => f.source);
      const by = (source: Source) => `${source} ${o.findings.filter((f) => f.source === source).length}`;
      const tally = `${raced ? `raised ${n("raised")}, ` : ""}confirmed ${n("confirmed")}, refuted ${n("refuted")}, fixed ${n("fixed")}, dismissed ${n("dismissed")}`;
      return `${o.gate === "slice" ? "Slice" : "Main"} gate round ${o.round} on ${o.pr.replace(PULL_URL, "$1#$2")}: ${tally}${raced ? `; ${SOURCES.map(by).join(", ")}` : ""}`;
    }),
  ].join("\n");
}

// Whether two forms of a ticket (a number, owner/repo#N or the issue URL) name the same one, a number taken to be in
// the Epic's repo. shortcut: with the Epic given as a number its repo is unknown, so a number then matches only a number.
function sameTicket(epicRepo: string | null): (a: string | number, b: string) => boolean {
  const key = (t: string) => {
    const m = /^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)(?:#|\/issues\/)(\d+)$/.exec(t);
    return m ? `${m[1].toLowerCase()}#${m[2]}` : `${epicRepo?.toLowerCase() ?? ""}#${t}`;
  };
  return (a, b) => key(String(a)) === key(b);
}

// The merge for each operation, from its flags.
function merger(op: string, f: Record<string, string>, epicRepo: string | null, changed: () => void = () => {}): (d: WaveData) => void {
  if (op === "add") {
    if (!/^\d+$/.test(f["--n"] ?? "")) throw new UsageError("wave add needs --n N");
    if (!TICKETS.test(f["--tickets"] ?? "")) throw new UsageError("wave add needs --tickets 101,owner/repo#7,...");
    if (!f["--workers"]) throw new UsageError("wave add needs --workers w1,w2");
    if (!f["--started"]) throw new UsageError("wave add needs --started ISO8601");
    if (!EDGES.test(f["--edges"] ?? "")) throw new UsageError('wave add needs --edges "104<103,..." or --edges none');
    const n = Number(f["--n"]);
    const edges = f["--edges"] === "none" ? [] : f["--edges"].split(",").map((e) => e.split("<"));
    const wave: Wave = { n, tickets: f["--tickets"].split(","), workers: f["--workers"].split(","), started: f["--started"], edges, prs: {} };
    // A retried add replaces every wave with the same n and keeps the PRs recorded on any of them, a later one winning.
    return (d) => {
      wave.prs = Object.assign({}, ...d.waves.filter((w) => w.n === n).map((w) => w.prs));
      d.waves = [...d.waves.filter((w) => w.n !== n), wave].sort((a, b) => a.n - b.n);
    };
  }
  if (op === "pr") {
    const ticket = f["--ticket"] ?? "";
    if (!new RegExp(`^${T}$`).test(ticket)) throw new UsageError("wave pr needs --ticket N|owner/repo#N|URL");
    if (!f["--pr"]) throw new UsageError("wave pr needs --pr URL|#n");
    const same = sameTicket(epicRepo);
    // The PR is stored under the ticket as the wave holds it, whichever form --ticket used.
    return (d) => {
      const w = d.waves.findLast((w) => w.tickets.some((t) => same(t, ticket)));
      if (!w) throw new UsageError(`no wave holds ticket ${ticket}`);
      w.prs[String(w.tickets.find((t) => same(t, ticket)))] = f["--pr"];
    };
  }
  if (op === "outcomes") return outcomesMerger(f, changed);
  const round = f["--round"] ?? "";
  const dropped = f["--dropped"] ?? "0";
  if (f["--pr"] !== undefined && !PULL_URL.test(f["--pr"])) throw new UsageError("wave panel --pr takes a pull request URL, https://github.com/owner/repo/pull/N");
  if (!/^\d+$/.test(round)) throw new UsageError("wave panel needs --round R");
  if (!["FIX FIRST", "HUMAN DECISION", "MERGE"].includes(f["--verdict"])) throw new UsageError('wave panel needs --verdict "FIX FIRST"|"HUMAN DECISION"|MERGE');
  if (!COUNTS.test(f["--severity"] ?? "")) throw new UsageError("--severity takes name=count,...");
  if (!COUNTS.test(f["--persona"] ?? "")) throw new UsageError("--persona takes name=count,...");
  if (!/^\d+$/.test(dropped)) throw new UsageError("--dropped takes a count");
  const entry: Round = {
    round: Number(round),
    verdict: f["--verdict"],
    report: f["--report"] || null,
    severity: counts(f["--severity"] ?? ""),
    persona: counts(f["--persona"] ?? ""),
    dropped: Number(dropped),
    ...(f["--pr"] && { pr: f["--pr"] }),
  };
  // A retried round replaces the entry with the same pull request and round (an entry with no pr is its own group),
  // so each repo of a Multi-repo epic keeps its own round 1. Entries with no pr come first, then pull requests in URL order.
  return (d) => {
    const url = (p: Round) => p.pr ?? "";
    d.panel = [...d.panel.filter((p) => p.pr !== entry.pr || p.round !== entry.round), entry].sort(
      (a, b) => Number(!!a.pr) - Number(!!b.pr) || Number(url(a) > url(b)) - Number(url(a) < url(b)) || a.round - b.round,
    );
  };
}

// The findings a `--merged` file records, in the file's order. A raced gate's file (any finding has `source`) records
// every finding, `raised` when no verifier answered it; any other file records each one carrying `verify`.
function recordedFindings(path: string): GateOutcomes["findings"] {
  const bad = (why: string) => new Error(`${path}: ${why}`);
  let json: { findings?: unknown };
  try {
    json = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw bad(e instanceof Error ? e.message : String(e));
  }
  if (!Array.isArray(json?.findings)) throw bad("no findings array");
  // Each side of a shared finding keeps its own outcome: review-next's answer never marks today's finding.
  if ((json.findings as { source?: unknown }[]).some((f) => f?.source !== undefined)) {
    return parseRacedFindings(json, path).map((f) => ({
      id: f.id, severity: f.severity, title: f.title, outcome: firstOutcome(f), source: f.source, ...(f.next && { next: f.next }), file: f.file, line: f.line,
      ...(f.nextFindings && { nextFindings: f.nextFindings.map((n) => ({ id: n.id, severity: n.severity, title: n.title, outcome: firstOutcome(n), line: n.line })) }),
    }));
  }
  type Entry = { id: string; severity: Severity; title: string; verify?: { answer?: unknown } | null };
  return (json.findings as Entry[]).flatMap((f) => {
    if (f.verify == null) return [];
    const outcome = ({ CONFIRMED: "confirmed", REFUTED: "refuted" } as Record<string, "confirmed" | "refuted">)[String(f.verify.answer)];
    if (!outcome) throw bad(`finding ${f.id} has verify.answer ${JSON.stringify(f.verify.answer)}, not CONFIRMED or REFUTED`);
    return [{ id: f.id, severity: f.severity, title: f.title, outcome }];
  });
}

// The merge for `outcomes`: --merged replaces the entry with the same gate, pr and round, then --set changes the
// outcomes it names. Everything that can fail is checked before the comment is read, except a --set id no entry holds.
// `changed` is called when a --set changes an outcome on a raced entry (one whose findings carry a source).
function outcomesMerger(f: Record<string, string>, changed: () => void): (d: WaveData) => void {
  const gate = f["--gate"];
  const pr = f["--pr"] ?? "";
  if (gate !== "slice" && gate !== "main") throw new UsageError("wave outcomes needs --gate slice|main");
  if (!PULL_URL.test(pr)) throw new UsageError("wave outcomes needs --pr https://github.com/owner/repo/pull/N");
  if (!/^[1-9]\d*$/.test(f["--round"] ?? "")) throw new UsageError("wave outcomes needs --round R, a positive integer");
  if (f["--merged"] === undefined && f["--set"] === undefined) throw new UsageError("wave outcomes needs --merged <file> or --set F1=fixed,N2=dismissed,...");
  const round = Number(f["--round"]);
  const sets = (f["--set"] === undefined ? [] : f["--set"].split(",")).map((item) => {
    const m = /^([FN]\d+)=(fixed|dismissed)$/.exec(item);
    if (!m) throw new UsageError(`--set takes F1=fixed, N2=dismissed and the like, not ${JSON.stringify(item)}`);
    return { id: m[1], outcome: m[2] as "fixed" | "dismissed" };
  });
  const recorded = f["--merged"] === undefined ? undefined : recordedFindings(f["--merged"]);
  return (d) => {
    const list = d.outcomes ?? [];
    const own = (o: GateOutcomes) => o.gate === gate && o.pr === pr && o.round === round;
    const entry: GateOutcomes = (recorded && { gate, pr, round, findings: recorded }) || list.find(own) || { gate, pr, round, findings: [] };
    for (const s of sets) {
      // An N<n> is review-next's own finding, or its side of a shared finding; an entry recorded before nextFindings
      // has only `next`, so the shared finding itself answers for it there.
      const found =
        entry.findings.find((x) => x.id === s.id) ??
        entry.findings.flatMap((x) => x.nextFindings ?? []).find((n) => n.id === s.id) ??
        entry.findings.find((x) => !x.nextFindings && x.next?.includes(s.id));
      if (!found) throw new UsageError(`no finding ${s.id} recorded for ${gate} gate round ${round} on ${pr}`);
      if (found.outcome !== s.outcome && entry.findings.some((x) => x.source)) changed();
      found.outcome = s.outcome;
    }
    const key = (o: GateOutcomes) => `${o.gate === "slice" ? 0 : 1}
${o.pr}`;
    d.outcomes = [...list.filter((o) => !own(o)), entry].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) || a.round - b.round);
  };
}

// ---- wave plan: the parallel safety check over the ready tickets ----

/** The next Wave: the `--json` shape of `spp wave plan`. A ticket is its number, or `owner/repo#N` outside the Epic's repo. */
export type WavePlan = {
  /** The ready tickets that can run together, lower Layer and lower number first. */
  wave: string[];
  /**
   * The tickets left out, each with why. A ready ticket: a shared path, a Consumes and Produces pair, no Files owned,
   * or a full wave. A ticket `--running` names, in any state until it lands: `running, its worker has not reported
   * back`.
   */
  held: { ticket: string; reason: string }[];
};
type PlanInput = { id: string; number: number; repo: string; layer: number | null; body: string };

const isGlob = (p: string) => p.includes("*");
const globPrefix = (p: string) => p.slice(0, p.indexOf("*"));
const escapeRe = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
// `**` crosses directories, `*` stays inside one; a path ending in `/` is a directory and covers everything under it.
const asGlob = (p: string) => (p.endsWith("/") ? p + "**" : p);
const globRegExp = (g: string) => new RegExp("^" + g.split("**").map((part) => part.split("*").map(escapeRe).join("[^/]*")).join(".*") + "$");

function overlaps(a: string, b: string): boolean {
  [a, b] = [asGlob(a), asGlob(b)];
  if (!isGlob(a) && !isGlob(b)) return a === b;
  if (isGlob(a) && isGlob(b)) return globPrefix(a).startsWith(globPrefix(b)) || globPrefix(b).startsWith(globPrefix(a));
  return isGlob(a) ? globRegExp(a).test(b) : globRegExp(b).test(a);
}

// What an Interfaces line names: each code span, by its leading identifier when it is a signature (`f(x): T` is f).
// shortcut: names are compared as written, and a Consumes with no code span is caught only through its `#N` or
// `owner/repo#N` reference; a ticket that consumes an unnamed thing with no reference to its producer is not held.
const names = (lines: string[]) => lines.flatMap((l) => [...l.matchAll(/`([^`]+)`/g)].map((m) => /^([A-Za-z_$][\w$.]*)\s*[(:<]/.exec(m[1])?.[1] ?? m[1].trim()));
const references = (lines: string[], repo: string) =>
  lines.flatMap((l) => [...l.matchAll(/(?<![\w/.-])(?:([\w.-]+\/[\w.-]+))?#(\d+)\b/g)].map((m) => `${m[1] ?? repo}#${m[2]}`));

type Parsed = PlanInput & { paths: string[]; consumes: string[]; produces: string[]; refs: string[] };

// Whether `a` consumes something `b` produces, by symbol or by naming b's ticket.
const consumes = (a: Parsed, b: Parsed) => a.refs.includes(`${b.repo}#${b.number}`) || a.consumes.some((n) => b.produces.includes(n));

const parse = (t: PlanInput): Parsed => {
  const ticket = parseTicket(t.body);
  return { ...t, paths: ticket.filesOwned.flatMap((f) => f.paths), consumes: names(ticket.consumes), produces: names(ticket.produces), refs: references(ticket.consumes, t.repo) };
};

// Why `b` cannot run beside `a`, or undefined: a shared path in one repo, `b` consuming what `a` produces, or, unless
// `a` already runs, the reverse.
function conflict(b: Parsed, a: Parsed, running = false): string | undefined {
  const shared = a.repo === b.repo ? b.paths.find((p) => a.paths.some((q) => overlaps(p, q))) : undefined;
  if (shared) return `shares ${shared} with ${a.id}`;
  if (consumes(b, a)) return `consumes ${a.id}`;
  if (!running && consumes(a, b)) return `consumed by ${a.id}`;
}

// Considers the tickets by layer, then number: each joins the wave unless it conflicts with work in flight or with a
// member already in it, so the lower layer and the lower number are the ones kept. Paths are compared per repo; Create
// counts as well as Modify and Test, since a ticket that modifies what another creates must wait for it.
function planWave(tickets: PlanInput[], max: number, running: PlanInput[]): WavePlan {
  const parsed = tickets.map(parse);
  const flight = running.map(parse);
  parsed.sort((a, b) => (a.layer ?? Infinity) - (b.layer ?? Infinity) || a.number - b.number || a.repo.localeCompare(b.repo));
  const wave: Parsed[] = [];
  const held: WavePlan["held"] = [];
  for (const b of parsed) {
    const hold = (reason: string) => held.push({ ticket: b.id, reason });
    if (!b.paths.length) {
      hold("no Files owned");
      continue;
    }
    const reason = flight.map((a) => conflict(b, a, true)).find(Boolean) ?? wave.map((a) => conflict(b, a)).find(Boolean);
    if (reason) hold(reason);
    else if (wave.length >= max) hold("wave full");
    else wave.push(b);
  }
  return { wave: wave.map((t) => t.id), held };
}

/**
 * Takes `--running <tickets>` out of a command's arguments, for `spp next` and `spp wave plan` alike: the list, or
 * undefined without the flag, and the other arguments. A missing or malformed list is one usage error.
 *
 * @internal
 */
export function runningFlag(args: string[]): { list: string | undefined; rest: string[] } {
  const at = args.indexOf("--running");
  if (at < 0) return { list: undefined, rest: args };
  const list = args[at + 1];
  if (list === undefined || !TICKETS.test(list)) throw new UsageError("--running takes 101,owner/repo#7,... or issue URLs");
  return { list, rest: args.filter((_, i) => i !== at && i !== at + 1) };
}

/**
 * The URLs of the tickets a `--running` list names (a number in the Epic's repo, `owner/repo#N` or the issue URL), in
 * any state, landed ones included, since a worker resumed for a main-gate fix works on a landed ticket. `spp next`
 * passes the set to both `wavePlan` and `planNext`. A name that matches no ticket is ignored.
 *
 * @internal
 */
export function runningTickets(state: EpicState, list: string | undefined): Set<string> {
  const same = sameTicket(state.epic.repo);
  return new Set(state.tickets.filter((t) => list?.split(",").some((s) => same(s, t.url))).map((t) => t.url));
}

/**
 * The wave over the state's ready tickets, held against every in-flight ticket (see `inFlight` in plan-next.ts) and
 * every running ticket that has not landed, reading each one's body for its Files owned and Interfaces. Such a running
 * ticket is held itself, with the reason `RUNNING`.
 *
 * @internal
 */
export async function wavePlan(state: EpicState, max: number, all: Set<string> = new Set()): Promise<WavePlan> {
  const running = new Set(state.tickets.filter((t) => !t.landed && all.has(t.url)).map((t) => t.url));
  const id = (t: Ticket) => (t.repo === state.epic.repo ? String(t.number) : `${t.repo}#${t.number}`);
  const input = async (t: Ticket): Promise<PlanInput> => ({
    id: id(t),
    number: t.number,
    repo: t.repo,
    layer: t.layer,
    body: (JSON.parse(await runGh(["issue", "view", t.url, "--json", "body"])) as { body: string }).body ?? "",
  });
  const [ready, flight] = await Promise.all([
    Promise.all(state.tickets.filter((t) => t.state === "ready" && !running.has(t.url)).map(input)),
    Promise.all(state.tickets.filter((t) => inFlight(t) || running.has(t.url)).map(input)),
  ]);
  const plan = planWave(ready, max, flight);
  const held = state.tickets.filter((t) => running.has(t.url)).map((t) => ({ ticket: id(t), reason: RUNNING }));
  return { wave: plan.wave, held: [...held, ...plan.held] };
}

async function runPlan(args: string[]): Promise<number> {
  const { list, rest } = runningFlag(args);
  const at = rest.indexOf("--max");
  const max = at < 0 ? DEFAULT_WAVE_MAX : Number(rest[at + 1]);
  const epic = rest.filter((a, i) => a !== "--json" && (at < 0 || (i !== at && i !== at + 1)));
  if (epic.length !== 1 || !Number.isInteger(max) || max < 1) throw new UsageError("");
  const state = derive((await fetchSnapshot(parseIssue(epic[0]).arg))!);
  const plan = await wavePlan(state, max, runningTickets(state, list));
  process.stdout.write(
    rest.includes("--json")
      ? JSON.stringify(plan, null, 2) + "\n"
      : `wave: ${plan.wave.join(", ") || "none"}\n` + plan.held.map((h) => `held: ${h.ticket} (${h.reason})\n`).join(""),
  );
  return 0;
}

/**
 * Plans the next Wave, or records a wave, a pull request, a panel round or a gate's finding outcomes on the wave
 * comment.
 *
 * @param args - `plan <epic>` with `--max N`, `--running` with the tickets whose workers the build started and that
 *   have not reported back, and `--json` for the {@link WavePlan} shape; or the Epic (an issue
 *   number in the current repo or an issue URL), then `add`, `pr`, `panel` or `outcomes` and that form's flags.
 * @returns 0 when the plan is printed or the comment written; 2 on a usage error (a `pr` for a ticket no wave holds
 *   included, and an `outcomes` `--set` naming a finding no entry holds), with the usage on stderr; 1 when `gh` fails,
 *   the stored trailer does not decode or an `outcomes` `--merged` file cannot be used (the reason names the file), on
 *   stderr.
 * @example
 * ```bash
 * spp wave plan 197 --max 3 --json
 * spp wave 197 add --n 1 --tickets 200,201 --workers w1,w2 --started 2026-11-02T09:00:00Z --edges none
 * spp wave 197 panel --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --verdict MERGE
 * spp wave 197 outcomes --gate slice --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --merged merged.json
 * spp wave 197 outcomes --gate slice --pr https://github.com/syn54x/skills-plus-plus/pull/9 --round 1 --set F1=fixed,N2=dismissed
 * ```
 */
export function run(args: string[]): Promise<number> {
  if (args[0] === "plan") return guarded(() => "wave plan", USAGE, () => runPlan(args.slice(1)));
  const [epic, op, ...rest] = args;
  const known = op !== undefined && Object.hasOwn(FLAGS, op);
  return guarded(() => (known ? `wave ${op}` : "wave"), USAGE, async () => {
    if (epic === undefined) throw new UsageError("");
    if (!known) throw new UsageError("wave takes add, pr, panel or outcomes");
    const e = parseIssue(epic);
    const f = Object.fromEntries(flagPairs(rest, [...FLAGS[op], "--by"]));
    const by = f["--by"] === undefined ? undefined : parseBy(f["--by"]);
    let reopen = false;
    const merge = merger(op, f, e.repoFlag.length ? e.repo : null, () => (reopen = true));
    const { url } = await updateMarker(epic, "<!-- sdd-wave -->", render, (old) => {
      const data = { waves: [], panel: [], ...old } as WaveData;
      merge(data);
      return data;
    }, by);
    // An outcome changed on a raced gate: the pull request's Race record is pending again, so the next checkpoint
    // offers it and `spp race file` rebuilds it from the outcomes just written. The comment write already stands.
    if (reopen) {
      try {
        reopenRace(currentRepo(), f["--pr"]);
      } catch (err) {
        process.stderr.write(`spp wave outcomes: Race record not reopened: ${err instanceof Error ? err.message : err}\n`);
      }
    }
    print(url);
  });
}
