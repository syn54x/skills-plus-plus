// The race log and the Race record. `spp race note` appends one note per raced round to the race log, a JSONL file
// beside the Signal log of the checkout's repo; `spp race file` builds one Race record from a pull request's notes and
// the outcomes the Epic's wave comment holds, and marks the pull request filed. Building the record is pure: notes,
// outcomes and a mode in, the readable text and the trailer's data out. spp/src/commands/race.ts does the GitHub part.
import { readFileSync } from "node:fs";
import type { GateOutcomes } from "./commands/wave.ts";
import { firstOutcome, parseRacedFindings, type Severity } from "./findings.ts";
import { append, logLines, signalsFile, stateEnv } from "./signals.ts";
import { encodeTrailer } from "./snapshot.ts";

/** The first line of a Race record comment. */
export const RACE_MARKER = "<!-- spp-race-record -->";

/** The first line of the body of the issue a repo's Race records are filed on. */
export const RACE_ISSUE_MARKER = "<!-- spp-race/1 -->";

/** The label the issue a repo's Race records are filed on carries, when its filer could label it. */
export const RACE_LABEL = "review-race";

/** Which review raised a finding at a raced gate: today's `review`, `review-next`, or `both`. */
export type RaceSource = "review" | "review-next" | "both";

// What became of a finding: the outcome the wave comment holds for it, else the one its note gave.
type RaceOutcome = RaceRecord["findings"][number]["outcome"];

/** The two reviews a raced gate runs. */
export const REVIEWS = ["review", "review-next"] as const;

/**
 * One raced pull request's Race record, as the trailer of its comment holds it (the maker `by` is added beside it).
 * `key` keys the person's one comment per pull request and names no project. `verdicts` holds one `<verdict>` string
 * per noted round, in round order; `tokens` and `minutes` are summed over the rounds that recorded them, `null` when
 * none did. The optional keys are present only under Full Detail.
 */
export type RaceRecord = {
  /** The record format, 1. */
  record: 1;
  /** `repoKey` of the pull request's lowercased URL under the person's tally secret. */
  key: string;
  /** The spp version that built the record. */
  version: string;
  /** `slice` for a Slice gate, `main` for the Main gate. */
  gate: "slice" | "main";
  /** The Self-improvement mode the record was built under: the lower of the checkout's and the pull request's repo's. */
  mode: "Anonymous" | "Full Detail";
  /** Whether it was filed unattended, under Submission mode Auto. */
  auto: boolean;
  /** Each review's verdict per round and its summed cost. */
  reviews: Record<"review" | "review-next", { verdicts: string[]; tokens: number | null; minutes: number | null }>;
  /** Every finding of every noted round. */
  findings: {
    source: RaceSource;
    severity: Severity;
    outcome: "raised" | "confirmed" | "refuted" | "fixed" | "dismissed";
    round: number;
    head?: string;
    path?: string;
    line?: number;
    words?: string;
    /**
     * On a shared (`both`) finding, review-next's side of each finding folded into it, with that side's own severity and
     * outcome; under Full Detail also its `N<n>` id, line and words. The finding's own fields are today's side.
     */
    nextFindings?: { severity: Severity; outcome: "raised" | "confirmed" | "refuted" | "fixed" | "dismissed"; id?: string; line?: number; words?: string }[];
  }[];
  /** The pull request's `owner/repo`, under Full Detail. */
  repo?: string;
  /** The pull request's number, under Full Detail. */
  pr?: number;
};

/**
 * A finding as a note keeps it: what the `--race` output gave, and its first outcome. A shared finding's fields are
 * today's side, and `nextFindings` holds review-next's side of each finding folded into it, each with its own first outcome.
 */
export type NotedFinding = {
  id: string;
  source: RaceSource;
  severity: Severity;
  file: string;
  line: number;
  title: string;
  body: string;
  outcome: RaceOutcome;
  nextFindings?: { id: string; severity: Severity; line: number; title: string; body: string; outcome: RaceOutcome }[];
};

