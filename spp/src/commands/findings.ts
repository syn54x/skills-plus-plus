/**
 * `spp findings merge <file...> [--json] [--verdict <round> ...] [--verified <file> | --race <file>] [--fix-diff <file>]` merges the review panel's Persona findings. Each
 * file is one {@link PersonaFindings}. Findings under 80 confidence are dropped. The rest merge in two passes per file:
 * findings whose titles match once case and punctuation are ignored, less than 5 lines from the first of them, form a title cluster; then title
 * clusters whose first lines are less than 5 lines from the first line of the group they join fold into one finding
 * whatever their titles, so a defect that several Personas word differently counts once. A title cluster is never
 * split. The merged finding keeps the highest severity and every Persona, and its body ends with one
 * `Also reported as: <title> (<Persona>, line <line>)` line for each other title. Its Law tag is the speaking
 * finding's when that cites one. A tagged title (`ticket-mandated:`, `Candidate ADR:`, `Check after deploy:` or
 * `Terminology`) merges only with its own tag.
 * `--verdict` adds the panel's verdict over the merged list, as a last `Verdict:` line or, with `--json`, a `verdict`
 * key; from round 3 a FIX FIRST is written HUMAN DECISION. With `--json` it prints {@link PanelFindings}.
 * `--verified` names a JSON Lines file of Verify pass answers, one {@link Verification} per line (blank lines ignored),
 * each matched to a Critical or Important merged finding by its `id`. A REFUTED finding stays in the list, keeps its id
 * and counts toward no row of the verdict; a CONFIRMED one counts as before. Each answered finding gains
 * `verify: { answer, evidence }` and `counts` gains `verify: { confirmed, refuted }`; the text view ends each answered
 * finding with a `  Verify: <answer> <evidence>` line and adds `Verified: confirmed <n>, refuted <n>` after the dropped
 * count. A finding with no answer counts as it does without `--verified`, whether `--verified` is absent or answers only
 * some findings. Without `--verified`, stdout is unchanged.
 * `--fix-diff` names the patch of the fixes the round reviewed: each merged finding with any of its findings on a line
 * that patch added or changed, and not merged with a `recheck-` file's finding, records a `fix-regression` Signal (the Signal gates apply),
 * and a line on stderr says whether it was recorded. Each merge with `--fix-diff` also records one run of
 * `implement-issue` step `fix round`, which is what the fix-regression rate is counted over. The run is named by the
 * patch's content, `fix diff <hash>` (the first 12 hex characters of its SHA-256), after `pull request <N>` when the
 * patch sits in the panel's `spp-panel-<N>` folder, so merging the same round again records no second run. stdout, the `--json` shape and the exit code do not change.
 * `--race <file>` puts a raced gate's two reviews in one list. The positional files are today's review (the Personas'
 * files, or one file with `"persona": "review"` written from the review comment's finding lines). `<file>` is
 * `review-next`'s side: the `--json` output of `spp findings merge` over its own findings, with `--verified` when its
 * Verify pass ran; only its `findings` key is read, and each entry needs `id` (`F<n>`), `file`, `line`, `title`,
 * `severity` and `body`. Today's findings come first, exactly as without `--race`, each with a `source`. A
 * `review-next` finding is shared with a today's finding on the same file whose `line` differs by fewer than 5 and
 * whose title carries the same tag; the nearest line takes it, then the lower id. A shared finding is today's, its
 * own fields unchanged, with `"source": "both"`, `next` naming the `N<n>` ids it took (`N<n>` for that file's `F<n>`)
 * and `nextFindings` holding each one's own `id`, `line`, `severity`, `title`, `body`, `law` and `verify`, so either
 * side can send it to the author and neither side's answer lands on the other. A today's finding that took none has `"source": "review"`. Each `review-next` finding
 * no today's finding took follows, in the file's order, with its id rewritten `N<n>` and `"source": "review-next"`.
 * `counts` gains `source: { review, review-next, both }` over the whole list; `counts.severity`, `counts.persona`,
 * the verdict and `--fix-diff` stay today's alone. `--race` needs `--json` and does not take `--verified`. Without
 * `--race` no finding has a `source`.
 *
 * @module
 */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, resolve } from "node:path";
import { applyVerifications, changedLines, mergeFindings, panelVerdict, parseNextFindings, parsePersonaFindings, raceFindings, type MergeResult, type Merged, type PanelVerdict, type RacedFinding, type Readings, type Source } from "../findings.ts";
import { guarded, UsageError } from "../markers.ts";
import { recordRun, recordSignal } from "../signals.ts";

export type { Finding, Merged, NextSide, PanelVerdict, PersonaFindings, RacedFinding, Severity, Source, Verification } from "../findings.ts";

