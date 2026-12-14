// The deterministic half of the panel report: Persona findings in, one deduplicated list out. Pure: no network,
// filesystem or environment, so the same findings always give the same list and the same ids.

/** How much a finding matters. */
export type Severity = "critical" | "important" | "minor";
export const SEVERITIES = ["critical", "important", "minor"] as const satisfies readonly Severity[];

/** One finding as a Persona reports it. */
export type Finding = {
  /** The file it is about. */
  file: string;
  /** The line in that file. */
  line: number;
  /** A one-line title. */
  title: string;
  /** How much it matters. */
  severity: Severity;
  /** 0 to 100; under 80 the finding is dropped. */
  confidence: number;
  /** The Law tag it cites, if any. */
  law?: string;
  /** The finding's text. */
  body: string;
};
/** One Persona's findings file, the input of `spp findings merge`. */
export type PersonaFindings = {
  /** The Persona's name. */
  persona: string;
  /** Everything it found. */
  findings: Finding[];
};
/** A finding after the merge, standing for every Persona finding it absorbed. */
export type Merged = {
  /** `F1`, `F2` and so on, in the merged list's order: most severe first, then by file and line. */
  id: string;
  /** The file it is about. */
  file: string;
  /** The line in that file. */
  line: number;
  /** A one-line title. */
  title: string;
  /** The highest severity among the findings merged into it. */
  severity: Severity;
  /** Every Persona that reported it. */
  personas: string[];
  /** The Law tag it cites, if any. */
  law?: string;
  /** The finding's text. */
  body: string;
  /** The Verify pass's answer, present only when one was given for this finding. */
  verify?: { answer: Verification["answer"]; evidence: string };
};
/**
 * One Verify pass answer, one JSON object per line of the `--verified` file: the verifier's reply on one Critical or
 * Important merged finding, which it names by `id` and repeats the `title` of. A REFUTED finding counts toward no verdict.
 */
export type Verification = { id: string; title: string; answer: "CONFIRMED" | "REFUTED"; evidence: string };
export type MergeResult = {
  findings: Merged[];
  counts: { severity: Record<string, number>; persona: Record<string, number>; verify?: { confirmed: number; refuted: number } };
  dropped: number; // findings under MIN_CONFIDENCE, which never reach the list
  recheck: string[]; // ids of merged findings that absorbed a finding from a `rechecks` input
  lines: Record<string, number[]>; // for each merged id, the distinct lines its findings sat on, ascending
};

export const MIN_CONFIDENCE = 80;
// Findings of one normalised title on a file are one when their lines sit less than WINDOW from the first of them, and
// those title clusters are one group, whatever their titles, when their first lines sit less than WINDOW from the
// group's first: Personas rarely word one defect the same. A tagged title (see `tagOf`) merges only with its own tag.
export const WINDOW = 5;

const normal = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// The title prefixes the panel's skills give meaning to (VERDICT.md): a `ticket-mandated:` finding is a person's call, so
// merging a real Critical into one would turn FIX FIRST into HUMAN DECISION. An untagged title has the tag "".
const tagOf = (title: string) => /^(ticket-mandated:|candidate adr:|check after deploy:|terminology)/i.exec(title)?.[1].toLowerCase() ?? "";
const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
const rank = (s: Severity) => SEVERITIES.indexOf(s);

