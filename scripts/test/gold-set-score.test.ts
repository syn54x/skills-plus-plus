import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Case, Finding } from "../gold-set.ts";
import {
  claudeArgs,
  main,
  matchDistance,
  parseReply,
  passBar,
  scoreCase,
  type Deps,
  type Runner,
  type RunResult,
} from "../gold-set-score.ts";

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, "..", "gold-set-score.ts");
const BENCH = "syn54x/spp-ferro-orm";

const finding = (id: string, label: Finding["label"], where: string, confirmed = true): Finding => ({
  id,
  severity: "Important",
  where,
  title: "t",
  label,
  evidence: "e",
  confirmed,
});
const kase = (pr: number, findings: Finding[], over: Partial<Case> = {}): Case => ({
  pr,
  into: "main",
  review: "panel",
  base: `b${pr}`.padEnd(40, "0"),
  head: `h${pr}`.padEnd(40, "0"),
  findings,
  ...over,
});

const single = (spec: string, coherence: string, quality: string) =>
  `## Spec: FAIL\n${spec}\n\n## Coherence: FAIL\n${coherence}\n\n## Quality: FAIL\n${quality}\n\nVerify pass: confirmed 1, refuted 1\n`;

test("matchDistance follows the five-line window", () => {
  assert.equal(matchDistance("src/a.py:40", "src/a.py", 45), 5);
  assert.equal(matchDistance("src/a.py:40", "src/a.py", 46), null);
  assert.equal(matchDistance("src/a.py:40", "src/a.py", 35), 5);
  assert.equal(matchDistance("src/a.py:40", "src/a.py", 34), null);
  assert.equal(matchDistance("src/a.py:40-42", "src/a.py", 47), 5);
  assert.equal(matchDistance("src/a.py:40-42", "src/a.py", 48), null);
  assert.equal(matchDistance("src/b.py:40", "src/a.py", 40), null);
  assert.equal(matchDistance("src/a.py", "src/a.py", 900), 0);
  assert.equal(matchDistance("./src/a.py:40", "src/a.py", 40), 0);
});

test("a standing range location matches a Gold range or line by interval distance", () => {
  const c = kase(1, [finding("F1", "real defect", "src/a.py:40-42")]);
  assert.deepEqual(scoreCase(c, ["src/a.py:40-42"]), { found: 1, real: 1, falseAlarms: 0 });
  assert.deepEqual(scoreCase(c, ["src/a.py:47-60"]), { found: 1, real: 1, falseAlarms: 0 });
  assert.deepEqual(scoreCase(c, ["src/a.py:48-60"]), { found: 0, real: 1, falseAlarms: 1 });
  assert.deepEqual(scoreCase(c, ["src/a.py:1-35"]), { found: 1, real: 1, falseAlarms: 0 });
  assert.equal(matchDistance("src/a.py:40", "src/a.py", [30, 35]), 5);
});

test("a single reply scores found, false alarms and refuted", () => {
  const reply = single(
    "- Critical · [review#9] · src/q.py:1 · x · R1 F9",
    "",
    [
      "- Important · [review#1] · src/a.py:44 · x · y · R1 F1",
      "- Critical · [review#2] · src/b.py:17 · x · y · R1 F2",
      "- Important · [review#3] · src/c.py:1 · x · y · R1 F3",
      "- REFUTED F4 · src/a.py:41 · t · e",
    ].join("\n"),
  );
  const parsed = parseReply("single", reply);
  const c = kase(1, [finding("F1", "real defect", "src/a.py:40"), finding("F2", "false alarm", "src/b.py:10-12")]);
  assert.deepEqual(scoreCase(c, parsed.standing), { found: 1, real: 1, falseAlarms: 2 });
  assert.equal(parsed.refuted, 1);
});

test("spec and coherence lines are never scored, on a clean case", () => {
  const reply = single(
    "- Critical · [review#1] · src/z.py:3 · x · R1 F1",
    "- Important · [review#2] · src/z.py:9 · x · R1 F2\n- REFUTED F3 · src/z.py:12 · t · e",
    "",
  );
  const parsed = parseReply("single", reply);
  assert.deepEqual(parsed.standing, []);
  assert.equal(parsed.refuted, 0);
  assert.deepEqual(scoreCase(kase(1, []), parsed.standing), { found: 0, real: 0, falseAlarms: 0 });
  const panel = "## Verdict: FIX FIRST\nx\n\n## Spec: FAIL\n- Critical · src/z.py:3 · x\n\n## Findings\n### Critical\n### Important\n### Minor\n";
  assert.deepEqual(parseReply("panel", panel), { standing: [], refuted: 0 });
});

