import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { EpicState } from "../src/derive.ts";
import { issueRepo, ownMarkerBody, parseIssue, readMaker, readTrailer, writeOwnMarker } from "../src/markers.ts";
import { encodeTrailer } from "../src/snapshot.ts";
import { isListed, STEPS, stepsOf } from "../src/steps.ts";
import { assertCase, runCase } from "./harness.ts";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "fixtures", "markers");
const ported = join(fixtures, "ported");
const JQ = ".[] | [.id, .body, .user.login, .author_association] | @json";
const VIEWER = "api graphql -f query=Viewer --jq .data.viewer.login";

type Write = { cmd: string; argv: string[] };
// A comment and its author; the author defaults to the repository owner, whom spp trusts.
type Comment = { id: number; body: string; login?: string; association?: string };

const trailer = (data: unknown) => `<!-- sdd-data: ${Buffer.from(JSON.stringify(data)).toString("base64")} -->`;
const body = (w: Write) => w.argv.find((a) => a.startsWith("body="))!.slice(5);
const edits = (writes: unknown[]) => (writes as Write[]).filter((w) => w.argv[0] === "issue" && w.argv[1] === "edit");

// A case directory built at test time: `issue` in the current repo carries `comments`, and gh answers `extra` too.
function scratchCase(args: string[], comments: Comment[] = [], issue = "12", extra: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "spp-markers-"));
  writeFileSync(join(dir, "args"), args.join("\n") + "\n");
  const read = `api repos/{owner}/{repo}/issues/${issue}/comments --paginate --jq ${JQ}`;
  const stdout = comments.map((c) => JSON.stringify([c.id, c.body, c.login ?? "maint", c.association ?? "OWNER"]) + "\n").join("");
  const noFixes = { "api graphql -f query=PullRequests *": { stdout: { data: { viewer: { login: "maint" }, repository: { pullRequests: { nodes: [] } } } } } };
  writeFileSync(join(dir, "gh.json"), JSON.stringify({ [read]: { stdout }, ...noFixes, ...extra }));
  return dir;
}

const progress = (data: Record<string, unknown>, id = 900): Comment => ({ id, body: `<!-- sdd-progress -->\n(rendered)\n${trailer(data)}\n` });
const VERSION = (JSON.parse(readFileSync(join(here, "..", "..", "package.json"), "utf8")) as { version: string }).version;
// The maker every progress write records when no --by names another.
const BY = { by: { skill: "implement-issue", version: VERSION } };
const PROGRESS = { status: "in-progress", worker: "worker-12", branch: "sdd/12-x", pr: null, verify: { state: "not-run", sha: "" }, route: null, reason: "", notes: "" };

describe("ported sync-progress fixtures", () => {
  for (const name of readdirSync(ported).sort()) {
    const dir = join(ported, name);
    const { command, code, stderr } = JSON.parse(readFileSync(join(dir, "case.json"), "utf8"));
    test(`${name}: same comment body, trailer, labels and exit as v1`, async () => {
      const r = await assertCase(command, dir, code);
      assert.ok(r.stderr.includes(stderr), `stderr ${JSON.stringify(r.stderr)} lacks ${JSON.stringify(stderr)}`);
    });
  }
});