// Checks one persona file's JSON; throws an Error that names `where`.
export function parsePersonaFindings(json: unknown, where: string): PersonaFindings {
  const bad = (what: string): never => {
    throw new Error(`${where}: ${what}`);
  };
  const o = json as { persona?: unknown; findings?: unknown };
  if (typeof o?.persona !== "string" || !o.persona) bad("persona must be a non-empty string");
  if (!Array.isArray(o.findings)) bad("findings must be an array");
  const findings = (o.findings as Record<string, unknown>[]).map((f, i): Finding => {
    const at = (what: string) => bad(`findings[${i}].${what}`);
    const severity = typeof f?.severity === "string" ? f.severity.toLowerCase() : "";
    if (!SEVERITIES.includes(severity as Severity)) at(`severity must be one of ${SEVERITIES.join(", ")}`);
    if (typeof f.file !== "string" || !f.file) at("file must be a non-empty string");
    if (!Number.isInteger(f.line)) at("line must be an integer");
    if (typeof f.title !== "string" || !f.title) at("title must be a non-empty string");
    if (typeof f.confidence !== "number") at("confidence must be a number");
    if (typeof f.body !== "string") at("body must be a string");
    if (f.law !== undefined && typeof f.law !== "string") at("law must be a string");
    return { file: f.file as string, line: f.line as number, title: f.title as string, severity: severity as Severity, confidence: f.confidence as number, law: f.law as string | undefined, body: f.body as string };
  });
  return { persona: o.persona as string, findings };
}

/**
 * The panel's verdict: FIX FIRST when a reading failed, a Persona never reported or a critical finding that is not
 * ticket-mandated stands (HUMAN DECISION from round 3 on); else HUMAN DECISION when an important finding stands, the checks are pending or a
 * finding is ticket-mandated; else MERGE.
 */
export type PanelVerdict = "MERGE" | "FIX FIRST" | "HUMAN DECISION";
export type Reading = "pass" | "fail";
// What the panel read besides the findings: the review skill's Spec and Coherence verdicts, Verify on the head, the
// checks, and the Personas that never reported. `round` is 1 for the first panel and one more for each look after a fix.
export type Readings = { round: number; spec: Reading; coherence: Reading; verify: Reading; checks: Reading | "pending" | "none"; missing: string[] };

// Fix rounds allowed before a person decides: the verdict of round 3 or later is never FIX FIRST.
export const CAP_ROUND = 3;

// The first row that holds wins (skills/review-panel/VERDICT.md). A finding titled `ticket-mandated:` is what the
// ticket asked for, so it never sends a worker to undo it: it is a person's call at any severity.
// A finding the Verify pass refuted counts toward no row, whatever its severity or tag.
export function panelVerdict(result: MergeResult, r: Readings): PanelVerdict {
  const standing = result.findings.filter((f) => f.verify?.answer !== "REFUTED");
  const mandated = standing.filter((f) => /^ticket-mandated:/i.test(f.title));
  const critical = standing.filter((f) => f.severity === "critical" && !mandated.includes(f));
  const broken = r.spec === "fail" || r.coherence === "fail" || r.verify === "fail" || r.checks === "fail" || r.missing.length > 0 || critical.length > 0;
  if (broken) return r.round >= CAP_ROUND ? "HUMAN DECISION" : "FIX FIRST";
  const open = standing.some((f) => f.severity === "important") || r.checks === "pending" || mandated.length > 0;
  return open ? "HUMAN DECISION" : "MERGE";
}

type Candidate = Finding & { persona: string; recheck: boolean };
const byPlace = (a: Candidate, b: Candidate) => cmp(a.line, b.line) || cmp(a.persona, b.persona) || cmp(a.confidence, b.confidence) || cmp(normal(a.title), normal(b.title));