/** The panel's findings after the merge: the `--json` shape of `spp findings merge`. */
export type PanelFindings = {
  /**
   * The merged findings, most severe first, then by file and line; the ids follow this order. With `--race`, each is a
   * {@link RacedFinding} and the unshared `review-next` findings follow.
   */
  findings: Merged[] | RacedFinding[];
  /**
   * How many merged findings carry each severity, and how many name each Persona (today's findings only); with
   * `--verified`, how many answers confirmed and refuted; with `--race`, how many findings of the whole list each
   * review raised.
   */
  counts: { severity: Record<string, number>; persona: Record<string, number>; verify?: { confirmed: number; refuted: number }; source?: Record<Source, number> };
  /** The panel's verdict, present only with `--verdict`. */
  verdict?: PanelVerdict;
};

/** The usage text `spp findings --help` prints. */
export const USAGE = `usage: spp findings merge <file...> [--json] [--verified <file> | --race <file>] [--fix-diff <file>]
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
`;

const VALUE_FLAGS = ["--verdict", "--spec", "--coherence", "--verify", "--checks", "--missing", "--fix-diff", "--verified", "--race"];

function readings(flags: Map<string, string>): Readings {
  const get = (name: string) => {
    const v = flags.get(name);
    if (v === undefined) throw new UsageError(`--verdict also needs ${name}`);
    return v;
  };
  const oneOf = <T extends string>(name: string, allowed: readonly T[]): T => {
    const v = get(name);
    if (!allowed.includes(v as T)) throw new UsageError(`${name} takes ${allowed.join(", ")}`);
    return v as T;
  };
  const round = get("--verdict");
  if (!/^[1-9]\d*$/.test(round)) throw new UsageError("--verdict takes a round number, 1 or more");
  const missing = flags.get("--missing");
  return {
    round: Number(round),
    spec: oneOf("--spec", ["pass", "fail"]),
    coherence: oneOf("--coherence", ["pass", "fail"]),
    verify: oneOf("--verify", ["pass", "fail"]),
    checks: oneOf("--checks", ["pass", "fail", "pending", "none"]),
    missing: missing && missing !== "none" ? missing.split(",") : [],
  };
}

function read(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    throw new Error(`${path}: ${e instanceof Error ? e.message : e}`);
  }
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(read(path));
  } catch (e) {
    throw e instanceof SyntaxError ? new Error(`${path}: ${e.message}`) : e;
  }
}

const load = (path: string) => parsePersonaFindings(readJson(path), path);

// A fix round's run name: the patch's content hash, after the pull request its spp-panel-<N> folder names.
function fixRound(path: string, patch: string): string {
  const pr = /^spp-panel-(\d+)$/.exec(basename(dirname(resolve(path))))?.[1];
  return `${pr ? `pull request ${pr} ` : ""}fix diff ${createHash("sha256").update(patch).digest("hex").slice(0, 12)}`;
}

const tally = (counts: Record<string, number>) => Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(", ");

function render(r: MergeResult): string {
  return (
    [
      ...r.findings.flatMap((f) => [
        `${f.id} ${f.severity} ${f.file}:${f.line} [${f.personas.join(", ")}] ${f.title}${f.law ? ` [${f.law}]` : ""}`,
        ...f.body.split("\n").map((l) => `  ${l}`),
        ...(f.verify ? [`  Verify: ${f.verify.answer} ${f.verify.evidence}`] : []),
      ]),
      `Severity: ${tally(r.counts.severity)}`,
      `Personas: ${tally(r.counts.persona)}`,
      `Dropped below confidence 80: ${r.dropped}`,
      ...(r.counts.verify ? [`Verified: confirmed ${r.counts.verify.confirmed}, refuted ${r.counts.verify.refuted}`] : []),
    ].join("\n") + "\n"
  );
}

// Each fix round the panel looked at counts one run of `implement-issue` step `fix round`, silently: the denominator
// of the fix-regression rate, whether or not a finding regressed. `run` names the round by its patch's content, since
// the panel's round number starts again at 1 on a fresh run, so merging the same round again adds no run. Then one
// fix-regression Signal per merged finding on a changed line (any line it absorbed) that no recheck finding was merged
// into, and one stderr line each. recordRun and recordSignal apply the gates and never throw, so nothing here changes the exit code.
async function recordRegressions(result: MergeResult, patch: string, name: string, run: string): Promise<void> {
  await recordRun({ skill: "implement-issue", step: "fix round", artifact: run });
  const changed = changedLines(patch);
  // A merged finding stands on every line its findings sat on, so a neighbour on a context line cannot hide a changed one.
  const regressed = result.findings.flatMap((f) => {
    const line = result.recheck.includes(f.id) ? undefined : result.lines[f.id].find((l) => changed.get(f.file)?.has(l));
    return line === undefined ? [] : [{ f, line }];
  });
  for (const { f, line } of regressed) {
    const evidence = `${f.id} ${f.file}:${line} is on a line ${name} changed: ${f.title}`;
    const r = await recordSignal({ category: "fix-regression", skill: "implement-issue", step: "fix round", evidence });
    const outcome = "skipped" in r ? `not recorded: ${r.skipped}` : "failed" in r ? `not recorded: ${r.failed}` : "recorded";
    process.stderr.write(`fix-regression ${f.id} ${outcome}\n`);
  }
}