describe("happy path", () => {
  test("spp claim 12 adds the claimed label in one issue edit", async () => {
    const r = await runCase("claim", scratchCase(["12"]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(edits(r.writes).map((w) => w.argv), [["issue", "edit", "12", "--add-label", "claimed"]]);
  });

  test("spp progress on an issue with no progress comment creates one with the marker, lines and trailer", async () => {
    const r = await runCase("progress", scratchCase(["12", "--status", "in-progress", "--worker", "worker-12"]));
    assert.equal(r.code, 0, r.stderr);
    const writes = r.writes as Write[];
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].argv.slice(0, 4), ["api", "-X", "POST", "repos/{owner}/{repo}/issues/12/comments"]);
    const b = body(writes[0]);
    assert.ok(b.startsWith("<!-- sdd-progress -->\n**Status:** in-progress\n**Worker:** worker-12\n"), b);
    assert.deepEqual(readTrailer(b), { ...PROGRESS, branch: "", ...BY });
  });

  test("spp progress --pr 40 on an existing comment edits it and keeps status and worker", async () => {
    const r = await runCase("progress", scratchCase(["12", "--pr", "40"], [{ id: 1, body: "unrelated" }, progress(PROGRESS)]));
    assert.equal(r.code, 0, r.stderr);
    const writes = r.writes as Write[];
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].argv.slice(0, 4), ["api", "-X", "PATCH", "repos/{owner}/{repo}/issues/comments/900"]);
    assert.deepEqual(readTrailer(body(writes[0])), { ...PROGRESS, pr: 40, ...BY });
  });

  test("a second spp progress call edits the comment the first created and never posts another", async () => {
    const first = await runCase("progress", scratchCase(["12", "--worker", "worker-12"]));
    const created = body((first.writes as Write[])[0]);
    const second = await runCase("progress", scratchCase(["12", "--status", "pr-open"], [{ id: 77, body: created }]));
    assert.equal(second.code, 0, second.stderr);
    assert.deepEqual((second.writes as Write[]).map((w) => w.argv[2]), ["PATCH"]);
  });

  test("spp plan --narrowed a --narrowed b, then spp plan --goal g, keeps both narrowings", async () => {
    const first = await runCase("plan", scratchCase(["197", "--narrowed", "a", "--narrowed", "b"], [], "197"));
    assert.equal(first.code, 0, first.stderr);
    const plan = { id: 601, body: body((first.writes as Write[])[0]) };
    const second = await runCase("plan", scratchCase(["197", "--goal", "g"], [plan], "197"));
    assert.equal(second.code, 0, second.stderr);
    const b = body((second.writes as Write[])[0]);
    assert.deepEqual(readTrailer(b)?.narrowed, ["a", "b"]);
    assert.equal(readTrailer(b)?.goal, "g");
    assert.match(b, /\*\*Narrowed:\*\* a\n\*\*Narrowed:\*\* b\n/);
  });

  test("spp wave add, then spp wave pr --ticket 10 --pr 40, lists the PR under wave 1", async () => {
    const add = ["197", "add", "--n", "1", "--tickets", "10,11", "--workers", "w1,w2", "--started", "2026-11-02T00:00:00Z", "--edges", "none"];
    const first = await runCase("wave", scratchCase(add, [], "197"));
    assert.equal(first.code, 0, first.stderr);
    const wave = { id: 701, body: body((first.writes as Write[])[0]) };
    const second = await runCase("wave", scratchCase(["197", "pr", "--ticket", "10", "--pr", "40"], [wave], "197"));
    assert.equal(second.code, 0, second.stderr);
    const b = body((second.writes as Write[])[0]);
    assert.match(b, /^<!-- sdd-wave -->\nWave 1: #10, #11 \(w1, w2\), started 2026-11-02T00:00:00Z\nEdges added: none\nPRs: #10 → 40\n<!-- sdd-data: /);
  });

  test("spp hand-back blocked --blocked-by 11 adds blocked and the edge, keeps ready-for-agent, clears claimed", async () => {
    const r = await runCase("hand-back", scratchCase(["12", "blocked", "--reason", "needs API", "--blocked-by", "11"], [progress(PROGRESS)]));
    assert.equal(r.code, 0, r.stderr);
    const writes = r.writes as Write[];
    assert.deepEqual(readTrailer(body(writes[0])), { ...PROGRESS, status: "handed-back", route: "blocked", reason: "needs API", ...BY });
    assert.match(body(writes[0]), /\*\*Handed back:\*\* blocked: needs API\n/);
    assert.deepEqual(edits(writes).map((w) => w.argv.slice(3)), [["--add-label", "blocked", "--add-blocked-by", "11"], ["--remove-label", "claimed"]]);
  });

  test("spp hand-back needs-info removes ready-for-agent and adds needs-info", async () => {
    const r = await runCase("hand-back", scratchCase(["12", "needs-info", "--reason", "no data"], [progress(PROGRESS)]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(edits(r.writes).map((w) => w.argv.slice(3)), [["--add-label", "needs-info", "--remove-label", "ready-for-agent"], ["--remove-label", "claimed"]]);
  });

  test("spp upsert prints the comment URL gh returns", async () => {
    const dir = scratchCase(["12", "<!-- sdd-summary -->", "body.md"]);
    writeFileSync(join(dir, "body.md"), "<!-- sdd-summary -->\nhi\n");
    const post = ["api", "-X", "POST", "repos/{owner}/{repo}/issues/12/comments", "-f", "body=<!-- sdd-summary -->\nhi\n", "--jq", ".html_url"].join(" ");
    const gh = JSON.parse(readFileSync(join(dir, "gh.json"), "utf8"));
    writeFileSync(join(dir, "gh.json"), JSON.stringify({ ...gh, [post]: { stdout: "https://github.com/acme/app/issues/12#issuecomment-5\n" } }));
    const r = await runCase("upsert", dir);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, "https://github.com/acme/app/issues/12#issuecomment-5\n");
  });
});