// `rechecks` are the inputs that re-report an earlier finding; the merged findings they reach are listed in `recheck`.
export function mergeFindings(inputs: PersonaFindings[], rechecks: ReadonlySet<PersonaFindings> = new Set()): MergeResult {
  const all: Candidate[] = inputs.flatMap((p) => p.findings.map((f) => ({ ...f, persona: p.persona, recheck: rechecks.has(p) })));
  const kept = all.filter((f) => f.confidence >= MIN_CONFIDENCE);

  // Two passes per file, over sorted input so the clusters never depend on the file order. First, findings of one
  // normalised title cluster by line: one joins the open title cluster when it sits less than WINDOW lines from that
  // cluster's first line. Second, whole title clusters fold whatever their titles, within one tag: one joins the open
  // group when its first line sits less than WINDOW lines from the group's first line. A title cluster is never split,
  // so every merge of one title stays, which a single pass anchored at a neighbour's line could undo.
  const byTitle = new Map<string, Candidate[]>();
  for (const f of kept) {
    const key = `${f.file}\0${normal(f.title)}`;
    byTitle.set(key, [...(byTitle.get(key) ?? []), f]);
  }
  const titleClusters: Candidate[][] = [];
  for (const group of byTitle.values()) {
    group.sort(byPlace);
    let open: Candidate[] | undefined;
    for (const f of group) {
      if (open && f.line - open[0].line < WINDOW) open.push(f);
      else titleClusters.push((open = [f]));
    }
  }
  const byTag = new Map<string, Candidate[][]>();
  for (const t of titleClusters) {
    const key = `${t[0].file}\0${tagOf(t[0].title)}`; // titles that differ only in punctuation share a cluster; its first finding names the tag
    byTag.set(key, [...(byTag.get(key) ?? []), t]);
  }
  const clusters: Candidate[][] = [];
  for (const group of byTag.values()) {
    group.sort((a, b) => byPlace(a[0], b[0]));
    let open: Candidate[] | undefined;
    for (const t of group) {
      if (open && t[0].line - open[0].line < WINDOW) open.push(...t);
      else clusters.push((open = [...t]));
    }
  }
  for (const c of clusters) c.sort(byPlace);

  // The highest severity speaks (then the most confident, then the first persona by name); every persona is kept, and
  // each other title stays in the body so a fixer still sees a second defect that sits on a neighbouring line.
  const merged = clusters.map((c) => {
    const [top] = [...c].sort((a, b) => rank(a.severity) - rank(b.severity) || b.confidence - a.confidence || cmp(a.persona, b.persona) || cmp(a.line, b.line));
    // The speaker's Law tag when it cites one: `spp retro` counts findings by it, and an absorbed defect's tag would misfile this one.
    const law = top.law || [...c].sort((a, b) => cmp(a.persona, b.persona)).find((f) => f.law)?.law;
    const personas = [...new Set(c.map((f) => f.persona))].sort(cmp);
    const spoken = new Set([normal(top.title)]);
    const also: string[] = [];
    for (const f of c) { // c is in line, then persona, order: the first finding to use a title is the one named
      if (spoken.has(normal(f.title))) continue;
      spoken.add(normal(f.title));
      also.push(`Also reported as: ${f.title} (${f.persona}, line ${f.line})`);
    }
    const body = also.length ? `${top.body}\n\n${also.join("\n")}` : top.body;
    const lines = [...new Set(c.map((f) => f.line))].sort(cmp);
    return { file: top.file, line: top.line, title: top.title, severity: top.severity, personas, ...(law && { law }), body, recheck: c.some((f) => f.recheck), lines };
  });
  merged.sort((a, b) => rank(a.severity) - rank(b.severity) || cmp(a.file, b.file) || cmp(a.line, b.line) || cmp(normal(a.title), normal(b.title)) || cmp(a.personas.join(), b.personas.join()));

  const findings: Merged[] = merged.map(({ recheck: _, lines: __, ...m }, i) => ({ id: `F${i + 1}`, ...m }));
  const recheck = findings.filter((_, i) => merged[i].recheck).map((f) => f.id);
  const lines = Object.fromEntries(findings.map((f, i) => [f.id, merged[i].lines]));
  const severity = Object.fromEntries(SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]));
  const persona = Object.fromEntries([...new Set(inputs.map((p) => p.persona))].sort(cmp).map((p) => [p, findings.filter((f) => f.personas.includes(p)).length]));
  return { findings, counts: { severity, persona }, dropped: all.length - kept.length, recheck, lines };
}

/**
 * Puts the Verify pass's answers (`text`, JSON Lines, blank lines ignored) on the merged findings and tallies them in
 * `counts.verify`. Throws an Error naming `where` and the line when a line is not JSON, `answer` is not CONFIRMED or
 * REFUTED, `evidence` is empty, `id` names no Critical or Important finding, `title` differs from its finding's, or an
 * `id` is answered twice.
 */