test("a clean case counts every quality line as a false alarm", () => {
  const parsed = parseReply("single", single("", "", "- Important · [review#1] · src/a.py:7 · x · R1 F1"));
  assert.deepEqual(scoreCase(kase(1, []), parsed.standing), { found: 0, real: 0, falseAlarms: 1 });
});

test("locations come from the third field, backticks stripped, never from the ending", () => {
  const parsed = parseReply(
    "single",
    single("", "", "- Important · [review#1] · `src/a.py:40` · x · R1 F1\n- Critical · [review#2] · src/d.py:3 · x · R1 F12"),
  );
  assert.deepEqual(parsed.standing, ["src/a.py:40", "src/d.py:3"]);
});

test("the first standing finding in reply order takes the match", () => {
  const c = kase(1, [finding("F1", "real defect", "src/a.py:40")]);
  assert.deepEqual(scoreCase(c, ["src/a.py:41", "src/a.py:39"]), { found: 1, real: 1, falseAlarms: 1 });
});

test("the nearest Gold finding wins, ties to the lower id", () => {
  const c = kase(1, [finding("F2", "real defect", "src/a.py:44"), finding("F1", "false alarm", "src/a.py:36")]);
  // 40 is 4 from F2 and 4 from F1: the tie goes to F1, a false alarm.
  assert.deepEqual(scoreCase(c, ["src/a.py:40"]), { found: 0, real: 1, falseAlarms: 1 });
});

test("a panel report scores only Critical and Important bullets that Verify did not refute", () => {
  const report = [
    "## Findings",
    "### Critical",
    "- F1 `correctness` · `src/a.py:88` @ `abc1234` · t",
    "  body",
    "  Verify: CONFIRMED yes",
    "### Important",
    "- F2 `correctness` · `src/b.py:5` @ `abc1234` · t",
    "  body",
    "  Verify: REFUTED src/b.py:5 is guarded",
    "### Minor",
    "- F3 `correctness` · `src/c.py:9` @ `abc1234` · t",
    "",
    "## Residual risk",
    "- F4 `x` · `src/d.py:1` @ `abc1234` · t",
  ].join("\n");
  assert.deepEqual(parseReply("panel", report), { standing: ["src/a.py:88"], refuted: 1 });
});

test("the pass bar needs every margin", () => {
  const section = (arm: string, found: number, fa: number, tokens: number, minutes: string, scored = "1") =>
    `## Arm: ${arm}\nRun on d at spp 1 with m. Verifier: same model.\n| Case | Real defects found | False alarms | Refuted | Tokens | Minutes |\n| --- | --- | --- | --- | --- | --- |\n| Total | ${found} of 41 | ${fa} | 0 | ${tokens} | ${minutes} |\nScored: ${scored}\nSkipped: none\n`;
  const panel = section("panel", 31, 9, 20345678, "655.0");
  const result = (s: string) => passBar([panel, s]).split("\n").at(-1)!;
  assert.match(result(section("single", 30, 5, 9123456, "310.2")), /\| PASS \|$/);
  assert.match(result(section("single", 29, 5, 9123456, "310.2")), /\| FAIL \|$/);
  assert.match(result(section("single", 31, 9, 9123456, "310.2")), /\| FAIL \|$/);
  assert.match(result(section("single", 31, 5, 20345678, "310.2")), /\| FAIL \|$/);
  assert.match(result(section("single", 31, 5, 9123456, "655.0")), /\| FAIL \|$/);
  assert.match(result(section("single", 30, 5, 9123456, "310.2", "1, 2")), /not comparable: different cases \|$/);
  assert.match(result(section("single", 30, 5, 9123456, "310.2")), /30 vs 31: yes \| 5 vs 9: yes \| 9123456 vs 20345678: yes \| 310\.2 vs 655\.0: yes \| PASS/);
  assert.equal(passBar([section("single", 1, 1, 1, "1.0")]), "Pass bar: needs the panel arm.");
});