describe("makers", () => {
  const written = (r: { writes: unknown[] }) => readTrailer(body((r.writes as Write[])[0]));
  const verdictCase = (args: string[]) => scratchCase(["40", ...args], [], "40", { "pr view 40 --json headRefOid --jq .headRefOid": { stdout: "abc1234\n" } });
  const VERDICT = ["--ticket", "12", "--head", "abc1234", "--spec", "pass", "--quality", "pass"];

  test("spp plan 12 --goal x with no plan comment records to-tickets and the package version, with no step", async () => {
    const r = await runCase("plan", scratchCase(["12", "--goal", "x"]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(written(r)?.by, { skill: "to-tickets", version: VERSION });
  });

  test("spp wave add, spp verdict and spp progress record building, review and implement-issue", async () => {
    const add = ["12", "add", "--n", "1", "--tickets", "10", "--workers", "w1", "--started", "2026-11-02T00:00:00Z", "--edges", "none"];
    const wave = await runCase("wave", scratchCase(add));
    const verdict = await runCase("verdict", verdictCase(VERDICT));
    const prog = await runCase("progress", scratchCase(["12", "--status", "pr-open"]));
    for (const r of [wave, verdict, prog]) assert.equal(r.code, 0, r.stderr);
    assert.deepEqual([wave, verdict, prog].map((r) => (written(r)?.by as { skill: string }).skill), ["building", "review", "implement-issue"]);
  });

  test("spp hand-back 12 needs-info --reason r --by \"building gate\" records building with step gate", async () => {
    const r = await runCase("hand-back", scratchCase(["12", "needs-info", "--reason", "r", "--by", "building gate"], [progress(PROGRESS)]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(written(r)?.by, { skill: "building", version: VERSION, step: "gate" });
  });

  test("--by on spp plan, spp wave pr, spp wave panel and spp verdict stores its skill and step", async () => {
    const wave = { id: 701, body: `<!-- sdd-wave -->\n${trailer({ waves: [{ n: 1, tickets: ["10"], workers: ["w"], started: "s", edges: [], prs: {} }], panel: [] })}` };
    const runs = [
      await runCase("plan", scratchCase(["12", "--goal", "x", "--by", "triaging re-pin"])),
      await runCase("wave", scratchCase(["12", "pr", "--ticket", "10", "--pr", "40", "--by", "triaging re-pin"], [wave])),
      await runCase("wave", scratchCase(["12", "panel", "--round", "1", "--verdict", "MERGE", "--by", "triaging re-pin"])),
      await runCase("verdict", verdictCase([...VERDICT, "--by", "triaging re-pin"])),
    ];
    for (const r of runs) {
      assert.equal(r.code, 0, r.stderr);
      assert.deepEqual(written(r)?.by, { skill: "triaging", version: VERSION, step: "re-pin" });
    }
  });

  test('spp wave 12 panel --by "building panel-fix" exits 2 with the usage and building\'s Steps, and writes nothing', async () => {
    const r = await runCase("wave", scratchCase(["12", "panel", "--round", "1", "--verdict", "MERGE", "--by", "building panel-fix"]));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /usage: spp wave/);
    assert.match(r.stderr, /building's Steps: gate, fix-round/);
    assert.deepEqual(r.writes, []);
  });

  test("STEPS holds the 37 skills in order and the eleven listed Steps; stepsOf and isListed read it", () => {
    const keys = Object.keys(STEPS);
    assert.equal(keys.length, 37);
    assert.deepEqual([keys[0], keys.at(-2), keys.at(-1)], ["ask-spp", "writing-for-humans", "spp"]);
    assert.deepEqual(Object.entries(STEPS).flatMap(([skill, steps]) => steps.map((s) => `${skill} ${s.name}: ${s.heading}`)), [
      "building gate: Gate",
      "building fix-round: Fix round",
      "building hand-back: Hand-back",
      "building merge: Merge",
      "building main-gate: Main gate",
      "building race: A raced gate",
      "building hand-over: Hand over",
      "implement-issue fix round: Fix round",
      "review-next verify-pass: The Verify pass",
      "to-tickets check-the-set: Check the set",
      "triaging re-pin: `ready-for-agent`",
    ]);
    assert.deepEqual([stepsOf("triaging"), stepsOf("harden"), stepsOf("bulding"), stepsOf("constructor")], [["re-pin"], [], null, null]);
    assert.deepEqual([isListed("spp", ""), isListed("implement-issue", "fix round"), isListed("harden", "3"), isListed("bulding", "")], [true, true, false, false]);
  });

  test("spp progress on a pinned comment records implement-issue and leaves verifyPinBy as the pin left it", async () => {
    const pinBy = { skill: "harden", version: "2.2.0" };
    const r = await runCase("progress", scratchCase(["12", "--status", "pr-open"], [progress({ ...PROGRESS, verifyPin: "abc", verifyPinBy: pinBy, by: pinBy })]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(written(r)?.by, { skill: "implement-issue", version: VERSION });
    assert.deepEqual(written(r)?.verifyPinBy, pinBy);
  });

  test("readMaker is null for a trailer with no by, and with verifyPin for one with no verifyPinBy", () => {
    assert.equal(readMaker({ goal: "g" }), null);
    assert.equal(readMaker({ by: { skill: "harden", version: "2.3.0" } }, "verifyPin"), null);
    assert.equal(readMaker(null), null);
    assert.equal(readMaker({ by: { skill: "review" } }), null);
  });

  test("readMaker returns the maker with a null step when by names none, and the pin's maker with verifyPin", () => {
    assert.deepEqual(readMaker({ by: { skill: "review", version: "2.3.0" } }), { skill: "review", step: null, version: "2.3.0" });
    assert.deepEqual(readMaker({ verifyPinBy: { skill: "triage", version: "2.3.0", step: "re-pin" } }, "verifyPin"), { skill: "triage", step: "re-pin", version: "2.3.0" });
  });

  test("spp progress 12 --by \"Not A Skill\" exits 2 with the usage and writes nothing", async () => {
    const r = await runCase("progress", scratchCase(["12", "--by", "Not A Skill"]));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /usage: spp progress/);
    assert.deepEqual(r.writes, []);
  });

  test("a malformed --by on each other writing command exits 2 with its usage and writes nothing", async () => {
    const cases: [string, string[], RegExp][] = [
      ["plan", ["12", "--goal", "x", "--by", ""], /usage: spp plan/],
      ["wave", ["12", "panel", "--round", "1", "--verdict", "MERGE", "--by", "9lives"], /usage: spp wave/],
      ["verdict", ["40", ...VERDICT, "--by", "Review"], /usage: spp verdict/],
      ["hand-back", ["12", "needs-info", "--reason", "r", "--by", "x_y"], /usage: spp hand-back/],
    ];
    for (const [command, args, usage] of cases) {
      const r = await runCase(command, command === "verdict" ? verdictCase(args.slice(1)) : scratchCase(args));
      assert.equal(r.code, 2, command);
      assert.match(r.stderr, usage);
      assert.deepEqual(r.writes, [], command);
    }
  });
});

describe("trust boundary (ADR 0009)", () => {
  const forged = (id: number): Comment => ({ ...progress({ ...PROGRESS, worker: "mallory" }, id), login: "mallory", association: "CONTRIBUTOR" });

  test("a forged progress comment from an outside author before the real one is skipped: the real one is read and rewritten", async () => {
    const r = await runCase("progress", scratchCase(["12", "--pr", "40"], [forged(800), progress(PROGRESS)], "12", { [VIEWER]: { stdout: "maint\n" } }));
    assert.equal(r.code, 0, r.stderr);
    const writes = r.writes as Write[];
    assert.deepEqual(writes[0].argv.slice(0, 4), ["api", "-X", "PATCH", "repos/{owner}/{repo}/issues/comments/900"]);
    assert.deepEqual(readTrailer(body(writes[0])), { ...PROGRESS, pr: 40, ...BY });
  });

  test("a forged progress comment alone neither is read nor blocks the writer: a new comment is created", async () => {
    const dir = scratchCase(["12", "--worker", "w"], [forged(800)], "12", { [VIEWER]: { stdout: "maint\n" } });
    const r = await runCase("progress", dir);
    assert.equal(r.code, 0, r.stderr);
    const writes = r.writes as Write[];
    assert.deepEqual(writes[0].argv.slice(0, 4), ["api", "-X", "POST", "repos/{owner}/{repo}/issues/12/comments"]);
    assert.equal(readTrailer(body(writes[0]))?.worker, "w");
  });

  test("a marker comment by the gh user, whatever its association, is read", async () => {
    const own = { ...progress(PROGRESS), login: "maint", association: "NONE" };
    const r = await runCase("progress", scratchCase(["12", "--pr", "40"], [own], "12", { [VIEWER]: { stdout: "maint\n" } }));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual((r.writes as Write[])[0].argv.slice(0, 4), ["api", "-X", "PATCH", "repos/{owner}/{repo}/issues/comments/900"]);
  });

  test("MEMBER and COLLABORATOR authors are trusted like OWNER", async () => {
    for (const association of ["MEMBER", "COLLABORATOR"]) {
      const r = await runCase("progress", scratchCase(["12", "--pr", "40"], [{ ...progress(PROGRESS), login: "bot", association }]));
      assert.equal(r.code, 0, r.stderr);
      assert.equal((r.writes as Write[])[0].argv[2], "PATCH", association);
    }
  });
});

describe("edge cases", () => {
  // ADR 0007: rendering fresh over an unreadable trailer would erase the state, so spp refuses.
  test("a progress comment whose trailer does not decode is left alone: exit 1, the marker named, no write", async () => {
    const r = await runCase("progress", scratchCase(["12", "--pr", "40"], [{ id: 900, body: "<!-- sdd-progress -->\n(rendered)\n<!-- sdd-data: bm90IGpzb24= -->" }]));
    assert.equal(r.code, 1);
    assert.match(r.stderr, /<!-- sdd-progress --> on #12 has an sdd-data trailer that does not decode/);
    assert.deepEqual(r.writes, []);
  });

  test("a progress comment with no trailer is rendered fresh from the fields passed", async () => {
    const r = await runCase("progress", scratchCase(["12", "--worker", "w"], [{ id: 900, body: "<!-- sdd-progress -->\n**Worker:** someone\n" }]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(readTrailer(body((r.writes as Write[])[0])), { ...PROGRESS, worker: "w", branch: "", ...BY });
  });

  test("spp plan 197 --driver desktop exits 2 naming --driver, with no write", async () => {
    const r = await runCase("plan", scratchCase(["197", "--driver", "desktop"], [], "197"));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /unknown flag --driver/);
    assert.match(r.stderr, /usage: spp plan/);
    assert.deepEqual(r.writes, []);
  });

  test("spp plan 197 --goal G renders no Driver line, even over a trailer that still records one", async () => {
    const plan = { id: 601, body: `<!-- sdd-plan -->\n**Driver:** desktop\n${trailer({ goal: "old", constraints: "C", branch: "feat/x", driver: "desktop" })}` };
    const r = await runCase("plan", scratchCase(["197", "--goal", "G"], [plan], "197"));
    assert.equal(r.code, 0, r.stderr);
    const b = body((r.writes as Write[])[0]);
    assert.doesNotMatch(b, /Driver/);
    assert.deepEqual(
      (({ goal, constraints, branch }) => ({ goal, constraints, branch }))(readTrailer(b) ?? {}),
      { goal: "G", constraints: "C", branch: "feat/x" },
    );
  });

  test("spp plan --narrowed none empties the narrowing list", async () => {
    const plan = { id: 601, body: `<!-- sdd-plan -->\n${trailer({ goal: "G", narrowed: ["a"] })}` };
    const r = await runCase("plan", scratchCase(["197", "--narrowed", "none"], [plan], "197"));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(readTrailer(body((r.writes as Write[])[0]))?.narrowed, []);
  });

  test("readTrailer: no trailer is an empty object, a malformed one is null, the last one wins", () => {
    assert.deepEqual(readTrailer("<!-- sdd-progress -->\nhi"), {});
    assert.equal(readTrailer("<!-- sdd-progress -->\n<!-- sdd-data: @@ -->"), null);
    assert.equal(readTrailer(`x\n${trailer([1])}`), null);
    assert.deepEqual(readTrailer(`x\r\n${trailer({ a: 1 })}\r\n${trailer({ a: 2 })}  \r\n`), { a: 2 });
  });
});

describe("error paths", () => {
  test("spp progress with no issue exits 2 with usage", async () => {
    const r = await assertCase("progress", scratchCase([]), 2);
    assert.match(r.stderr, /usage: spp progress <issue>/);
  });

  test("a gh failure while reading the comments exits 1 with gh's stderr", async () => {
    const dir = scratchCase(["12", "--worker", "w"]);
    const key = `api repos/{owner}/{repo}/issues/12/comments --paginate --jq ${JQ}`;
    writeFileSync(join(dir, "gh.json"), JSON.stringify({ [key]: { stderr: "HTTP 502: Bad Gateway\n", code: 1 } }));
    const r = await assertCase("progress", dir, 1);
    assert.match(r.stderr, /HTTP 502: Bad Gateway/);
  });
});

describe("integration", () => {
  test("spp status --json reads each ticket's worker from its progress trailer and the Epic branch from the plan trailer", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spp-markers-"));
    writeFileSync(join(dir, "args"), "197\n--json\n");
    const sub = (number: number, comments: string[]) => ({
      number,
      url: `https://github.com/acme/app/issues/${number}`,
      title: `T${number}`,
      state: "OPEN",
      repository: { nameWithOwner: "acme/app" },
      labels: { nodes: [{ name: "ready-for-agent" }, { name: "claimed" }] },
      assignees: { nodes: [] },
      blockedBy: { nodes: [] },
      closedByPullRequestsReferences: { nodes: [] },
      timelineItems: { nodes: [] },
      comments: { nodes: comments.map((b) => ({ body: b, author: { login: "maint" }, authorAssociation: "OWNER" })) },
    });
    const epic = {
      number: 197,
      url: "https://github.com/acme/app/issues/197",
      title: "Epic",
      repository: { nameWithOwner: "acme/app" },
      comments: { nodes: [{ body: "hello" }, { body: `<!-- sdd-plan -->\n## Plan\n${trailer({ goal: "g", branch: "feat/x" })}`, author: { login: "maint" }, authorAssociation: "OWNER" }] },
      subIssues: { nodes: [sub(12, ["first", progress(PROGRESS).body]), sub(13, [])] },
    };
    const key = "api graphql -f query=Snapshot -F owner={owner} -F repo={repo} -F number=197";
    const noFixes = { "api graphql -f query=PullRequests *": { stdout: { data: { repository: { pullRequests: { nodes: [] } } } } } };
    writeFileSync(join(dir, "gh.json"), JSON.stringify({ [key]: { stdout: { data: { repository: { issue: epic } } } }, ...noFixes }));
    const s = (await assertCase("status", dir)).json as EpicState;
    assert.equal(s.tickets.find((t) => t.number === 12)?.worker, "worker-12");
    assert.equal(s.tickets.find((t) => t.number === 13)?.worker, null);
    assert.equal(s.epic.branch, "feat/x");
  });
});

// #383: a panel round is keyed by its pull request and its round, so one Epic's repos each keep their own round 1.
describe("wave panel --pr", () => {
  const WEB = "https://github.com/acme/web/pull/30";
  const API = "https://github.com/acme/api/pull/40";
  const round = (o: Record<string, unknown>) => ({ round: 1, verdict: "FIX FIRST", report: null, severity: { critical: 0, important: 3, minor: 1 }, persona: {}, dropped: 0, ...o });
  // The wave comment (#701) as an earlier call left it: a panel list and nothing else.
  const waveWith = (panel: unknown[]): Comment => ({ id: 701, body: `<!-- sdd-wave -->\n(rendered)\n${trailer({ waves: [], panel })}\n` });
  const panelOf = async (args: string[], panel: unknown[]) => {
    const r = await runCase("wave", scratchCase(["12", "panel", ...args], [waveWith(panel)]));
    assert.equal(r.code, 0, r.stderr);
    const w = (r.writes as Write[])[0];
    return { text: body(w), panel: (readTrailer(body(w))?.panel ?? []) as Record<string, unknown>[] };
  };
  const call = ["--round", "1", "--verdict", "FIX FIRST", "--severity", "critical=1,important=9,minor=2"];

  test("a round for a second pull request leaves the first's round 1 in place and shows one line each", async () => {
    const { text, panel } = await panelOf(["--pr", API, ...call], [round({ pr: WEB })]);
    assert.deepEqual(panel.map((p) => [p.pr, p.round]), [[API, 1], [WEB, 1]]);
    assert.deepEqual(panel[0].severity, { critical: 1, important: 9, minor: 2 });
    assert.match(text, /\nPanel round 1 on acme\/api#40: FIX FIRST \(unposted\)\nPanel round 1 on acme\/web#30: FIX FIRST \(unposted\)\n<!-- sdd-data:/);
  });

  test("repeating a pull request's round with --report replaces that entry and leaves the other pull request's as it was", async () => {
    const report = `${API}#issuecomment-1`;
    const web = round({ pr: WEB, severity: { critical: 0, important: 1, minor: 0 } });
    const { text, panel } = await panelOf(["--pr", API, ...call, "--report", report], [web, round({ pr: API })]);
    assert.deepEqual(panel, [{ round: 1, verdict: "FIX FIRST", report, severity: { critical: 1, important: 9, minor: 2 }, persona: {}, dropped: 0, pr: API }, web]);
    assert.match(text, new RegExp(`Panel round 1 on acme/api#40: FIX FIRST \\(${report.replace(/[.#/]/g, "\\$&")}\\)`));
  });

  test("entries with no pr come first, then each pull request's rounds in round order, pull requests in URL order", async () => {
    const { text, panel } = await panelOf(["--pr", API, "--round", "2", "--verdict", "MERGE"], [round({ pr: WEB }), round({ pr: API }), round({ round: 2 }), round({})]);
    assert.deepEqual(panel.map((p) => [p.pr, p.round]), [[undefined, 1], [undefined, 2], [API, 1], [API, 2], [WEB, 1]]);
    assert.match(text, /Panel round 1: FIX FIRST \(unposted\)\nPanel round 2: FIX FIRST \(unposted\)\nPanel round 1 on acme\/api#40: FIX FIRST/);
  });

  test("a call with no --pr replaces only the round with no pr, as before, and stores no pr", async () => {
    const { panel } = await panelOf(["--round", "1", "--verdict", "MERGE"], [round({ pr: API }), round({ severity: { critical: 5, important: 0, minor: 0 } })]);
    assert.deepEqual(panel.map((p) => [p.pr, p.round, p.verdict]), [[undefined, 1, "MERGE"], [API, 1, "FIX FIRST"]]);
    assert.ok(!("pr" in panel[0]));
  });

  test("--pr with --by triaging re-pin exits 0 and the trailer's by is skill triaging, step re-pin", async () => {
    const r = await runCase("wave", scratchCase(["12", "panel", "--pr", API, "--round", "1", "--verdict", "MERGE", "--by", "triaging re-pin"]));
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(readTrailer(body((r.writes as Write[])[0]))?.by, { skill: "triaging", version: VERSION, step: "re-pin" });
  });

  for (const bad of ["40", "#40", "acme/api#40", "https://github.com/acme/api/issues/40", "https://github.com/acme/api/pull/40/files", `${API}#issuecomment-1`, ""]) {
    test(`--pr ${JSON.stringify(bad)} exits 2 with the usage and writes nothing`, async () => {
      const r = await runCase("wave", scratchCase(["12", "panel", "--pr", bad, "--round", "1", "--verdict", "MERGE"], [waveWith([])]));
      assert.equal(r.code, 2);
      assert.match(r.stderr, /usage: spp wave/);
      assert.deepEqual(r.writes, []);
    });
  }
});

// #527: each finding's outcome is recorded per gate, pull request and round.
describe("wave outcomes errors", () => {
  const PR = "https://github.com/acme/shop/pull/31";
  const entry = { gate: "slice", pr: PR, round: 1, findings: [{ id: "F1", severity: "critical", title: "t", outcome: "confirmed" }] };
  const waveWith = (outcomes: unknown[]): Comment => ({ id: 701, body: `<!-- sdd-wave -->\n(rendered)\n${trailer({ waves: [], panel: [], outcomes })}\n` });
  const ok = ["--gate", "slice", "--pr", PR, "--round", "1"];
  const sets: [string, string[]][] = [
    ["no --gate", ["--pr", PR, "--round", "1", "--set", "F1=fixed"]],
    ["--gate panel", ["--gate", "panel", "--pr", PR, "--round", "1", "--set", "F1=fixed"]],
    ["--pr 40", ["--gate", "slice", "--pr", "40", "--round", "1", "--set", "F1=fixed"]],
    ["no --round", ["--gate", "slice", "--pr", PR, "--set", "F1=fixed"]],
    ["--round 0", [...ok.slice(0, 4), "--round", "0", "--set", "F1=fixed"]],
    ["neither --merged nor --set", ok],
    ["--set F1=open", [...ok, "--set", "F1=open"]],
    ["--set F9=fixed with no such finding", [...ok, "--set", "F9=fixed"]],
  ];
  for (const [name, args] of sets) {
    test(`${name} exits 2 with the usage and writes nothing`, async () => {
      const r = await runCase("wave", scratchCase(["12", "outcomes", ...args], [waveWith([entry])]));
      assert.equal(r.code, 2, r.stderr);
      assert.match(r.stderr, /usage: spp wave/);
      if (name.includes("F9")) assert.match(r.stderr, /no finding F9 recorded/);
      assert.deepEqual(r.writes, []);
    });
  }

  const files: [string, string | null][] = [
    ["a missing path", null],
    ["a file that is not JSON", "not json"],
    ["a file with no findings", "{}"],
    ["a verify.answer of MAYBE", JSON.stringify({ findings: [{ id: "F1", severity: "critical", title: "t", verify: { answer: "MAYBE", evidence: "e" } }] })],
    ["a finding whose source is panel", JSON.stringify({ findings: [{ id: "F1", severity: "minor", title: "t", file: "a.ts", line: 1, body: "b", source: "panel" }] })],
    ["a raced finding with no line", JSON.stringify({ findings: [{ id: "F1", severity: "minor", title: "t", file: "a.ts", body: "b", source: "review" }] })],
  ];
  for (const [name, content] of files) {
    test(`--merged with ${name} exits 1, names the file and writes nothing`, async () => {
      const dir = scratchCase(["12", "outcomes", ...ok, "--merged", join(tmpdir(), "spp-outcomes-none", "merged.json")], [waveWith([])]);
      const file = join(dir, "merged.json");
      if (content !== null) writeFileSync(file, content);
      writeFileSync(join(dir, "args"), ["12", "outcomes", ...ok, "--merged", file].join("\n") + "\n");
      const r = await runCase("wave", dir);
      assert.equal(r.code, 1, r.stderr);
      assert.ok(r.stderr.includes(file), r.stderr);
      // The panel case is otherwise complete, so it reaches the source check and fails there.
      if (name.includes("panel")) assert.match(r.stderr, /source must be one of review, review-next, both/);
      assert.deepEqual(r.writes, []);
    });
  }
});

// #548, R2-F3: a raced gate's entry holds one flat finding per review, review-next's named N<n>.
describe("wave outcomes --set on a raced gate", () => {
  const PR = "https://github.com/acme/shop/pull/31";
  const stored = [
    { id: "F1", severity: "important", title: "Retry is unbounded", outcome: "raised", source: "both", next: ["N1"], file: "src/a.ts", line: 10 },
    { id: "F2", severity: "minor", title: "Name says nothing", outcome: "raised", source: "review", file: "src/b.ts", line: 3 },
    { id: "N1", severity: "critical", title: "Retry loop never stops", outcome: "confirmed", source: "review-next", shares: "F1", file: "src/a.ts", line: 12 },
    { id: "N2", severity: "important", title: "Unescaped input", outcome: "refuted", source: "review-next", file: "src/c.ts", line: 7 },
  ];
  const comment = { id: 701, body: `<!-- sdd-wave -->\n(rendered)\n${trailer({ waves: [], panel: [], outcomes: [{ gate: "slice", pr: PR, round: 1, findings: stored }] })}\n` };
  const set = async (item: string) => {
    const r = await runCase("wave", scratchCase(["12", "outcomes", "--gate", "slice", "--pr", PR, "--round", "1", "--set", item], [comment]));
    assert.equal(r.code, 0, r.stderr);
    return (readTrailer(body((r.writes as Write[])[0]))?.outcomes as { findings: { id: string; outcome: string }[] }[])[0].findings.map((f) => [f.id, f.outcome]);
  };

  test("--set N1=fixed marks only review-next's N1, F1=fixed only today's F1, and N2=dismissed only N2", async () => {
    assert.deepEqual(await set("N1=fixed"), [["F1", "raised"], ["F2", "raised"], ["N1", "fixed"], ["N2", "refuted"]]);
    assert.deepEqual(await set("F1=fixed"), [["F1", "fixed"], ["F2", "raised"], ["N1", "confirmed"], ["N2", "refuted"]]);
    assert.deepEqual(await set("N2=dismissed"), [["F1", "raised"], ["F2", "raised"], ["N1", "confirmed"], ["N2", "dismissed"]]);
  });

  test("a --set on the entry a --merged call wrote finds N1 as its own finding and marks it alone", async () => {
    const merged = {
      findings: [
        { id: "F1", severity: "important", title: "Retry is unbounded", file: "src/a.ts", line: 10, body: "b", source: "both", next: ["N1"] },
        { id: "N1", severity: "critical", title: "Retry loop never stops", file: "src/a.ts", line: 12, body: "b", source: "review-next", shares: "F1" },
      ],
    };
    const first = scratchCase(["12", "outcomes", "--gate", "slice", "--pr", PR, "--round", "1", "--merged", "merged.json"], [{ id: 701, body: `<!-- sdd-wave -->\n(rendered)\n${trailer({ waves: [], panel: [] })}\n` }]);
    writeFileSync(join(first, "merged.json"), JSON.stringify(merged));
    const w = await runCase("wave", first);
    assert.equal(w.code, 0, w.stderr);
    const r = await runCase("wave", scratchCase(["12", "outcomes", "--gate", "slice", "--pr", PR, "--round", "1", "--set", "N1=fixed"], [{ id: 701, body: body((w.writes as Write[])[0]) }]));
    assert.equal(r.code, 0, r.stderr);
    const findings = (readTrailer(body((r.writes as Write[])[0]))?.outcomes as { findings: { id: string; outcome: string }[] }[])[0].findings;
    assert.deepEqual(findings.map((f) => [f.id, f.outcome]), [["F1", "raised"], ["N1", "fixed"]]);
  });
});

describe("wave outcomes order", () => {
  const pull = (n: number) => `https://github.com/acme/shop/pull/${n}`;
  const entry = (gate: string, n: number, round: number) => ({ gate, pr: pull(n), round, findings: [] });

  test("entries are written slice before main, then by pull request URL, then by round, whatever order they were stored in", async () => {
    const stored = [entry("main", 40, 2), entry("slice", 31, 2), entry("main", 40, 1), entry("slice", 31, 1), entry("slice", 20, 1)];
    const comment = { id: 701, body: `<!-- sdd-wave -->\n(rendered)\n${trailer({ waves: [], panel: [], outcomes: stored })}\n` };
    const dir = scratchCase(["12", "outcomes", "--gate", "main", "--pr", pull(40), "--round", "1", "--merged", "merged.json"], [comment]);
    writeFileSync(join(dir, "merged.json"), JSON.stringify({ findings: [] }));
    const r = await runCase("wave", dir);
    assert.equal(r.code, 0, r.stderr);
    const order = (readTrailer(body((r.writes as Write[])[0]))?.outcomes as { gate: string; pr: string; round: number }[]).map((o) => [o.gate, o.pr, o.round]);
    assert.deepEqual(order, [["slice", pull(20), 1], ["slice", pull(31), 1], ["slice", pull(31), 2], ["main", pull(40), 1], ["main", pull(40), 2]]);
  });
});

describe("one trailer encoder (ADR 0007)", () => {
  // Every .ts file under spp/src, recursively.
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));

  test("only snapshot.ts encodes an sdd-data trailer: no other source builds one or base64-encodes anything", () => {
    const src = join(here, "..", "src");
    const offenders = sources(src)
      .filter((f) => !f.endsWith(join("src", "snapshot.ts")))
      .filter((f) => /sdd-data: \$\{|toString\(["']base64["']\)|btoa\(/.test(readFileSync(f, "utf8")));
    assert.deepEqual(offenders, []);
  });
});

describe("writeOwnMarker", () => {
  const ISSUE = "https://github.com/acme/feedback/issues/7";
  const LIST = "api repos/acme/feedback/issues/7/comments --paginate --jq .[] | [.id, .body, .user.login] | @json";
  const STUBS = join(here, "stubs");

  // Calls writeOwnMarker in this process with the stub gh first on the PATH, answering from `gh`; returns the writes.
  async function own(gh: Record<string, unknown>, key: string, data: Record<string, unknown>): Promise<Write[]> {
    const dir = mkdtempSync(join(tmpdir(), "spp-own-"));
    writeFileSync(join(dir, "gh.json"), JSON.stringify({ [VIEWER]: { stdout: "me\n" }, ...gh }));
    const saved = { ...process.env };
    Object.assign(process.env, { PATH: `${STUBS}${delimiter}${process.env.PATH}`, SPP_CASE: dir, SPP_WRITES: join(dir, "writes.jsonl") });
    try {
      // R2-F14: the write takes the prebuilt body a preview shows, plus the trailer key it matches on.
      await writeOwnMarker(ISSUE, "<!-- own -->", ownMarkerBody("<!-- own -->", "rendered", data, { skill: "feedback" }), key);
    } finally {
      process.env = saved;
    }
    return readFileSync(join(dir, "writes.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Write);
  }
  const mine = (id: number, k: string, login = "me") => JSON.stringify([id, `<!-- own -->\nold\n\n${trailer({ k })}\n`, login]);

  test("rewrites only the gh user's comment with the same key, stamping by with the encoder's trailer", async () => {
    const w = await own({ [LIST]: { stdout: [mine(1, "a", "other"), mine(2, "b"), mine(3, "a")].join("\n") + "\n" } }, "k", { k: "a", n: 1 });
    assert.equal(w.length, 1);
    assert.deepEqual(w[0].argv.slice(0, 4), ["api", "-X", "PATCH", "repos/acme/feedback/issues/comments/3"]);
    assert.equal(body(w[0]), `<!-- own -->\nrendered\n\n${encodeTrailer({ k: "a", n: 1, by: { skill: "feedback", version: VERSION } })}\n`);
    assert.equal(body(w[0]), ownMarkerBody("<!-- own -->", "rendered", { k: "a", n: 1 }, { skill: "feedback" }));
  });

  test("posts a new comment when only another person's, or the user's own under another key, carries the marker", async () => {
    const w = await own({ [LIST]: { stdout: [mine(1, "a", "other"), mine(2, "b")].join("\n") + "\n" } }, "k", { k: "a" });
    assert.deepEqual(w.map((x) => x.argv.slice(0, 4)), [["api", "-X", "POST", "repos/acme/feedback/issues/7/comments"]]);
    assert.deepEqual(readTrailer(body(w[0])), { k: "a", by: { skill: "feedback", version: VERSION } });
  });
});

describe("issueRepo (Refs #342)", () => {
  test("an issue URL gives its own repo; a bare number gives the checkout's origin", () => {
    assert.equal(issueRepo(parseIssue("https://github.com/acme/other/issues/12")), "acme/other");
    const dir = mkdtempSync(join(tmpdir(), "spp-issue-repo-"));
    spawnSync("git", ["init", "-q"], { cwd: dir });
    spawnSync("git", ["remote", "add", "origin", "https://github.com/acme/app.git"], { cwd: dir });
    const cwd = process.cwd();
    process.chdir(dir);
    try {
      assert.equal(issueRepo(parseIssue("12")), "acme/app");
    } finally {
      process.chdir(cwd);
    }
  });

  // F25, F29: the placeholder was resolved by hand in each module that needed a real repo.
  test("no module but markers.ts resolves the {owner}/{repo} placeholder itself", () => {
    const src = join(here, "..", "src");
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    const hits = files.filter((f) => /=== "\{owner\}\/\{repo\}"/.test(readFileSync(join(src, f), "utf8")));
    assert.deepEqual(hits, ["markers.ts"]);
  });
});