export function applyVerifications(result: MergeResult, text: string, where: string): MergeResult {
  const answers = new Map<string, Merged["verify"]>();
  text.split("\n").forEach((raw, i) => {
    if (!raw.trim()) return;
    const bad = (what: string): never => {
      throw new Error(`${where}:${i + 1}: ${what}`);
    };
    let v: Partial<Record<keyof Verification, unknown>> = {};
    try {
      v = JSON.parse(raw);
    } catch {
      bad("not JSON");
    }
    if (v?.answer !== "CONFIRMED" && v?.answer !== "REFUTED") bad("answer must be CONFIRMED or REFUTED");
    if (typeof v.evidence !== "string" || !v.evidence.trim()) bad("evidence must be a non-empty string");
    const f = result.findings.find((m) => m.id === v.id && m.severity !== "minor");
    if (!f) bad(`id ${JSON.stringify(v.id)} names no critical or important finding`);
    else if (v.title !== f.title) bad(`title does not match ${f.id}'s title`);
    else if (answers.has(f.id)) bad(`${f.id} is answered twice`);
    else answers.set(f.id, { answer: v.answer as Verification["answer"], evidence: v.evidence as string });
  });
  const findings = result.findings.map((f) => (answers.has(f.id) ? { ...f, verify: answers.get(f.id) } : f));
  const confirmed = [...answers.values()].filter((a) => a?.answer === "CONFIRMED").length;
  return { ...result, findings, counts: { ...result.counts, verify: { confirmed, refuted: answers.size - confirmed } } };
}

/**
 * Which review raised a finding at a raced gate: `review` (today's review), `review-next`, or `both`, today's finding
 * at a place `review-next` also raised a finding.
 */
export type Source = "review" | "review-next" | "both";
export const SOURCES = ["review", "review-next", "both"] as const satisfies readonly Source[];
/**
 * One finding of the raced list, raised by one review. Today's keep their `F<n>` ids; `review-next`'s are `N<n>`, `n`
 * being its `F<n>` in `review-next`'s own list, each with its own line, severity, words and Verify pass answer. Where the
 * two share a place, today's finding is `both` and names `review-next`'s in `next`, and each of those is `review-next`
 * and names today's in `shares`: the pairing is a reference between entries, never a nesting.
 */
export type RacedFinding = Merged & { source: Source; next?: string[]; shares?: string };
/** What became of a recorded finding: its first outcome, or `fixed` or `dismissed` once someone marks it. */
export type Outcome = "raised" | "confirmed" | "refuted" | "fixed" | "dismissed";
/** A recorded finding's outcome before anyone marks it: its Verify pass answer, or `raised` when it has none. */
export type FirstOutcome = Exclude<Outcome, "fixed" | "dismissed">;
export const firstOutcome = (f: { verify?: Pick<Verification, "answer"> }): FirstOutcome => (f.verify ? (f.verify.answer === "CONFIRMED" ? "confirmed" : "refuted") : "raised");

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
   * `both` finding names the `review-next` findings at its place in `next`, each of which names it back in `shares`.
   * `raised` means no verifier answered it and nobody has marked it yet.
   */
  findings: {
    id: string;
    severity: Severity;
    title: string;
    outcome: Outcome;
    source?: Source;
    next?: string[];
    shares?: string;
    file?: string;
    line?: number;
  }[];
};