/** One review's cost in a round, as the harness reported it; `null` when it reported none. */
export type Cost = { tokens: number | null; minutes: number | null };

/** One raced round as `spp race note` writes it to the race log. */
export type Note = {
  type: "note";
  at: string;
  epic: string;
  gate: "slice" | "main";
  pr: string;
  round: number;
  head: string;
  verdicts: Record<"review" | "review-next", string>;
  cost: Record<"review" | "review-next", Cost>;
  findings: NotedFinding[];
};

// The other lines of the race log: a pull request filed or skipped, its outcomes changed by `spp wave outcomes --set`
// after a note, and an issue created for a repo key (written the moment it exists, so a failure later in the run cannot
// lead to a second one).
type Mark =
  | { type: "filed" | "skipped"; at: string; pr: string; issue?: number; key?: string }
  | { type: "outcomes"; at: string; pr: string }
  | { type: "created"; at: string; key: string; issue: number };
type Line = Note | Mark;

// owner__repo.race.jsonl beside the Signal log.
const raceFile = (repo: string) => signalsFile(stateEnv(process.env), repo).replace(/\.signals\.jsonl$/, ".race.jsonl");
const lines = (repo: string) => logLines<Line>(raceFile(repo)) as Line[];
const samePr = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const now = () => new Date().toISOString();

/** Appends a note to the race log of `repo`. */
export function writeNote(repo: string, note: Omit<Note, "type" | "at">): void {
  append(raceFile(repo), { type: "note", at: now(), ...note });
}

/** Appends a mark: a pull request filed on an issue, or an issue created for a repo key. */
export function writeMark(repo: string, mark: { type: "filed"; pr: string; issue: number; key: string } | { type: "created"; key: string; issue: number }): void {
  append(raceFile(repo), { at: now(), ...mark });
}

/**
 * Records that the pull request's finding outcomes changed after it was noted (a `--set` on a raced wave entry), so
 * `pendingRaces` offers its Race record again and the next `spp race file` rebuilds it from the current outcomes.
 */
export function reopenRace(repo: string, pr: string): void {
  append(raceFile(repo), { type: "outcomes", at: now(), pr });
}

/** The pull request's notes, the last one for each gate and round, in round order. */
export function notesFor(repo: string, pr: string): Note[] {
  const last = new Map<string, Note>();
  for (const l of lines(repo)) if (l.type === "note" && samePr(l.pr, pr)) last.set(`${l.gate} ${l.round}`, l);
  return [...last.values()].sort((a, b) => a.round - b.round);
}

/** The issue last created for, or filed on under, a repo key; null when the log names none. */
export function lastIssue(repo: string, key: string): number | null {
  const l = lines(repo).filter((l) => (l.type === "created" || l.type === "filed") && l.key === key && typeof l.issue === "number").at(-1);
  return (l as { issue?: number } | undefined)?.issue ?? null;
}

/**
 * The pull requests of the race log of `repo` (`owner/repo`, the checkout's) that hold a note, or an outcome change
 * after a note, later than the last time `spp race file` filed them and were never skipped, in the order of each one's
 * first note. `pr` and `epic` are URLs, from the latest note. A missing log gives none.
 */
export function pendingRaces(repo: string): { pr: string; gate: "slice" | "main"; epic: string }[] {
  const out = new Map<string, { note: Note; at: number; filed: number; skipped: boolean }>();
  lines(repo).forEach((l, i) => {
    if (l.type === "created") return;
    const k = l.pr?.toLowerCase();
    if (typeof k !== "string") return;
    const e = out.get(k);
    if (l.type === "note") out.set(k, { filed: -1, skipped: false, ...e, note: l, at: i });
    else if (e && l.type === "outcomes") e.at = i;
    else if (e && l.type === "filed") e.filed = i;
    else if (e && l.type === "skipped") e.skipped = true;
  });
  return [...out.values()].filter((e) => !e.skipped && e.at > e.filed).map(({ note: n }) => ({ pr: n.pr, gate: n.gate, epic: n.epic }));
}

