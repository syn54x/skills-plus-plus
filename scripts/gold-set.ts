#!/usr/bin/env node
// Prints the Gold set cases file for the named syn54x/ferro-orm pull requests, as JSON on stdout.
// Usage: node scripts/gold-set.ts <pr>... > scripts/gold-set.json
// Stderr carries one line per finding, "<pr> <id> <label>: <evidence>", or "<pr> clean", for a person
// to check before confirming the labels. Every finding comes out with confirmed: false.
import { execFileSync } from "node:child_process";

export type Label = "real defect" | "false alarm" | "unsettled";
export type Finding = {
  id: string;
  severity: "Critical" | "Important";
  where: string;
  title: string;
  label: Label;
  evidence: string;
  confirmed: boolean;
};
export type Case = {
  pr: number;
  into: string;
  review: "panel" | "single";
  base: string;
  head: string;
  findings: Finding[];
};
export type GoldSet = { repo: "syn54x/ferro-orm"; cases: Case[] };
export type Gh = (args: string[]) => string;

const REPO = "syn54x/ferro-orm";
const API = `repos/${REPO}`;
const defaultGh: Gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

type Entry = { at: string; body: string };
type Raw = { id: string; severity: "Critical" | "Important"; where: string; title: string; sha?: string };

const paged = (gh: Gh, path: string): any[] => JSON.parse(gh(["api", "--paginate", "--slurp", path])).flat();
const byTime = (a: Entry, b: Entry) => Date.parse(a.at) - Date.parse(b.at);