type Check = (what: string) => never;
const isStrings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
// The verify object of one entry, checked; undefined when the entry has none.
function verifyOf(v: unknown, at: Check): Merged["verify"] {
  if (v === undefined) return undefined;
  const o = v as { answer?: unknown; evidence?: unknown } | null;
  if ((o?.answer !== "CONFIRMED" && o?.answer !== "REFUTED") || typeof o.evidence !== "string") at("verify must be { answer: CONFIRMED or REFUTED, evidence }");
  return { answer: o!.answer as Verification["answer"], evidence: o!.evidence as string };
}
// The fields every finding of a merged list carries, checked, and the id against `id`.
function mergedOf(f: Record<string, unknown>, at: Check, id: RegExp, idForm: string): Merged {
  if (typeof f?.id !== "string" || !id.test(f.id)) at(`id must be ${idForm}`);
  if (typeof f.file !== "string" || !f.file) at("file must be a non-empty string");
  if (!Number.isInteger(f.line)) at("line must be an integer");
  if (typeof f.title !== "string" || !f.title) at("title must be a non-empty string");
  if (!SEVERITIES.includes(f.severity as Severity)) at(`severity must be one of ${SEVERITIES.join(", ")}`);
  if (typeof f.body !== "string") at("body must be a string");
  if (f.law !== undefined && typeof f.law !== "string") at("law must be a string");
  if (f.personas !== undefined && !isStrings(f.personas)) at("personas must be a list of strings");
  const law = f.law as string | undefined;
  const verify = verifyOf(f.verify, at);
  return {
    id: f.id as string, file: f.file as string, line: f.line as number, title: f.title as string, severity: f.severity as Severity,
    personas: (f.personas as string[] | undefined) ?? [], ...(law !== undefined && { law }), body: f.body as string, ...(verify && { verify }),
  };
}
// Each entry of a `--json` merge output's `findings`, read by `entry`; throws an Error that names `where`.
function listOf<T>(json: unknown, where: string, entry: (f: Record<string, unknown>, at: Check) => T): T[] {
  const bad = (what: string): never => {
    throw new Error(`${where}: ${what}`);
  };
  const o = json as { findings?: unknown };
  if (!Array.isArray(o?.findings)) bad("findings must be an array");
  return (o.findings as Record<string, unknown>[]).map((f, i) => entry(f ?? {}, (what) => bad(`findings[${i}].${what}`)));
}

// Checks the findings of `review-next`'s `--json` merge output; throws an Error that names `where`.
export function parseNextFindings(json: unknown, where: string): Merged[] {
  return listOf(json, where, (f, at) => mergedOf(f, at, /^F[1-9]\d*$/, "F<n>"));
}

/**
 * Checks the findings of a `spp findings merge --json --race` output, the one reader of that list for every command
 * that records it. Throws an Error that starts with `where` when the list is missing or an entry lacks a field it
 * needs, has an id other than `F<n>` or `N<n>`, a `source` other than `review`, `review-next` or `both`, or a
 * `verify.answer` other than CONFIRMED or REFUTED; or when the pairing does not hold: an `F<n>` is `review` or `both`
 * and an `N<n>` is `review-next`, a `both` finding's `next` lists `N<n>` ids, a `shares` names an `F<n>` and sits only on
 * an `N<n>`, and each `N<n>` in a `next` is an entry whose `shares` names that `F<n>`, and the reverse.
 */
export function parseRacedFindings(json: unknown, where: string): RacedFinding[] {
  const found = listOf(json, where, (f, at): RacedFinding => {
    const m = mergedOf(f, at, /^[FN][1-9]\d*$/, "F<n> or N<n>");
    const source = f.source as Source;
    if (!SOURCES.includes(source)) at(`source must be one of ${SOURCES.join(", ")}`);
    if (m.id.startsWith("F") === (source === "review-next")) at(`source ${source} does not go with id ${m.id}`);
    const ids = (v: unknown, id: RegExp) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && id.test(x));
    if (source === "both" && !ids(f.next, /^N[1-9]\d*$/)) at("next must be a list of N<n> ids on a both finding");
    if (source !== "both" && f.next !== undefined) at("next goes only on a both finding");
    if (f.shares !== undefined && (source !== "review-next" || !ids([f.shares], /^F[1-9]\d*$/))) at("shares must be an F<n> id, on a review-next finding");
    return { ...m, source, ...(f.next !== undefined && { next: f.next as string[] }), ...(f.shares !== undefined && { shares: f.shares as string }) };
  });
  // The two references must name each other, so a reader can follow the pairing either way.
  for (const f of found) {
    const named = f.next
      ? f.next.every((id) => found.find((n) => n.id === id)?.shares === f.id)
      : f.shares === undefined || !!found.find((t) => t.id === f.shares)?.next?.includes(f.id);
    if (!named) throw new Error(`${where}: ${f.id}'s ${f.next ? "next" : "shares"} and its pair do not name each other`);
  }
  return found;
}