/** Marks the pull request skipped for good; false, writing nothing, when the log holds no note for it. */
export function skipRace(repo: string, pr: string): boolean {
  if (!lines(repo).some((l) => l.type === "note" && samePr(l.pr, pr))) return false;
  append(raceFile(repo), { type: "skipped", at: now(), pr });
  return true;
}

/**
 * The findings of a `spp findings merge ... --json --race` file, read by `parseRacedFindings`, each with its first
 * outcome: `confirmed` or `refuted` from its own `verify.answer`, else `raised`. A shared finding is today's side, so a
 * review-next answer on it never becomes its outcome. Throws an Error starting with the path when the file cannot be
 * read, is not JSON, or does not hold a raced list.
 */
export function readMerged(path: string): NotedFinding[] {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new Error(`${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return parseRacedFindings(json, path).map((f) => ({
    id: f.id, source: f.source, severity: f.severity, file: f.file, line: f.line, title: f.title, body: f.body, outcome: firstOutcome(f),
    ...(f.nextFindings && { nextFindings: f.nextFindings.map((n) => ({ id: n.id, severity: n.severity, line: n.line, title: n.title, body: n.body, outcome: firstOutcome(n) })) }),
  }));
}

/** A finding's words: its title, then its body with every fenced block taken out and whitespace runs folded to one space. */
export function findingWords(title: string, body: string): string {
  const prose: string[] = [];
  let fence: string | null = null;
  for (const line of body.split("\n")) {
    const open = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence === null && open) fence = open[1];
    else if (fence !== null && line.trim().startsWith(fence)) fence = null;
    else if (fence === null) prose.push(line);
  }
  return [title, prose.join(" ")].map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).join(": ");
}

/** The repo's issue title, `Race records: <repo key>`. */
export const raceIssueTitle = (key: string): string => `Race records: ${key}`;

/** The repo's issue body: the marker, one sentence, and a trailer holding `{ race: <repo key> }`. */
export const raceIssueBody = (key: string): string =>
  `${RACE_ISSUE_MARKER}\nEach comment on this issue is the Race record of one raced pull request, filed by spp.\n${encodeTrailer({ race: key })}\n`;

const sum = (xs: (number | null)[]) => (xs.some((x) => x !== null) ? xs.reduce<number>((a, x) => a + (x ?? 0), 0) : null);
/**
 * `s` as a Markdown code span, so GitHub turns no `@name` in it into a mention and no `#12` into a link, while the
 * text still reads exactly as the trailer holds it: the fence is one backtick longer than the longest run inside, padded
 * with a space when `s` starts or ends with a backtick. An empty `s` stays empty.
 */
export function codeSpan(s: string): string {
  if (!s) return "";
  const fence = "`".repeat(Math.max(0, ...(s.match(/`+/g) ?? []).map((run) => run.length)) + 1);
  const pad = s.startsWith("`") || s.endsWith("`") ? " " : "";
  return `${fence}${pad}${s}${pad}${fence}`;
}

const shown = (x: number | null) => (x === null ? "not recorded" : String(x));

/**
 * The Race record of one pull request from its notes (one per round, in round order) and the wave comment's outcome
 * entries: `data` is the trailer's {@link RaceRecord} and `render` the readable text above it, which shows every value
 * the trailer holds. Under Full Detail `repo` and `pr` name the pull request.
 */
export function buildRecord(
  notes: Note[],
  outcomes: GateOutcomes[],
  opts: { key: string; version: string; mode: "Anonymous" | "Full Detail"; auto: boolean; repo: string; pr: number },
): { render: string; data: RaceRecord } {
  const full = opts.mode === "Full Detail";
  const gate = notes[0].gate;
  const reviews = Object.fromEntries(
    REVIEWS.map((r) => [r, { verdicts: notes.map((n) => n.verdicts[r]), tokens: sum(notes.map((n) => n.cost[r].tokens)), minutes: sum(notes.map((n) => n.cost[r].minutes)) }]),
  ) as RaceRecord["reviews"];
  const findings: RaceRecord["findings"] = notes.flatMap((n) => {
    const entry = outcomes.find((o) => o.gate === n.gate && samePr(o.pr, n.pr) && o.round === n.round);
    return n.findings.map((f) => {
      const recorded = entry?.findings.find((e) => e.id === f.id);
      // Each side keeps its own outcome: the wave comment's for that side, else the note's.
      const sides = f.nextFindings?.map((s) => ({
        severity: s.severity,
        outcome: recorded?.nextFindings?.find((e) => e.id === s.id)?.outcome ?? s.outcome,
        ...(full && { id: s.id, line: s.line, words: findingWords(s.title, s.body) }),
      }));
      return {
        source: f.source,
        severity: f.severity,
        outcome: recorded?.outcome ?? f.outcome,
        round: n.round,
        ...(full && { head: n.head, path: f.file, line: f.line, words: findingWords(f.title, f.body) }),
        ...(sides?.length && { nextFindings: sides }),
      };
    });
  });
  const data: RaceRecord = { record: 1, key: opts.key, version: opts.version, gate, mode: opts.mode, auto: opts.auto, reviews, findings, ...(full && { repo: opts.repo, pr: opts.pr }) };

  const counts = new Map<string, number>();
  // A shared finding's review-next sides count as their own rows, under the source `both, review-next side`.
  for (const [round, source, f] of findings.flatMap((f) => [[f.round, f.source, f] as const, ...(f.nextFindings ?? []).map((s) => [f.round, "both, review-next side", s] as const)])) {
    const k = `| ${round} | ${source} | ${f.severity} | ${f.outcome} |`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const sideLines = (f: RaceRecord["findings"][number]) =>
    (f.nextFindings ?? []).map((s) => `  - review-next side ${s.id}, ${s.severity}, ${s.outcome}, line ${s.line}: ${codeSpan(s.words!)}`);
  const sections = [
    `**Race record** of one raced pull request at the ${gate} gate, built by spp race ${opts.version} (record format 1).`,
    [
      `**Key:** ${opts.key}`,
      `**Self-improvement mode:** ${opts.mode}`,
      ...(full ? [`**Repo:** ${opts.repo}`, `**Pull request:** ${opts.pr}`] : []),
      `**Filed:** ${opts.auto ? "by spp, unattended (Submission mode Auto)" : "after the person read it (Submission mode Review)"}`,
    ].join("\n"),
    ["| Review | Round | Verdict |", "| --- | --- | --- |", ...REVIEWS.flatMap((r) => notes.map((n) => `| ${r} | ${n.round} | ${n.verdicts[r]} |`))].join("\n"),
    ["| Review | Tokens | Minutes |", "| --- | --- | --- |", ...REVIEWS.map((r) => `| ${r} | ${shown(reviews[r].tokens)} | ${shown(reviews[r].minutes)} |`)].join("\n"),
    !findings.length
      ? "**Findings:** none"
      : full
        ? ["**Findings:**", "", ...findings.flatMap((f) => [`- Round ${f.round}, ${f.source}, ${f.severity}, ${f.outcome}, at ${f.head}, ${codeSpan(f.path!)} line ${f.line}: ${codeSpan(f.words!)}`, ...sideLines(f)])].join("\n")
        : ["| Round | Source | Severity | Outcome | Findings |", "| --- | --- | --- | --- | --- |", ...[...counts].map(([k, n]) => `${k} ${n} |`)].join("\n"),
  ];
  return { render: sections.join("\n\n"), data };
}