/**
 * Merges Persona findings files and, with `--verdict`, gives the panel's verdict.
 *
 * @param args - `merge`, one or more findings files, `--json` for the {@link PanelFindings} shape, and for a verdict
 *   `--verdict <round>` with `--spec pass|fail`, `--coherence pass|fail`, `--verify pass|fail`,
 *   `--checks pass|fail|pending|none` and optionally `--missing name,name` (Personas that never reported). Apart from those, `--fix-diff <file>` records
 *   fix regressions as described above, and `--verified <file>` gives the Verify pass's answers, one
 *   {@link Verification} per line; a finding with no answer counts as it does without `--verified`. With `--json`
 *   and no `--verified`, `--race <file>` adds `review-next`'s findings, each finding marked with its `source`.
 * @returns 0 when it printed the merged list; 2 on a usage error (`--race` without `--json` or with `--verified`
 *   included), with the usage on stderr; 1 when a file cannot be read (the `--fix-diff` patch, the `--verified`
 *   answers and the `--race` file included), does not hold Persona findings, holds a bad answer line, or is a `--race`
 *   file with no `findings` list or an entry missing a needed field, with the reason, naming the file, on stderr and
 *   nothing on stdout.
 * @example
 * ```bash
 * spp findings merge correctness.json security.json --json
 * spp findings merge *.json --verdict 1 --spec pass --coherence pass --verify pass --checks pass --verified answers.jsonl
 * spp findings merge "$ROUND_DIR"/*.json --fix-diff "$PANEL_DIR/fix-2.patch"
 * spp findings merge review.json --json --race next-merged.json --verdict 1 --spec pass --coherence pass --verify pass --checks pass
 * ```
 */
export function run(args: string[]): Promise<number> {
  return guarded(() => "findings merge", USAGE, async () => {
    const [sub, ...rest] = args;
    if (sub !== "merge") throw new UsageError("findings takes merge");
    const files: string[] = [];
    const values = new Map<string, string>();
    let json = false;
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i];
      if (a === "--json") json = true;
      else if (VALUE_FLAGS.includes(a)) {
        if (i + 1 >= rest.length) throw new UsageError(`${a} needs a value`);
        values.set(a, rest[++i]);
      } else if (a.startsWith("--")) throw new UsageError(`unknown flag ${a}`);
      else files.push(a);
    }
    if (!files.length) throw new UsageError("merge needs at least one file");
    // Readings are checked before any file is read, so a bad flag is a usage error and not a missing-file error.
    const r = values.has("--verdict") ? readings(values) : null;
    const stray = VALUE_FLAGS.find((f) => !["--verdict", "--fix-diff", "--verified", "--race"].includes(f) && values.has(f) && !r);
    if (stray) throw new UsageError(`${stray} goes with --verdict`);
    const racePath = values.get("--race");
    if (racePath !== undefined && !json) throw new UsageError("--race goes with --json");
    if (racePath !== undefined && values.has("--verified")) throw new UsageError("--race does not take --verified");
    const inputs = files.map(load);
    const next = racePath === undefined ? undefined : parseNextFindings(readJson(racePath), racePath);
    const fixDiff = values.get("--fix-diff");
    const patch = fixDiff === undefined ? undefined : read(fixDiff);
    const verified = values.get("--verified");
    const merged = mergeFindings(inputs, new Set(inputs.filter((_, i) => basename(files[i]).startsWith("recheck-"))));
    const result = verified === undefined ? merged : applyVerifications(merged, read(verified), verified);
    // Only today's findings decide the verdict: nothing review-next raised or answered counts toward it.
    const verdict = r && panelVerdict(result, r);
    const raced = next && raceFindings(result.findings, next);
    const out: PanelFindings = raced
      ? { findings: raced.findings, counts: { ...result.counts, source: raced.source }, ...(verdict && { verdict }) }
      : { findings: result.findings, counts: result.counts, ...(verdict && { verdict }) };
    if (json) process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    else process.stdout.write(render(result) + (verdict ? `Verdict: ${verdict}\n` : ""));
    if (patch !== undefined && fixDiff !== undefined) await recordRegressions(result, patch, basename(fixDiff), fixRound(fixDiff, patch));
  });
}