/**
 * Puts today's findings and `review-next`'s in one list, one entry per finding. A `review-next` finding on the same file
 * as a today's one, fewer than WINDOW lines away and under the same tag, shares the nearest such one's place (then the
 * lower id): that today's finding becomes `both` and lists it in `next`, and it names that finding in `shares`. Today's
 * findings come first, their own fields unchanged; every `review-next` finding follows as `N<n>`, in its list's order,
 * with its own fields.
 */
export function raceFindings(today: Merged[], next: Merged[]): { findings: RacedFinding[]; source: Record<Source, number> } {
  const num = (id: string) => Number(id.slice(1));
  const shares = new Map<Merged, Merged>();
  for (const n of next) {
    const near = today
      .filter((t) => t.file === n.file && Math.abs(t.line - n.line) < WINDOW && tagOf(t.title) === tagOf(n.title))
      .sort((a, b) => Math.abs(a.line - n.line) - Math.abs(b.line - n.line) || num(a.id) - num(b.id))[0];
    if (near) shares.set(n, near);
  }
  const findings: RacedFinding[] = [
    ...today.map((t): RacedFinding => {
      const ns = next.filter((n) => shares.get(n) === t).map((n) => num(n.id)).sort((a, b) => a - b);
      return ns.length ? { ...t, source: "both", next: ns.map((n) => `N${n}`) } : { ...t, source: "review" };
    }),
    ...next.map((n): RacedFinding => ({ ...n, id: `N${num(n.id)}`, source: "review-next", ...(shares.has(n) && { shares: shares.get(n)!.id }) })),
  ];
  const source = Object.fromEntries(SOURCES.map((s) => [s, findings.filter((f) => f.source === s).length])) as Record<Source, number>;
  return { findings, source };
}

// A path git quoted (non-ASCII or special characters, core.quotePath): drop the quotes and decode \ooo bytes and \" \\ \t \n.
function unquote(path: string): string {
  if (!/^".*"$/.test(path)) return path;
  const bytes: number[] = [];
  const named: Record<string, number> = { t: 9, n: 10, '"': 34, "\\": 92 };
  const inner = Buffer.from(path.slice(1, -1));
  for (let i = 0; i < inner.length; i++) {
    const rest = inner.toString("latin1", i + 1, i + 4);
    if (inner[i] !== 92) bytes.push(inner[i]);
    else if (/^[0-7]{3}$/.test(rest)) (bytes.push(parseInt(rest, 8)), (i += 3));
    else bytes.push(named[String.fromCharCode(inner[++i])] ?? inner[i]);
  }
  return Buffer.from(bytes).toString("utf8");
}

/**
 * The new-side line numbers a unified diff added or changed, by file: the `+` lines of each section under its
 * `+++ b/<path>`. Context and `-` lines are not changed lines, and a section whose `+++` is `/dev/null` has none.
 */
export function changedLines(patch: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  let lines: Set<number> | undefined;
  let next = 0;
  let left = [0, 0]; // old and new lines still owed by the current hunk, so "+++ x" inside a hunk is a + line
  for (const l of patch.split("\n")) {
    if (left[0] > 0 || left[1] > 0) {
      if (l[0] === "+") { lines?.add(next++); left[1]--; }
      else if (l[0] === "-") left[0]--;
      else if (l[0] === "\\") continue; // "\ No newline at end of file"
      else if (l[0] === " " || l === "") { next++; left[0]--; left[1]--; }
      continue;
    }
    const h = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (h) { left = [Number(h[1] ?? 1), Number(h[3] ?? 1)]; next = Number(h[2]); continue; }
    if (l.startsWith("+++ ")) {
      const path = unquote(l.slice(4).split("\t")[0]);
      const file = path.replace(/^b\//, "");
      if (path === "/dev/null") lines = undefined;
      else out.set(file, (lines = out.get(file) ?? new Set()));
    }
  }
  return out;
}