// The first round's Critical and Important bullets of a panel comment, before its next "## " heading.
function panelFindings(body: string): Raw[] {
  const start = body.indexOf("## Findings");
  if (start < 0) return [];
  const section = body.slice(start + "## Findings".length).split(/^## /m)[0];
  const out: Raw[] = [];
  let severity: string | undefined;
  for (const line of section.split("\n")) {
    const heading = /^### (\w+)/.exec(line);
    if (heading) severity = heading[1];
    const m = /^- (F\d+)\b.*? · `([^`]+)`[^@]*@ `([0-9a-f]{7,40})` · (?:conf \d+ · )?(.*)$/.exec(line);
    if (m && (severity === "Critical" || severity === "Important"))
      out.push({ id: m[1], severity, where: m[2], sha: m[3], title: m[4] });
  }
  return out;
}

// A single review's Critical and Important bullets, numbered F1, F2, ... in the order they appear.
function singleFindings(body: string): Raw[] {
  const out: Raw[] = [];
  for (const line of body.split("\n")) {
    const m = /^- (Critical|Important) · (?:\[[^\]]*\] · )?(.*)$/.exec(line);
    if (!m) continue;
    const at = /^(\S+?:\d+(?:-\d+)?)\S*(?: · |\s)?(.*)$/.exec(m[2]);
    out.push({
      id: `F${out.length + 1}`,
      severity: m[1] as Raw["severity"],
      where: at?.[1] ?? "",
      title: at?.[2] ?? m[2],
    });
  }
  return out;
}

// The first line of a later record that names the id as a whole word with ADDRESSED or NOT ADDRESSED.
function statusLine(id: string, later: string[]): { addressed: boolean; line: string } | undefined {
  const named = new RegExp(`(?<![\\w-])${id}(?!\\w)`);
  for (const line of later.flatMap((b) => b.split("\n")))
    if (named.test(line) && /\bADDRESSED\b/.test(line)) return { addressed: !/\bNOT ADDRESSED\b/.test(line), line };
  return undefined;
}

// Issues, not pull requests, created after the merge that cross-reference the pull request.
function laterIssues(gh: Gh, pr: number, mergedAt: string): number[] {
  const events = paged(gh, `${API}/issues/${pr}/timeline`);
  return events
    .filter((e) => e.event === "cross-referenced" && e.source?.type === "issue")
    .map((e) => e.source.issue)
    .filter((i) => !i.pull_request && Date.parse(i.created_at) > Date.parse(mergedAt))
    .map((i) => i.number);
}

function buildCase(pr: number, gh: Gh): Case {
  const comments: Entry[] = paged(gh, `${API}/issues/${pr}/comments`).map((c) => ({ at: c.created_at, body: c.body }));
  const reviews = paged(gh, `${API}/pulls/${pr}/reviews`)
    .map((r) => ({ at: r.submitted_at, body: r.body ?? "", commit: r.commit_id as string }))
    .sort(byTime);
  // A panel's first round may be a pull request review, so comments and reviews are searched together.
  const panel = [...comments, ...reviews].sort(byTime).find((c) => /^## Verdict:/.test(c.body) || c.body.includes("<!-- review-panel -->"));
  const single = comments.some((c) => c.body.includes("<!-- spp-verdict -->"))
    ? reviews.find((r) => /^## Spec:/m.test(r.body))
    : undefined;
  if (!panel && !single) throw new Error(`#${pr}: no review record`);

  const info = JSON.parse(gh(["pr", "view", String(pr), "--repo", REPO, "--json", "baseRefName,baseRefOid,mergedAt"]));
  const rest = panel
    ? panel.body.split(/^#{1,6} .*Scoped re-review.*$/m).slice(1).join("\n")
    : "";
  const first = panel ? panel.at : single!.at;
  const later = [...comments, ...reviews]
    .filter((e) => Date.parse(e.at) > Date.parse(first))
    .sort(byTime)
    .map((e) => e.body);
  const raws = panel ? panelFindings(panel.body) : singleFindings(single!.body);

  let head: string;
  if (panel) {
    if (!raws[0]) throw new Error(`#${pr}: the first round has no finding to pin a head from`);
    head = gh(["api", `${API}/commits/${raws[0].sha}`, "--jq", ".sha"]).trim();
  } else head = single!.commit;
  const base = gh(["api", `${API}/compare/${info.baseRefOid}...${head}`, "--jq", ".merge_base_commit.sha"]).trim();

  let issues: number[] | undefined;
  const findings: Finding[] = raws.map(({ id, severity, where, title }) => {
    const status = statusLine(id, [rest, ...later]);
    let label: Label;
    let evidence: string;
    if (status?.addressed) {
      label = "real defect";
      evidence = JSON.stringify(status.line.trim().slice(0, 100));
    } else {
      issues ??= laterIssues(gh, pr, info.mergedAt);
      if (issues.length) {
        label = "unsettled";
        evidence = `${issues.map((n) => `#${n}`).join(", ")} cite the pull request after it merged`;
      } else {
        label = "false alarm";
        evidence = "no later round marked it addressed and no later issue cites the pull request";
      }
      if (status) evidence = `marked NOT ADDRESSED; ${evidence}`;
    }
    return { id, severity, where, title, label, evidence, confirmed: false };
  });
  return { pr, into: info.baseRefName, review: panel ? "panel" : "single", base, head, findings };
}

export function goldSet(prs: number[], gh: Gh = defaultGh): { gold: GoldSet; lines: string[] } {
  const cases = prs.map((pr) => buildCase(pr, gh));
  const lines = cases.flatMap((c) =>
    c.findings.length ? c.findings.map((f) => `${c.pr} ${f.id} ${f.label}: ${f.evidence}`) : [`${c.pr} clean`],
  );
  return { gold: { repo: REPO, cases }, lines };
}

if (import.meta.main) {
  try {
    const prs = process.argv.slice(2).map(Number);
    if (!prs.length || prs.some((n) => !Number.isInteger(n))) throw new Error("usage: gold-set.ts <pr>...");
    const { gold, lines } = goldSet(prs);
    process.stdout.write(`${JSON.stringify(gold, null, 2)}\n`);
    process.stderr.write(`${lines.join("\n")}\n`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