// A bench whose gh, git and runner calls are recorded and which answers like a healthy replay repo.
function bench(opts: {
  cases: Case[];
  missingSha?: string[];
  failFetch?: string[];
  failPushFor?: string[];
  openPr?: string;
  repoMissing?: boolean;
  subIssues?: number;
  run?: (pr: string, c: number) => RunResult;
}) {
  const dir = mkdtempSync(join(tmpdir(), "gs-"));
  const cases = join(dir, "gold-set.json");
  const report = join(dir, "report.md");
  writeFileSync(cases, JSON.stringify({ repo: "syn54x/ferro-orm", cases: opts.cases }));
  const calls: string[] = [];
  const runs: { url: string; env: Record<string, string>; prompt: string; model: string }[] = [];
  const out: string[] = [];
  const err: string[] = [];
  let created = 0;
  const deps: Deps = {
    gh: (args) => {
      const line = `gh ${args.join(" ")}`;
      calls.push(line);
      if (line.startsWith(`gh repo view ${BENCH}`) && opts.repoMissing) throw new Error("not found");
      if (line.startsWith(`gh issue view 1 -R ${BENCH}`))
        return JSON.stringify({ subIssuesSummary: { total: opts.subIssues ?? 1 } });
      if (line.startsWith("gh pr list")) return JSON.stringify(opts.openPr ? [{ url: opts.openPr }] : []);
      if (line.startsWith("gh pr create")) return `https://github.com/${BENCH}/pull/${++created + 2}\n`;
      return "";
    },
    git: (args) => {
      const line = `git ${args.join(" ")}`;
      calls.push(line);
      const sha = args.at(-1)!;
      if (args[2] === "cat-file" && opts.missingSha?.some((s) => sha.startsWith(s))) throw new Error("missing");
      if (args[2] === "fetch" && opts.failFetch?.some((s) => sha.startsWith(s))) throw new Error("fetch failed");
      if (args[2] === "push" && opts.failPushFor?.some((s) => line.includes(`${s}:refs`))) throw new Error("push failed");
      return "";
    },
    runner: ((input) => {
      runs.push({ url: input.url, env: input.env, prompt: input.prompt, model: input.model });
      return (opts.run ?? (() => ({ reply: single("", "", ""), tokens: 100, minutes: 1.25, model: "m-1" })))(input.url, runs.length);
    }) as Runner,
    now: () => new Date("2026-12-20T00:00:00Z"),
    stdout: (s) => out.push(s),
    stderr: (s) => err.push(s),
  };
  const argv = (arm: string, extra: string[] = []) => ["--arm", arm, "--ferro", "/ferro", "--cases", cases, "--report", report, ...extra];
  return { deps, calls, runs, out, err, argv, report, cases };
}

