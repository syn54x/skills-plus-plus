#!/usr/bin/env node
// Scores one review design on the Gold set and writes its section of the Gold set report.
// Usage: node scripts/gold-set-score.ts --arm panel|single|single-tier [--tier <model>] [--model <model>] --ferro <path>
//        [--cases scripts/gold-set.json] [--report scripts/gold-set-report.md]
// The arms: panel (the panel with its Verify pass), single (one reviewer plus the Verify pass) and
// single-tier (single with the verifier on another Claude tier, named by --tier). --ferro is a local
// clone of syn54x/ferro-orm. Each scored case is replayed as a pull request in syn54x/spp-ferro-orm,
// reviewed once by the arm from a worktree of the clone at the case's pinned head, and scored. Nothing
// writes to syn54x/ferro-orm. The person commits the report once the arms have run. --model pins the
// reviewer's model for every arm (default sonnet), so arms compare on one model and the run stays cheap.
//
// One-time setup, by the person, before the first run (the harness never creates any of it):
//   1. Create the private repository syn54x/spp-ferro-orm (empty: no commits, no default branch).
//   2. Open issue #1 there, titled "Gold set replays", its body saying it stands in for each case's
//      own issue (every replay closes it).
//   3. Open issue #2 there and add it as a Sub-issue of #1, leaving #2 open. `spp kind` reads an
//      issue as an epic exactly when it has a Sub-issue, and an open Sub-issue leaves Epic mode no
//      closed Sub-issue whose Verify block it would run.
// Before any case runs, the harness checks that the repo exists and that #1 has a Sub-issue.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Case, GoldSet } from "./gold-set.ts";

export type Arm = "panel" | "single" | "single-tier";
export type Gh = (args: string[]) => string;
export type Git = (args: string[]) => string;
export type RunResult = { reply: string; tokens: number; minutes: number; model: string };
export type RunInput = {
  arm: Arm;
  prompt: string;
  url: string;
  env: Record<string, string>;
  ferro: string;
  head: string;
  model: string;
};
// Runs the arm once on a replay pull request; throws when the run fails.
export type Runner = (input: RunInput) => RunResult;
export type Deps = {
  gh: Gh;
  git: Git;
  runner: Runner;
  now: () => Date;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
};
type Row = { pr: number; found: number; real: number; falseAlarms: number; refuted: number; tokens: number; minutes: number };

const BENCH = "syn54x/spp-ferro-orm";
const BENCH_URL = `https://github.com/${BENCH}.git`;
const ARMS: Arm[] = ["panel", "single", "single-tier"];
const WINDOW = 5;
const USAGE =
  "usage: node scripts/gold-set-score.ts --arm panel|single|single-tier [--tier <model>] [--model <model>] --ferro <path> [--cases <file>] [--report <file>]";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Where a standing finding's location meets a Gold set `where`: the line distance, or null when they do not match.