test("an arm run replays each case, runs once, and writes its section", () => {
  const b = bench({
    cases: [
      kase(577, [finding("F1", "real defect", "src/a.py:40")]),
      kase(1118, [], { review: "single", into: "integration/x" }),
    ],
    run: (url, n) => ({
      reply: single("", "", n === 1 ? "- Important · [review#1] · src/a.py:44 · x · R1 F1" : ""),
      tokens: 1000 * n,
      minutes: 1.25,
      model: "claude-x",
    }),
  });
  assert.equal(main(b.argv("single"), b.deps), 0);
  assert.equal(b.runs.length, 2);
  assert.ok(b.runs.every((r) => r.env.GH_REPO === BENCH));
  assert.equal(b.runs[0].url, `https://github.com/${BENCH}/pull/3`);
  assert.equal(b.runs[0].prompt, `Return, do not post. Review pull request ${b.runs[0].url}.`);
  for (const pr of [577, 1118]) {
    const c = pr === 577 ? "b577" : "b1118";
    const push = b.calls.find((l) => l.startsWith("git -C /ferro push") && l.includes(`:refs/heads/gold/${pr}/base`))!;
    assert.ok(push.includes(`--force https://github.com/${BENCH}.git ${c.padEnd(40, "0")}:refs/heads/gold/${pr}/base`), push);
    assert.ok(push.includes(`:refs/heads/gold/${pr}/head`));
    const edit = b.calls.indexOf(`gh repo edit ${BENCH} --default-branch gold/${pr}/base`);
    assert.ok(edit > b.calls.indexOf(push));
    assert.ok(b.calls.some((l) => l.startsWith(`gh pr create -R ${BENCH} --base gold/${pr}/base --head gold/${pr}/head`) && l.endsWith('--body Closes #1')));
  }
  assert.ok(!b.calls.some((l) => /syn54x\/ferro-orm/.test(l)), "nothing names the real ferro-orm repo");
  assert.ok(b.calls.filter((l) => l.startsWith("gh pr ") || l.startsWith("gh repo edit")).every((l) => l.includes(BENCH)));
  const report = readFileSync(b.report, "utf8");
  assert.match(report, /^## Arm: single\nRun on 2026-12-20 at spp \S+ with claude-x\. Verifier: same model\.$/m);
  assert.match(report, /^\| 577 \| 1 of 1 \| 0 \| 0 \| 1000 \| 1\.3 \|$/m);
  assert.match(report, /^\| 1118 \| 0 of 0 \| 0 \| 0 \| 2000 \| 1\.3 \|$/m);
  assert.match(report, /^\| Total \| 1 of 1 \| 0 \| 0 \| 3000 \| 2\.5 \|$/m);
  assert.match(report, /^Scored: 577, 1118\nSkipped: none$/m);
  assert.match(report, /Pass bar: needs the panel arm\./);
});

test("single-tier moves only the verifier tier through the environment", () => {
  const b = bench({ cases: [kase(1, [])] });
  assert.equal(main(b.argv("single-tier", ["--tier", "haiku"]), b.deps), 0);
  assert.equal(b.runs[0].env.CLAUDE_CODE_SUBAGENT_MODEL, "haiku");
  assert.equal(b.runs[0].env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE, "1");
  assert.match(readFileSync(b.report, "utf8"), /Verifier: haiku\./);
  const p = bench({ cases: [kase(1, [])], run: () => ({ reply: "## Findings\n", tokens: 1, minutes: 1, model: "m" }) });
  main(p.argv("panel"), p.deps);
  assert.equal(p.runs[0].prompt, `/spp:review-panel ${p.runs[0].url}`);
  assert.equal(p.runs[0].env.CLAUDE_CODE_SUBAGENT_MODEL, undefined);
});

test("unconfirmed and unsettled cases are skipped without running", () => {
  const b = bench({
    cases: [
      kase(1, [finding("F1", "real defect", "src/a.py:1", false)]),
      kase(2, [finding("F1", "unsettled", "src/a.py:1")]),
      kase(3, []),
    ],
  });
  main(b.argv("single"), b.deps);
  assert.equal(b.runs.length, 1);
  const report = readFileSync(b.report, "utf8");
  assert.match(report, /^Scored: 3\nSkipped: 1 \(unconfirmed\), 2 \(unsettled\)$/m);
});

test("a failed run or a reply with no marker is failed and the next case is scored", () => {
  const b = bench({
    cases: [kase(1, []), kase(2, []), kase(3, [])],
    run: (_url, n) => {
      if (n === 1) throw new Error("exit 1");
      if (n === 2) return { reply: "no sections here", tokens: 1, minutes: 1, model: "m" };
      return { reply: single("", "", ""), tokens: 5, minutes: 1, model: "m" };
    },
  });
  main(b.argv("single"), b.deps);
  assert.match(readFileSync(b.report, "utf8"), /^Scored: 3\nSkipped: 1 \(failed\), 2 \(failed\)$/m);
});

test("a failed push skips repo edit and pr create, and the next case goes on", () => {
  const b = bench({ cases: [kase(1, []), kase(2, [])], failPushFor: [kase(1, []).base] });
  main(b.argv("single"), b.deps);
  assert.ok(!b.calls.some((l) => l.includes("gold/1/base") && (l.startsWith("gh repo edit") || l.startsWith("gh pr create"))));
  assert.ok(b.calls.some((l) => l.startsWith("gh repo edit") && l.endsWith("gold/2/base")));
  assert.equal(b.runs.length, 1);
  assert.match(readFileSync(b.report, "utf8"), /^Scored: 2\nSkipped: 1 \(failed\)$/m);
});

test("an open replay pull request is reused", () => {
  const url = `https://github.com/${BENCH}/pull/7`;
  const b = bench({ cases: [kase(1, [])], openPr: url });
  main(b.argv("single"), b.deps);
  assert.ok(!b.calls.some((l) => l.startsWith("gh pr create")));
  assert.equal(b.runs[0].url, url);
});

test("a missing commit is fetched before the push, and a failed fetch fails the case", () => {
  const c1 = kase(1, []);
  const c2 = kase(2, []);
  const b = bench({ cases: [c1, c2], missingSha: [c1.head], failFetch: [c2.head], });
  const c2b = bench({ cases: [c1, c2], missingSha: [c1.head, c2.head], failFetch: [c2.head] });
  main(b.argv("single"), b.deps);
  const fetch = b.calls.findIndex((l) => l === `git -C /ferro fetch origin ${c1.head}`);
  assert.ok(fetch >= 0 && fetch < b.calls.findIndex((l) => l.startsWith("git -C /ferro push")));
  main(c2b.argv("single"), c2b.deps);
  assert.match(readFileSync(c2b.report, "utf8"), /^Scored: 1\nSkipped: 2 \(failed\)$/m);
  assert.equal(c2b.runs.length, 1);
});

test("a missing replay repo or a stub Epic with no Sub-issue stops everything", () => {
  const a = bench({ cases: [kase(1, [])], repoMissing: true });
  assert.equal(main(a.argv("single"), a.deps), 1);
  assert.equal(
    a.err.join(""),
    "replay repo syn54x/spp-ferro-orm not found: create it (private) with its stub Epic #1 first, as the header of scripts/gold-set-score.ts says\n",
  );
  const b = bench({ cases: [kase(1, [])], subIssues: 0 });
  assert.equal(main(b.argv("single"), b.deps), 1);
  assert.equal(
    b.err.join(""),
    "syn54x/spp-ferro-orm#1 is not an Epic: add an open Sub-issue to it, as the header of scripts/gold-set-score.ts says\n",
  );
  for (const x of [a, b]) {
    assert.equal(x.runs.length, 0);
    assert.ok(!x.calls.some((l) => l.includes("push")));
  }
});

test("a second arm keeps the first arm's section and rewrites the pass bar", () => {
  const b = bench({ cases: [kase(1, [])], run: () => ({ reply: "## Findings\n", tokens: 100, minutes: 1.25, model: "m-1" }) });
  main(b.argv("panel"), b.deps);
  const first = readFileSync(b.report, "utf8");
  const panelSection = first.slice(first.indexOf("## Arm: panel"), first.indexOf("## Pass bar"));
  const c = bench({ cases: [kase(1, [])] });
  writeFileSync(c.report, first);
  main(c.argv("single"), c.deps);
  const second = readFileSync(c.report, "utf8");
  assert.ok(second.includes(panelSection));
  assert.match(second, /## Arm: single/);
  assert.match(second, /\| Arm \| Real defects found \| False alarms \| Tokens \| Minutes \| Result \|/);
  assert.match(second, /^\| single \| 0 vs 0: yes \| 0 vs 0: no \| 100 vs 100: no \| 1\.3 vs 1\.3: no \| FAIL \|$/m);
  assert.equal(second.match(/## Pass bar/g)?.length, 1);
});

test("usage errors exit 2 with the usage line", () => {
  const usage =
    "usage: node scripts/gold-set-score.ts --arm panel|single|single-tier [--tier <model>] [--model <model>] --ferro <path> [--cases <file>] [--report <file>]\n";
  for (const args of [[], ["--arm", "single-tier", "--ferro", "."], ["--arm", "nope", "--ferro", "."], ["--arm", "single"]]) {
    const r = spawnSync("node", [script, ...args], { encoding: "utf8" });
    assert.equal(r.status, 2, args.join(" "));
    assert.equal(r.stderr, usage);
  }
});

test("a review run pins its model and allows the commands a review needs", () => {
  const args = claudeArgs("Review pull request x.", "sonnet", "/plugin");
  assert.equal(args[args.indexOf("--model") + 1], "sonnet");
  assert.equal(args[args.indexOf("--add-dir") + 1], "/plugin");
  assert.equal(args[args.indexOf("--plugin-dir") + 1], "/plugin");
  const allowed = args.slice(args.indexOf("--allowedTools") + 1);
  for (const c of ["gh", "git", "spp", "uv"]) assert.ok(allowed.includes(`Bash(${c} *)`), c);
});

test("every arm runs on the pinned model, sonnet unless --model names another", () => {
  const plain = bench({ cases: [kase(1, [])] });
  main(plain.argv("single"), plain.deps);
  assert.equal(plain.runs[0].model, "sonnet");
  const named = bench({ cases: [kase(1, [])] });
  main(named.argv("panel", ["--model", "haiku"]), named.deps);
  assert.equal(named.runs[0].model, "haiku");
});