// `line` is one line or an inclusive `[a, b]` range; the distance is the gap between the two intervals.
export function matchDistance(where: string, path: string, line: number | [number, number]): number | null {
  const m = /^(.*?)(?::(\d+)(?:-(\d+))?)?$/.exec(where)!;
  if (m[1].replace(/^\.\//, "") !== path.replace(/^\.\//, "")) return null;
  if (m[2] === undefined) return 0;
  const a = Number(m[2]);
  const b = Number(m[3] ?? m[2]);
  const [lo, hi] = typeof line === "number" ? [line, line] : line;
  const d = Math.max(a - hi, lo - b, 0);
  return d <= WINDOW ? d : null;
}

const idNumber = (id: string) => Number(/\d+/.exec(id)?.[0] ?? 0);

// Standing findings take, in reply order, the unmatched Gold finding nearest in lines (ties to the lower id).
export function scoreCase(c: Case, standing: string[]): { found: number; real: number; falseAlarms: number } {
  const free = [...c.findings].sort((x, y) => idNumber(x.id) - idNumber(y.id));
  let found = 0;
  let falseAlarms = 0;
  for (const loc of standing) {
    const at = /^(.*?)(?::(\d+)(?:-(\d+))?)?$/.exec(loc)!;
    const path = at[1];
    const range: [number, number] = at[2] === undefined ? [0, 0] : [Number(at[2]), Number(at[3] ?? at[2])];
    let best = -1;
    let bestD = Infinity;
    free.forEach((g, k) => {
      const d = matchDistance(g.where, path, range);
      if (d !== null && d < bestD) [best, bestD] = [k, d];
    });
    const [hit] = best < 0 ? [] : free.splice(best, 1);
    if (hit?.label === "real defect") found++;
    else falseAlarms++;
  }
  return { found, real: c.findings.filter((f) => f.label === "real defect").length, falseAlarms };
}

// The scored lines of a reply: standing Critical and Important locations in reply order, and the refuted count.
export function parseReply(arm: Arm, reply: string): { standing: string[]; refuted: number } {
  const standing: string[] = [];
  let refuted = 0;
  if (arm === "panel") {
    const start = reply.indexOf("## Findings");
    const lines = (start < 0 ? "" : reply.slice(start + "## Findings".length)).split(/^## /m)[0].split("\n");
    let severity = "";
    for (let i = 0; i < lines.length; i++) {
      severity = /^### (\w+)/.exec(lines[i])?.[1] ?? severity;
      if (!/^- F\d+/.test(lines[i]) || (severity !== "Critical" && severity !== "Important")) continue;
      let end = i + 1;
      while (end < lines.length && !/^(- |#)/.test(lines[end])) end++;
      if (lines.slice(i + 1, end).some((l) => /^\s*Verify: REFUTED\b/.test(l))) refuted++;
      else {
        const at = /`([^`\s]+:\d+(?:-\d+)?)`/.exec(lines[i]);
        if (at) standing.push(at[1]);
      }
    }
    return { standing, refuted };
  }
  const start = reply.search(/^## Quality:/m);
  const section = start < 0 ? "" : reply.slice(start + 1).split(/^## /m)[0];
  for (const line of section.split("\n")) {
    if (/^- REFUTED F\d+ /.test(line)) refuted++;
    else if (/^- (Critical|Important) · /.test(line)) standing.push((line.split(" · ")[2] ?? "").replace(/`/g, "").trim());
  }
  return { standing, refuted };
}

const MARKER: Record<Arm, string> = { panel: "## Findings", single: "## Spec:", "single-tier": "## Spec:" };
const promptFor = (arm: Arm, url: string) =>
  arm === "panel" ? `/spp:review-panel ${url}` : `Return, do not post. Review pull request ${url}.`;

function replay(c: Case, ferro: string, deps: Deps): string {
  const { git, gh } = deps;
  for (const sha of [c.base, c.head]) {
    try {
      git(["-C", ferro, "cat-file", "-e", `${sha}^{commit}`]);
    } catch {
      git(["-C", ferro, "fetch", "origin", sha]);
    }
  }
  git(["-C", ferro, "push", "--force", BENCH_URL, `${c.base}:refs/heads/gold/${c.pr}/base`, `${c.head}:refs/heads/gold/${c.pr}/head`]);
  gh(["repo", "edit", BENCH, "--default-branch", `gold/${c.pr}/base`]);
  const open = JSON.parse(gh(["pr", "list", "-R", BENCH, "--head", `gold/${c.pr}/head`, "--state", "open", "--json", "url"]));
  if (open[0]?.url) return open[0].url;
  return gh([
    "pr", "create", "-R", BENCH, "--base", `gold/${c.pr}/base`, "--head", `gold/${c.pr}/head`,
    "--title", `Gold set case ${c.pr}`, "--body", "Closes #1",
  ]).trim();
}

const fmt = (n: number) => n.toFixed(1);

function section(arm: Arm, tier: string | undefined, rows: Row[], skipped: string[], model: string, deps: Deps): string {
  const sum = (k: "found" | "real" | "falseAlarms" | "refuted" | "tokens" | "minutes") => rows.reduce((a, r) => a + r[k], 0);
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  return [
    `## Arm: ${arm}`,
    `Run on ${deps.now().toISOString().slice(0, 10)} at spp ${version} with ${model}. Verifier: ${tier ?? "same model"}.`,
    "| Case | Real defects found | False alarms | Refuted | Tokens | Minutes |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => `| ${r.pr} | ${r.found} of ${r.real} | ${r.falseAlarms} | ${r.refuted} | ${r.tokens} | ${fmt(r.minutes)} |`),
    `| Total | ${sum("found")} of ${sum("real")} | ${sum("falseAlarms")} | ${sum("refuted")} | ${sum("tokens")} | ${fmt(sum("minutes"))} |`,
    `Scored: ${rows.map((r) => r.pr).join(", ")}`,
    `Skipped: ${skipped.join(", ") || "none"}`,
  ].join("\n");
}

function totals(text: string) {
  const cells = /^\| Total \| (\d+) of \d+ \| (\d+) \| \d+ \| (\d+) \| ([\d.]+) \|$/m.exec(text)!;
  return { found: +cells[1], falseAlarms: +cells[2], tokens: +cells[3], minutes: +cells[4], scored: /^Scored: (.*)$/m.exec(text)![1] };
}

// The body of the report's `## Pass bar`, from the arm sections present.
export function passBar(sections: string[]): string {
  const by = (arm: string) => sections.find((s) => s.startsWith(`## Arm: ${arm}\n`));
  const panelText = by("panel");
  if (!panelText) return "Pass bar: needs the panel arm.";
  const p = totals(panelText);
  const rows = ["| Arm | Real defects found | False alarms | Tokens | Minutes | Result |", "| --- | --- | --- | --- | --- | --- |"];
  for (const arm of ["single", "single-tier"]) {
    const text = by(arm);
    if (!text) continue;
    const t = totals(text);
    const ok = [t.found >= p.found - 1, t.falseAlarms < p.falseAlarms, t.tokens < p.tokens, t.minutes < p.minutes];
    const yn = (b: boolean) => (b ? "yes" : "no");
    const result = t.scored !== p.scored ? "not comparable: different cases" : ok.every(Boolean) ? "PASS" : "FAIL";
    rows.push(
      `| ${arm} | ${t.found} vs ${p.found}: ${yn(ok[0])} | ${t.falseAlarms} vs ${p.falseAlarms}: ${yn(ok[1])} | ${t.tokens} vs ${p.tokens}: ${yn(ok[2])} | ${fmt(t.minutes)} vs ${fmt(p.minutes)}: ${yn(ok[3])} | ${result} |`,
    );
  }
  return rows.join("\n");
}

// The report with `arm`'s section replaced, the other arms kept as they were, and the pass bar rewritten last.
function writeReport(path: string, arm: Arm, next: string): void {
  const old = existsSync(path) ? readFileSync(path, "utf8") : "";
  const kept = old.split(/^(?=## )/m).filter((s) => s.startsWith("## Arm: ")).map((s) => s.trim());
  const sections = ARMS.map((a) => (a === arm ? next : kept.find((s) => s.startsWith(`## Arm: ${a}\n`)))).filter((s): s is string => !!s);
  writeFileSync(path, `# Gold set report\n\n${sections.join("\n\n")}\n\n## Pass bar\n${passBar(sections)}\n`);
}

export function main(argv: string[], deps: Deps): number {
  const arg = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const arm = arg("--arm") as Arm;
  const tier = arg("--tier");
  const ferro = arg("--ferro");
  const reviewer = arg("--model") ?? "sonnet";
  if (!ARMS.includes(arm) || !ferro || (arm === "single-tier" && !tier)) {
    deps.stderr(`${USAGE}\n`);
    return 2;
  }
  try {
    deps.gh(["repo", "view", BENCH]);
  } catch {
    deps.stderr(`replay repo ${BENCH} not found: create it (private) with its stub Epic #1 first, as the header of scripts/gold-set-score.ts says\n`);
    return 1;
  }
  let subs = 0;
  try {
    subs = JSON.parse(deps.gh(["issue", "view", "1", "-R", BENCH, "--json", "subIssuesSummary"])).subIssuesSummary.total;
  } catch {}
  if (!subs) {
    deps.stderr(`${BENCH}#1 is not an Epic: add an open Sub-issue to it, as the header of scripts/gold-set-score.ts says\n`);
    return 1;
  }

  const gold: GoldSet = JSON.parse(readFileSync(arg("--cases") ?? join(root, "scripts", "gold-set.json"), "utf8"));
  const env: Record<string, string> = { GH_REPO: BENCH };
  if (arm === "single-tier") Object.assign(env, { CLAUDE_CODE_SUBAGENT_MODEL: tier!, CLAUDE_CODE_SUBAGENT_MODEL_FORCE: "1" });
  const rows: Row[] = [];
  const skipped: string[] = [];
  let model = "unknown";
  for (const c of gold.cases) {
    if (c.findings.some((f) => f.label === "unsettled")) skipped.push(`${c.pr} (unsettled)`);
    else if (c.findings.some((f) => f.confirmed !== true)) skipped.push(`${c.pr} (unconfirmed)`);
    else
      try {
        const url = replay(c, ferro, deps);
        const run = deps.runner({ arm, prompt: promptFor(arm, url), url, env, ferro, head: c.head, model: reviewer });
        if (!run.reply.includes(MARKER[arm])) throw new Error("the reply has no review in it");
        const { standing, refuted } = parseReply(arm, run.reply);
        if (model === "unknown") model = run.model;
        rows.push({ pr: c.pr, ...scoreCase(c, standing), refuted, tokens: run.tokens, minutes: run.minutes });
      } catch (error) {
        deps.stderr(`case ${c.pr} failed: ${error instanceof Error ? error.message : error}\n`);
        skipped.push(`${c.pr} (failed)`);
      }
  }
  writeReport(arg("--report") ?? join(root, "scripts", "gold-set-report.md"), arm, section(arm, tier, rows, skipped, model, deps));
  return 0;
}

// A headless run answers no permission prompt, so the commands a review runs are allowed up front,
// and the plugin folder is added so the skill can read its own reference files.
const ALLOWED = ["gh", "git", "spp", "uv", "node", "npm", "npx"].map((c) => `Bash(${c} *)`);

// The arguments of one `claude -p` review run.
export function claudeArgs(prompt: string, model: string, pluginRoot: string): string[] {
  return [
    "-p", prompt, "--model", model, "--output-format", "stream-json", "--verbose", "--permission-prompts", "none",
    "--plugin-dir", pluginRoot, "--add-dir", pluginRoot, "--allowedTools", ...ALLOWED,
  ];
}

// The real runner: a throwaway worktree of the clone at the case's head, one `claude -p` run in it.
const defaultRunner: Runner = ({ prompt, env, ferro, head, model: reviewer }) => {
  const dir = mkdtempSync(join(tmpdir(), "gold-"));
  const tree = join(dir, "case");
  execFileSync("git", ["-C", ferro, "worktree", "add", "--detach", tree, head], { stdio: "ignore" });
  try {
    const r = spawnSync(
      "claude",
      claudeArgs(prompt, reviewer, root),
      { cwd: tree, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 },
    );
    if (r.status !== 0) throw new Error(`claude exited ${r.status}`);
    let model = "unknown";
    let reply = "";
    let result: { duration_ms: number; modelUsage: Record<string, Record<string, number>> } | undefined;
    for (const line of r.stdout.split("\n").filter(Boolean)) {
      const m = JSON.parse(line);
      if (m.type === "system" && m.subtype === "init") model = m.model;
      if (m.type === "result") result = m;
      if (m.type === "assistant" && m.parent_tool_use_id == null) {
        const text = (m.message.content as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text).join("\n");
        if (/^## (Findings|Spec:)/m.test(text)) reply = text;
      }
    }
    if (!result) throw new Error("the stream has no result message");
    const tokens = Object.values(result.modelUsage).reduce(
      (a, u) => a + u.inputTokens + u.outputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens,
      0,
    );
    return { reply, tokens, minutes: result.duration_ms / 60000, model };
  } finally {
    execFileSync("git", ["-C", ferro, "worktree", "remove", "--force", tree], { stdio: "ignore" });
    rmSync(dir, { recursive: true, force: true });
  }
};

if (import.meta.main) {
  const run = (cmd: string): Gh => (args) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  process.exitCode = main(process.argv.slice(2), {
    gh: run("gh"),
    git: run("git"),
    runner: defaultRunner,
    now: () => new Date(),
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
  });
}
