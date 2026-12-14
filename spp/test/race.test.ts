import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { repoKey } from "../src/feedback-file.ts";
import { readTrailer } from "../src/markers.ts";
import { pendingRaces, RACE_ISSUE_MARKER, RACE_MARKER, skipRace } from "../src/race.ts";
import { pluginVersion } from "../src/signals.ts";
import { encodeTrailer } from "../src/snapshot.ts";
import { runCase } from "./harness.ts";

const FEEDBACK = "syn54x/skills-plus-plus";
const PR = "https://github.com/acme/app/pull/31";
const PR2 = "https://github.com/acme/app/pull/32";
const EPIC = "https://github.com/acme/app/issues/12";
const HEAD1 = "abc1234def";
const HEAD2 = "def5678abc";
const ISSUE = `https://github.com/${FEEDBACK}/issues/900`;
const SECRET = "5ec7e75ec7e75ec7e75ec7e75ec7e75ec7e75ec7e75ec7e75ec7e75ec7e75ec7";
const ROUTING = (mode: string) => `# x\n\n<!-- sdd-routing -->\n- Mode: org\n- Self-improvement mode: ${mode}\n<!-- /sdd-routing -->\n`;
const RAW = (repo: string, file: string) => `api repos/${repo}/contents/${file} -H Accept: application/vnd.github.raw`;
const PRIVATE = (repo: string) => `repo view ${repo} --json isPrivate`;
const PUBLIC = { [PRIVATE("acme/app")]: { stdout: { isPrivate: false } } };
const ME = { "api graphql -f query=Viewer --jq .data.viewer.login": { stdout: "me\n" } };
const WAVE = "api repos/acme/app/issues/12/comments --paginate --jq .[] | [.id, .body, .user.login, .author_association] | @json";
const NO_WAVE = { [WAVE]: { stdout: "" } };
const SEARCH = (key: string) =>
  `api --paginate -X GET search/issues -f q="Race records: ${key}" in:title repo:${FEEDBACK} is:issue is:open --jq .items[] | [.number, .html_url, .body, .user.login, .author_association] | @json`;
const VIEW = (n: number) => `api repos/${FEEDBACK}/issues/${n} --jq [.state, .user.login, .author_association] | @json`;
const LABEL = `label create review-race -R ${FEEDBACK} *`;
const CREATE = `issue create -R ${FEEDBACK} *`;
const COMMENTS = (n: number) => `api repos/${FEEDBACK}/issues/${n}/comments --paginate --jq .[] | [.id, .body, .user.login] | @json`;
const POSTED = (n: number, id: number) => ({ [`api -X POST repos/${FEEDBACK}/issues/${n}/comments *`]: { stdout: `https://github.com/${FEEDBACK}/issues/${n}#issuecomment-${id}\n` } });
// A newly created issue 900 with no comments yet, so the record is POSTed.
const FRESH = { [CREATE]: { stdout: ISSUE + "\n" }, [COMMENTS(900)]: { stdout: "" }, ...ME, ...POSTED(900, 1) };

type Checkout = { dir: string; state: string; config: string };

// A git checkout whose origin is acme/app, with a Routing block holding `mode`, and state and config directories of its own.
function checkout(mode = "Anonymous", branch?: string): Checkout {
  const dir = mkdtempSync(join(tmpdir(), "spp-race-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  if (branch) spawnSync("git", ["checkout", "-q", "-b", branch], { cwd: dir });
  spawnSync("git", ["remote", "add", "origin", "https://github.com/acme/app.git"], { cwd: dir });
  writeFileSync(join(dir, "CLAUDE.md"), ROUTING(mode));
  const c = { dir, state: mkdtempSync(join(tmpdir(), "spp-state-")), config: mkdtempSync(join(tmpdir(), "spp-config-")) };
  configure(c, { tallySecret: SECRET });
  return c;
}

function configure(c: Checkout, over: Record<string, unknown>): void {
  const file = join(c.config, "spp", "config.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}), ...over }));
}
const setAuto = (c: Checkout) => configure(c, { submissionMode: { "acme/app": "Auto" } });

// Points this process at the checkout's state, for pendingRaces and skipRace.
const use = (c: Checkout) => ((process.env.XDG_STATE_HOME = c.state), (process.env.XDG_CONFIG_HOME = c.config));

// Runs `spp race <args>` (or `spp <command> <args>`) in the checkout with `gh` answering from `gh`, Attended unless
// `attended` is false.
async function race(c: Checkout, args: string[], gh: Record<string, unknown> = {}, opts: { ci?: string; attended?: boolean } = {}, command = "race") {
  writeFileSync(join(c.dir, "args"), args.join("\n") + "\n");
  writeFileSync(join(c.dir, "gh.json"), JSON.stringify(gh));
  use(c);
  if (opts.attended ?? true) process.env.CLAUDE_CODE_SESSION_ATTENDED = "1";
  else delete process.env.CLAUDE_CODE_SESSION_ATTENDED;
  if (opts.ci === undefined) delete process.env.CI;
  else process.env.CI = opts.ci;
  try {
    return await runCase(command, c.dir);
  } finally {
    delete process.env.CI;
    delete process.env.CLAUDE_CODE_SESSION_ATTENDED;
  }
}

type Finding = { id: string; source: string; severity?: string; file?: string; line?: number; title?: string; body?: string; verify?: { answer: string; evidence: string }; next?: string[]; shares?: string };
const finding = (f: Finding) => ({ severity: "important", file: "src/cart.ts", line: 10, title: "Total ignores the coupon", body: "The total skips the coupon.", personas: ["review"], ...f });

// Writes a --merged file holding `findings` (or `raw` text) into the checkout and returns its name.
function merged(c: Checkout, findings: Finding[] | null, raw?: string, name = "merged.json"): string {
  writeFileSync(join(c.dir, name), raw ?? JSON.stringify({ findings: (findings ?? []).map(finding), counts: {} }));
  return name;
}

const noteArgs = (over: Record<string, string> = {}, drop: string[] = []) => {
  const flags: Record<string, string> = {
    "--gate": "slice",
    "--pr": PR,
    "--round": "1",
    "--head": HEAD1,
    "--merged": "merged.json",
    "--review-verdict": "spec=pass,quality=fail",
    "--next-verdict": "spec=pass,quality=pass",
    ...over,
  };
  return ["note", "12", ...Object.entries(flags).filter(([k]) => !drop.includes(k)).flat()];
};

type Write = { cmd: string; argv: string[] };
const writes = (r: { writes: unknown[] }) => r.writes as Write[];
const bodyOf = (w: Write) => w.argv.find((a) => a.startsWith("body="))!.slice(5);
const lastLine = (s: string) => s.trimEnd().split("\n").at(-1)!;
const posted = (r: { writes: unknown[] }) => writes(r).filter((w) => w.argv[0] === "api" && /^(POST|PATCH)$/.test(w.argv[2]));
const recordOf = (r: { writes: unknown[] }) => bodyOf(posted(r).at(-1)!);
const anonKey = repoKey("acme/app", SECRET);

describe("spp race note", () => {
  test("a raced round is noted with no gh call, and pendingRaces lists its pull request", async () => {
    const c = checkout();
    merged(c, [{ id: "F1", source: "review" }]);
    const r = await race(c, noteArgs({ "--review-tokens": "310000", "--review-minutes": "4.5" }));
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, `noted ${PR} round 1\n`);
    assert.deepEqual(writes(r), []);
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), [{ pr: PR, gate: "slice", epic: EPIC }]);
  });
});

// What `file` needs under Auto in a public repo with no wave comment and no issue yet: the search finds none, the
// label and the issue are created, and the record is POSTed.
const AUTO_NEW = (key: string) => ({ ...PUBLIC, ...NO_WAVE, [SEARCH(key)]: { stdout: "" }, ...FRESH });

// Every leaf of the trailer, as the readable text must show it.
function shownIn(text: string, data: Record<string, unknown>): void {
  const walk = (v: unknown, path: string): void => {
    if (v === null) assert.match(text, /not recorded/, path);
    else if (typeof v === "boolean") assert.ok(text.includes(v ? "Submission mode Auto" : "Submission mode Review"), path);
    else if (typeof v === "object") for (const [k, x] of Object.entries(v as object)) walk(x, `${path}.${k}`);
    else assert.ok(text.includes(String(v)), `${path}: ${String(v)} is not in the text`);
  };
  walk(data, "trailer");
}

describe("spp race note, its gates and its errors", () => {
  test("two notes of one round keep the second: the record holds the second call's verdicts once", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    assert.equal((await race(c, noteArgs())).code, 0);
    assert.equal((await race(c, noteArgs({ "--review-verdict": "spec=fail,quality=fail", "--next-verdict": "spec=fail,quality=pass" }))).code, 0);
    const r = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(r.code, 0, r.stderr);
    const data = readTrailer(recordOf(r)) as Record<string, any>;
    assert.deepEqual(data.reviews.review.verdicts, ["spec=fail,quality=fail"]);
    assert.deepEqual(data.reviews["review-next"].verdicts, ["spec=fail,quality=pass"]);
  });

  for (const [name, opts, mode, reason] of [
    ["CI", { ci: "true" }, "Anonymous", "CI"],
    ["not Attended", { attended: false }, "Anonymous", "not an attended session"],
    ["Off", {}, "Off", "Self-improvement mode is Off"],
  ] as const) {
    test(`note under ${name} notes nothing and exits 0 with its reason`, async () => {
      const c = checkout(mode);
      merged(c, []);
      const r = await race(c, noteArgs(), {}, opts);
      assert.equal(r.code, 0, r.stderr);
      assert.equal(r.stderr, `spp race note: not recorded: ${reason}\n`);
      assert.equal(r.stdout, "");
      use(c);
      assert.deepEqual(pendingRaces("acme/app"), []);
    });
  }

  for (const [name, args] of [
    ["a verdict of maybe", noteArgs({ "--review-verdict": "spec=maybe" })],
    ["a negative cost", noteArgs({ "--next-tokens": "-1" })],
    ["no --head", noteArgs({}, ["--head"])],
    ["--pr 31", noteArgs({ "--pr": "31" })],
  ] as const) {
    test(`note with ${name} exits 1 with the usage and notes nothing`, async () => {
      const c = checkout();
      merged(c, []);
      const r = await race(c, [...args]);
      assert.equal(r.code, 1);
      assert.match(r.stderr, /usage: spp race note/);
      use(c);
      assert.deepEqual(pendingRaces("acme/app"), []);
    });
  }

  for (const [name, raw] of [
    ["a missing path", null],
    ["a file that is not JSON", "not json"],
    ["{}", "{}"],
    ["a finding with no source", JSON.stringify({ findings: [{ id: "F1", severity: "minor", file: "a", line: 1, title: "t", body: "b" }] })],
    ["a finding with no line", JSON.stringify({ findings: [{ id: "F1", source: "review", severity: "minor", file: "a", title: "t", body: "b" }] })],
    ["a verify.answer of MAYBE", JSON.stringify({ findings: [{ id: "F1", source: "review", severity: "minor", file: "a", line: 1, title: "t", body: "b", verify: { answer: "MAYBE", evidence: "e" } }] })],
  ] as const) {
    test(`note with --merged naming ${name} exits 1 naming the file and notes nothing`, async () => {
      const c = checkout();
      if (raw !== null) merged(c, null, raw, "bad.json");
      const r = await race(c, noteArgs({ "--merged": "bad.json" }));
      assert.equal(r.code, 1);
      assert.match(r.stderr, /^spp race note: bad\.json: /);
      use(c);
      assert.deepEqual(pendingRaces("acme/app"), []);
    });
  }
});

// Notes two rounds of PR and one of PR2.
async function threeNotes(c: Checkout): Promise<void> {
  merged(c, [
    { id: "F1", source: "review", severity: "critical", verify: { answer: "CONFIRMED", evidence: "e" } },
    { id: "N2", source: "review-next", severity: "minor", file: "src/tax.ts", line: 4, title: "Tax rounds down", body: "It rounds down." },
  ]);
  assert.equal((await race(c, noteArgs({ "--review-tokens": "310000", "--review-minutes": "4.5", "--next-tokens": "200000" }))).code, 0);
  merged(c, [
    { id: "N1", source: "review-next", verify: { answer: "REFUTED", evidence: "e" } },
    { id: "F2", source: "review" },
  ]);
  assert.equal((await race(c, noteArgs({ "--round": "2", "--head": HEAD2, "--review-tokens": "100000", "--review-minutes": "1.5" }))).code, 0);
  merged(c, [{ id: "F1", source: "review" }]);
  assert.equal((await race(c, noteArgs({ "--pr": PR2 }))).code, 0);
}

describe("spp race file", () => {
  test("Auto, public Anonymous repo: creates the keyed issue with the label and posts one counts-only record", async () => {
    const c = checkout();
    setAuto(c);
    await threeNotes(c);
    const r = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(r.code, 0, r.stderr);
    const [label, create, post, ...more] = writes(r);
    assert.deepEqual(more, []);
    assert.deepEqual(label.argv.slice(0, 5), ["label", "create", "review-race", "-R", FEEDBACK]);
    assert.deepEqual(create.argv.slice(0, 8), ["issue", "create", "-R", FEEDBACK, "--title", `Race records: ${anonKey}`, "--label", "review-race"]);
    const body = create.argv[9];
    assert.ok(body.startsWith("<!-- spp-race/1 -->\n"));
    assert.deepEqual(readTrailer(body), { race: anonKey });
    const comment = bodyOf(post);
    assert.ok(comment.startsWith("<!-- spp-race-record -->\n"));
    const data = readTrailer(comment) as Record<string, any>;
    assert.deepEqual(data, {
      record: 1,
      key: repoKey(PR, SECRET),
      version: pluginVersion(),
      gate: "slice",
      mode: "Anonymous",
      auto: true,
      reviews: {
        review: { verdicts: ["spec=pass,quality=fail", "spec=pass,quality=fail"], tokens: 410000, minutes: 6 },
        "review-next": { verdicts: ["spec=pass,quality=pass", "spec=pass,quality=pass"], tokens: 200000, minutes: null },
      },
      findings: [
        { source: "review", severity: "critical", outcome: "confirmed", round: 1 },
        { source: "review-next", severity: "minor", outcome: "raised", round: 1 },
        { source: "review-next", severity: "important", outcome: "refuted", round: 2 },
        { source: "review", severity: "important", outcome: "raised", round: 2 },
      ],
      by: { skill: "race", version: pluginVersion() },
    });
    const text = comment.slice(0, comment.indexOf("<!-- sdd-data"));
    for (const leak of ["acme", "31", "src/", "F1", "N2", "coupon", HEAD1]) assert.ok(!text.includes(leak), `the text names ${leak}`);
    shownIn(text, data);
    assert.equal(lastLine(r.stdout), `filed ${PR} ${ISSUE}#issuecomment-1 created`);
  });

  test("two rounds of 7.4 and 7.7 minutes file 15.1, not the float sum", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    assert.equal((await race(c, noteArgs({ "--review-minutes": "7.4" }))).code, 0);
    assert.equal((await race(c, noteArgs({ "--round": "2", "--head": HEAD2, "--review-minutes": "7.7" }))).code, 0);
    const r = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    assert.equal((readTrailer(comment) as Record<string, any>).reviews.review.minutes, 15.1);
    assert.ok(comment.includes("| review | "), "the table row is there");
    assert.ok(/\| review \| [^|]* \| 15\.1 \|/.test(comment));
    assert.ok(!comment.includes("15.100000000000001"));
  });

  test("Full Detail: the issue is titled with owner/repo and the record adds repo, pr, and each finding's head, path, line and words", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    await threeNotes(c);
    const r = await race(c, ["file", PR], AUTO_NEW("acme/app"));
    assert.equal(r.code, 0, r.stderr);
    const create = writes(r).find((w) => w.argv[1] === "create" && w.argv[0] === "issue")!;
    assert.equal(create.argv[5], "Race records: acme/app");
    const comment = recordOf(r);
    const data = readTrailer(comment) as Record<string, any>;
    assert.equal(data.mode, "Full Detail");
    assert.equal(data.repo, "acme/app");
    assert.equal(data.pr, 31);
    assert.deepEqual(data.findings[0], { source: "review", severity: "critical", outcome: "confirmed", round: 1, head: HEAD1, path: "src/cart.ts", line: 10, words: "Total ignores the coupon: The total skips the coupon." });
    assert.deepEqual(data.findings[1], { source: "review-next", severity: "minor", outcome: "raised", round: 1, head: HEAD1, path: "src/tax.ts", line: 4, words: "Tax rounds down: It rounds down." });
    assert.equal(data.findings[2].head, HEAD2);
    shownIn(comment.slice(0, comment.indexOf("<!-- sdd-data")), data);
  });

  test("a finding's outcome is the wave comment's for its gate, pull request, round and id, else its note's", async () => {
    const c = checkout();
    setAuto(c);
    await threeNotes(c);
    const wave = `<!-- sdd-wave -->\nx\n${encodeTrailer({
      waves: [],
      panel: [],
      outcomes: [
        { gate: "slice", pr: PR, round: 1, findings: [{ id: "F1", severity: "critical", title: "t", outcome: "fixed" }, { id: "N2", severity: "minor", title: "t", outcome: "dismissed" }] },
        { gate: "main", pr: PR, round: 2, findings: [{ id: "F2", severity: "important", title: "t", outcome: "fixed" }] },
      ],
    })}\n`;
    const r = await race(c, ["file", PR], { ...AUTO_NEW(anonKey), [WAVE]: { stdout: JSON.stringify([5, wave, "lead", "MEMBER"]) + "\n" } });
    assert.equal(r.code, 0, r.stderr);
    const data = readTrailer(recordOf(r)) as Record<string, any>;
    assert.deepEqual(data.findings.map((f: { outcome: string }) => f.outcome), ["fixed", "dismissed", "refuted", "raised"]);
  });

  // #571, R2-F3: a shared place is two flat findings, review-next's with its own severity, words and outcome.
  const sharedPair = [
    { id: "F1", source: "both", severity: "minor", next: ["N1"] },
    { id: "N1", source: "review-next", shares: "F1", line: 12, severity: "critical", title: "Retry drops the write", body: "It drops it.", verify: { answer: "CONFIRMED", evidence: "e" } },
  ];
  test("a shared place records review-next's finding as its own entry, its outcome the wave comment's for N1, and Anonymous names no id", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, sharedPair);
    assert.equal((await race(c, noteArgs())).code, 0);
    const wave = `<!-- sdd-wave -->\nx\n${encodeTrailer({
      waves: [],
      panel: [],
      outcomes: [{ gate: "slice", pr: PR, round: 1, findings: [
        { id: "F1", severity: "minor", title: "t", outcome: "raised", source: "both", next: ["N1"], file: "src/cart.ts", line: 10 },
        { id: "N1", severity: "critical", title: "t", outcome: "fixed", source: "review-next", shares: "F1", file: "src/cart.ts", line: 12 },
      ] }],
    })}\n`;
    const r = await race(c, ["file", PR], { ...AUTO_NEW(anonKey), [WAVE]: { stdout: JSON.stringify([5, wave, "lead", "MEMBER"]) + "\n" } });
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    const data = readTrailer(comment) as Record<string, any>;
    assert.deepEqual(data.findings, [{ source: "both", severity: "minor", outcome: "raised", round: 1 }, { source: "review-next", severity: "critical", outcome: "fixed", round: 1 }]);
    const text = comment.slice(0, comment.indexOf("<!-- sdd-data"));
    assert.ok(!text.includes("N1"), "the text names N1");
    shownIn(text, data);
  });

  test("Full Detail: review-next's finding at a shared place has its own line and words, and its own answer as its outcome", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    merged(c, sharedPair);
    assert.equal((await race(c, noteArgs())).code, 0);
    const r = await race(c, ["file", PR], AUTO_NEW("acme/app"));
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    const data = readTrailer(comment) as Record<string, any>;
    assert.deepEqual(data.findings[1], { source: "review-next", severity: "critical", outcome: "confirmed", round: 1, head: HEAD1, path: "src/cart.ts", line: 12, words: "Retry drops the write: It drops it." });
    assert.equal(data.findings[0].outcome, "raised");
    shownIn(comment.slice(0, comment.indexOf("<!-- sdd-data")), data);
  });

  test("Review (the default): exit 3 with the preview and no write; --confirm <hash> posts the previewed text byte for byte", async () => {
    const c = checkout();
    merged(c, [{ id: "F1", source: "review" }]);
    await race(c, noteArgs());
    const gh = { ...NO_WAVE, [SEARCH(anonKey)]: { stdout: "" }, ...FRESH };
    const r = await race(c, ["file", PR], gh);
    assert.equal(r.code, 3, r.stderr);
    assert.deepEqual(writes(r), []);
    assert.ok(r.stdout.startsWith(`title: Race records: ${anonKey}\n<!-- spp-race/1 -->\n`));
    const hash = /^confirm: ([0-9a-f]{12})$/.exec(lastLine(r.stdout))![1];
    const shownComment = r.stdout.slice(r.stdout.indexOf("<!-- spp-race-record -->"), r.stdout.lastIndexOf("confirm: "));
    const ok = await race(c, ["file", PR, "--confirm", hash], gh);
    assert.equal(ok.code, 0, ok.stderr);
    assert.equal(recordOf(ok), shownComment);
    assert.match(shownComment, /Submission mode Review/);
  });

  test("a round with no findings and no cost flags shows its verdicts and says the cost was not recorded", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    await race(c, noteArgs());
    const r = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    const data = readTrailer(comment) as Record<string, any>;
    assert.deepEqual(data.findings, []);
    assert.deepEqual(data.reviews.review, { verdicts: ["spec=pass,quality=fail"], tokens: null, minutes: null });
    assert.deepEqual(data.reviews["review-next"], { verdicts: ["spec=pass,quality=pass"], tokens: null, minutes: null });
    assert.match(comment, /\| review \| not recorded \| not recorded \|/);
    assert.match(comment, /\| review-next \| 1 \| spec=pass,quality=pass \|/);
  });

  test("Full Detail: a finding's @name and #12 reach the text only inside code spans, so GitHub mentions and links nothing", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    merged(c, [
      { id: "F1", source: "review", file: "node_modules/@types/node/x.ts", title: "Mark it @internal", body: "Like #12 and @param, see `x` there." },
      { id: "F2", source: "review", title: "`tick` first", body: "Ends with a tick `" },
    ]);
    await race(c, noteArgs());
    const r = await race(c, ["file", PR], AUTO_NEW("acme/app"));
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    const data = readTrailer(comment) as Record<string, any>;
    assert.equal(data.findings[0].words, "Mark it @internal: Like #12 and @param, see `x` there.");
    assert.equal(data.findings[0].path, "node_modules/@types/node/x.ts");
    const text = comment.slice(0, comment.indexOf("<!-- sdd-data"));
    shownIn(text, data);
    // A code span opens and closes on equal backtick runs; what is left outside every span must hold no @name or #N.
    const outside = text.replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, "");
    assert.doesNotMatch(outside, /@\w|#\d/, outside);
    assert.match(text, /``Mark it @internal: Like #12 and @param, see `x` there\.``/);
    assert.match(text, /`` `tick` first: Ends with a tick ` ``/);
  });

  test("Full Detail: a fenced block in a finding's body leaves words and text with the title and prose only", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    merged(c, [{ id: "F1", source: "review", body: "Before the block.\n```ts\nconst secretLine = 1;\n```\nAfter   the\nblock." }]);
    await race(c, noteArgs());
    const r = await race(c, ["file", PR], AUTO_NEW("acme/app"));
    assert.equal(r.code, 0, r.stderr);
    const comment = recordOf(r);
    assert.equal((readTrailer(comment) as Record<string, any>).findings[0].words, "Total ignores the coupon: Before the block. After the block.");
    assert.doesNotMatch(comment, /secretLine|```/);
  });

  test("Auto with the checkout's repo private and the pull request's public falls back to the preview, with the line on stderr", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    const pr = "https://github.com/acme/api/pull/5";
    await race(c, noteArgs({ "--pr": pr }));
    const r = await race(c, ["file", pr], {
      [RAW("acme/api", "CLAUDE.md")]: { stdout: ROUTING("Anonymous") },
      [PRIVATE("acme/app")]: { stdout: { isPrivate: true } },
      [PRIVATE("acme/api")]: { stdout: { isPrivate: false } },
      ...NO_WAVE,
      [SEARCH(repoKey("acme/api", SECRET))]: { stdout: "" },
      ...FRESH,
    });
    assert.equal(r.code, 3, r.stderr);
    assert.match(r.stderr, /spp race file: Submission mode Auto falls back to Review: acme\/app is private/);
    assert.deepEqual(writes(r), []);
  });

  test("Auto with the pull request's repo private falls back to the preview, with the line on stderr", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    const pr = "https://github.com/acme/secret/pull/5";
    await race(c, noteArgs({ "--pr": pr }));
    const r = await race(c, ["file", pr], {
      [RAW("acme/secret", "CLAUDE.md")]: { stdout: ROUTING("Anonymous") },
      ...PUBLIC,
      [PRIVATE("acme/secret")]: { stdout: { isPrivate: true } },
      ...NO_WAVE,
      [SEARCH(repoKey("acme/secret", SECRET))]: { stdout: "" },
    });
    assert.equal(r.code, 3, r.stderr);
    assert.match(r.stderr, /spp race file: Submission mode Auto falls back to Review: acme\/secret is private/);
    assert.deepEqual(writes(r), []);
  });

  test("a Full Detail checkout filing a pull request of an Anonymous repo builds the Anonymous record", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    merged(c, [{ id: "F1", source: "review" }]);
    const pr = "https://github.com/acme/api/pull/5";
    await race(c, noteArgs({ "--pr": pr }));
    const key = repoKey("acme/api", SECRET);
    const r = await race(c, ["file", pr], {
      [RAW("acme/api", "CLAUDE.md")]: { stdout: ROUTING("Anonymous") },
      ...PUBLIC,
      [PRIVATE("acme/api")]: { stdout: { isPrivate: false } },
      ...NO_WAVE,
      [SEARCH(key)]: { stdout: "" },
      ...FRESH,
    });
    assert.equal(r.code, 0, r.stderr);
    const data = readTrailer(recordOf(r)) as Record<string, any>;
    assert.equal(data.mode, "Anonymous");
    assert.equal(data.repo, undefined);
    assert.deepEqual(Object.keys(data.findings[0]), ["source", "severity", "outcome", "round"]);
  });

  test("filing one pull request twice PATCHes the person's own comment; a second pull request POSTs a second one on the same issue", async () => {
    const c = checkout();
    setAuto(c);
    await threeNotes(c);
    const first = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(first.code, 0, first.stderr);
    const comment = recordOf(first);
    const existing = {
      ...PUBLIC,
      ...NO_WAVE,
      ...ME,
      [VIEW(900)]: { stdout: JSON.stringify(["open", "me", "NONE"]) + "\n" },
      [COMMENTS(900)]: { stdout: JSON.stringify([55, comment, "me"]) + "\n" },
      [`api -X PATCH repos/${FEEDBACK}/issues/comments/55 *`]: { stdout: `${ISSUE}#issuecomment-55\n` },
      ...POSTED(900, 56),
    };
    const again = await race(c, ["file", PR], existing);
    assert.equal(again.code, 0, again.stderr);
    assert.deepEqual(writes(again).map((w) => w.argv.slice(0, 4)), [["api", "-X", "PATCH", `repos/${FEEDBACK}/issues/comments/55`]]);
    assert.equal(lastLine(again.stdout), `filed ${PR} ${ISSUE}#issuecomment-55 existing`);
    const second = await race(c, ["file", PR2], existing);
    assert.equal(second.code, 0, second.stderr);
    assert.deepEqual(writes(second).map((w) => w.argv.slice(0, 4)), [["api", "-X", "POST", `repos/${FEEDBACK}/issues/900/comments`]]);
  });

  test("with no remembered issue, the search's unlabelled issue of the gh user gets the record and a stranger's is passed over", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    await race(c, noteArgs());
    const body = `<!-- spp-race/1 -->\nx\n${encodeTrailer({ race: anonKey })}\n`;
    const hit = (n: number, login: string) => JSON.stringify([n, `https://github.com/${FEEDBACK}/issues/${n}`, body, login, "NONE"]);
    const r = await race(c, ["file", PR], {
      ...PUBLIC,
      ...NO_WAVE,
      ...ME,
      [SEARCH(anonKey)]: { stdout: [hit(801, "stranger"), hit(802, "me")].join("\n") + "\n" },
      [COMMENTS(802)]: { stdout: "" },
      ...POSTED(802, 9),
    });
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(writes(r).map((w) => w.argv.slice(0, 4)), [["api", "-X", "POST", `repos/${FEEDBACK}/issues/802/comments`]]);
    assert.match(lastLine(r.stdout), / existing$/);
  });

  test("when the create with the label fails, the issue is created with no label and the record is filed", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    await race(c, noteArgs());
    // The first prefix that matches answers, so the labelled create's failure is listed before the plain create.
    const labelled = `issue create -R ${FEEDBACK} --title Race records: ${anonKey} --label review-race *`;
    const r = await race(c, ["file", PR], { [labelled]: { code: 1, stderr: "no permission to label" }, ...AUTO_NEW(anonKey) });
    assert.equal(r.code, 0, r.stderr);
    const creates = writes(r).filter((w) => w.argv[0] === "issue");
    assert.equal(creates.length, 2);
    assert.ok(creates[0].argv.includes("--label"));
    assert.ok(!creates[1].argv.includes("--label"));
    assert.match(lastLine(r.stdout), / created$/);
  });

  test("--confirm with a hash from before a later round was noted previews again, exit 3, no write", async () => {
    const c = checkout();
    merged(c, []);
    await race(c, noteArgs());
    const gh = { ...NO_WAVE, [SEARCH(anonKey)]: { stdout: "" }, ...FRESH };
    const hash = /confirm: ([0-9a-f]{12})/.exec((await race(c, ["file", PR], gh)).stdout)![1];
    await race(c, noteArgs({ "--round": "2" }));
    const r = await race(c, ["file", PR, "--confirm", hash], gh);
    assert.equal(r.code, 3, r.stderr);
    assert.deepEqual(writes(r), []);
    assert.notEqual(/confirm: ([0-9a-f]{12})/.exec(r.stdout)![1], hash);
  });

  for (const [name, mode, opts, branch, reason] of [
    ["CI", "Anonymous", { ci: "true" }, undefined, "not filed: CI"],
    ["not Attended", "Anonymous", { attended: false }, undefined, "not filed: not an Attended session"],
    ["a worker's checkout", "Anonymous", {}, "sdd/7-x", "not filed: a worker never files"],
    ["Off", "Off", {}, undefined, "Self-improvement mode is Off (or unset): nothing may be filed"],
  ] as const) {
    test(`file under ${name} exits 1 with one reason line and no gh write`, async () => {
      const c = checkout(mode, branch);
      const r = await race(c, ["file", PR], { ...AUTO_NEW(anonKey) }, opts);
      assert.equal(r.code, 1);
      assert.equal(r.stderr, `spp race file: ${reason}\n`);
      assert.deepEqual(writes(r), []);
    });
  }

  test("Full Detail with an AWS access key in a finding's body exits 2 with a redacted rule 0 line and no write", async () => {
    const c = checkout("Full Detail");
    setAuto(c);
    merged(c, [{ id: "F1", source: "review", body: "The key AKIAIOSFODNN7EXAMPLE is committed." }]);
    await race(c, noteArgs());
    const r = await race(c, ["file", PR], AUTO_NEW("acme/app"));
    assert.equal(r.code, 2, r.stderr);
    assert.match(r.stdout, /^rule 0 Secrets \(aws-access-token\), line \d+: .*\[REDACTED\]/m);
    assert.doesNotMatch(r.stdout, /AKIAIOSFODNN7EXAMPLE/);
    assert.deepEqual(writes(r), []);
  });

  test("file with no note exits 1 with a reason; file with no argument and spp race nonsense print the usage", async () => {
    const c = checkout();
    const none = await race(c, ["file", PR], AUTO_NEW(anonKey));
    assert.equal(none.code, 1);
    assert.equal(none.stderr, `spp race file: no race noted for ${PR}\n`);
    for (const args of [["file"], ["nonsense"]]) {
      const r = await race(c, args);
      assert.equal(r.code, 1);
      assert.match(r.stderr, /usage: spp race note/);
    }
  });

  test("the comment POST failing after the issue was created exits 1, and a second run posts on that issue without creating another", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    await race(c, noteArgs());
    const failing = { ...AUTO_NEW(anonKey), [`api -X POST repos/${FEEDBACK}/issues/900/comments *`]: { code: 1, stderr: "HTTP 502" } };
    const r = await race(c, ["file", PR], failing);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /^spp race file: /);
    const again = await race(c, ["file", PR], { ...PUBLIC, ...NO_WAVE, ...ME, [VIEW(900)]: { stdout: JSON.stringify(["open", "me", "NONE"]) + "\n" }, [COMMENTS(900)]: { stdout: "" }, ...POSTED(900, 2) });
    assert.equal(again.code, 0, again.stderr);
    assert.deepEqual(writes(again).map((w) => w.argv.slice(0, 4)), [["api", "-X", "POST", `repos/${FEEDBACK}/issues/900/comments`]]);
  });
});

// #569 F5: an outcome set after a filing makes the Race record pending again, and the next filing carries it.
describe("wave outcomes --set after a filing", () => {
  const WAVE_READ = "api repos/{owner}/{repo}/issues/12/comments --paginate --jq .[] | [.id, .body, .user.login, .author_association] | @json";
  const waveComment = (findings: unknown[]) => `<!-- sdd-wave -->\nx\n${encodeTrailer({ waves: [], panel: [], outcomes: [{ gate: "slice", pr: PR, round: 1, findings }] })}\n`;
  const setArgs = (item: string) => ["12", "outcomes", "--gate", "slice", "--pr", PR, "--round", "1", "--set", item];
  const setOn = (c: Checkout, findings: unknown[], item: string) =>
    race(c, setArgs(item), { [WAVE_READ]: { stdout: JSON.stringify([5, waveComment(findings), "lead", "MEMBER"]) + "\n" } }, {}, "wave");

  test("--set F1=dismissed on a raced entry after the filing makes the record pending, and filing again carries dismissed", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, [{ id: "F1", source: "review" }]);
    assert.equal((await race(c, noteArgs())).code, 0);
    assert.equal((await race(c, ["file", PR], AUTO_NEW(anonKey))).code, 0);
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), []);

    const set = await setOn(c, [{ id: "F1", severity: "important", title: "t", outcome: "raised", source: "review", file: "src/cart.ts", line: 10 }], "F1=dismissed");
    assert.equal(set.code, 0, set.stderr);
    use(c);
    assert.deepEqual(pendingRaces("acme/app").map((p) => p.pr), [PR]);

    const wave = bodyOf(writes(set)[0]); // the wave comment as --set wrote it
    const again = await race(c, ["file", PR], { ...PUBLIC, [WAVE]: { stdout: JSON.stringify([5, wave, "lead", "MEMBER"]) + "\n" }, ...ME, [VIEW(900)]: { stdout: JSON.stringify(["open", "me", "NONE"]) + "\n" }, [COMMENTS(900)]: { stdout: "" }, ...POSTED(900, 2) });
    assert.equal(again.code, 0, again.stderr);
    assert.deepEqual((readTrailer(recordOf(again)) as { findings: { outcome: string }[] }).findings.map((f) => f.outcome), ["dismissed"]);
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), []);
  });

  test("--set on an unraced entry, or one that changes no outcome, leaves the filed record filed", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, [{ id: "F1", source: "review" }]);
    await race(c, noteArgs());
    await race(c, ["file", PR], AUTO_NEW(anonKey));
    for (const [findings, item] of [
      [[{ id: "F1", severity: "important", title: "t", outcome: "confirmed" }], "F1=dismissed"],
      [[{ id: "F1", severity: "important", title: "t", outcome: "dismissed", source: "review", file: "a.ts", line: 1 }], "F1=dismissed"],
    ] as const) {
      const r = await setOn(c, [...findings], item);
      assert.equal(r.code, 0, r.stderr);
      use(c);
      assert.deepEqual(pendingRaces("acme/app"), [], JSON.stringify(findings));
    }
  });
});

describe("pendingRaces and skipRace", () => {
  test("a filed pull request leaves the list, a later note brings it back, and a skipped one stays gone", async () => {
    const c = checkout();
    setAuto(c);
    merged(c, []);
    await race(c, noteArgs());
    assert.equal((await race(c, ["file", PR], AUTO_NEW(anonKey))).code, 0);
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), []);
    await race(c, noteArgs({ "--round": "2" }));
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), [{ pr: PR, gate: "slice", epic: EPIC }]);
    assert.equal(skipRace("acme/app", PR), true);
    await race(c, noteArgs({ "--round": "3" }));
    use(c);
    assert.deepEqual(pendingRaces("acme/app"), []);
    assert.equal(skipRace("acme/app", PR2), false);
  });
});

describe("spp race pending and spp race skip", () => {
  test("pending lists each pending record in the order of its first note, with no gh call; none pending prints nothing", async () => {
    const c = checkout();
    merged(c, []);
    await race(c, noteArgs());
    await race(c, noteArgs({ "--pr": PR2, "--gate": "main" }));
    const r = await race(c, ["pending"]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, "https://github.com/acme/app/pull/31 slice https://github.com/acme/app/issues/12\nhttps://github.com/acme/app/pull/32 main https://github.com/acme/app/issues/12\n");
    assert.deepEqual(writes(r), []);
    const none = await race(checkout(), ["pending"]);
    assert.equal(none.code, 0, none.stderr);
    assert.equal(none.stdout, "");
  });

  test("skip drops the record for good: a later round brings it back to neither pending nor the checkpoint", async () => {
    const c = checkout();
    merged(c, []);
    await race(c, noteArgs());
    const r = await race(c, ["skip", PR]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, "skipped https://github.com/acme/app/pull/31\n");
    assert.deepEqual(writes(r), []);
    await race(c, noteArgs({ "--round": "2" }));
    assert.equal((await race(c, ["pending"])).stdout, "");
    const checkpoint = await race(c, ["checkpoint"], {}, {}, "feedback");
    assert.equal(checkpoint.code, 0, checkpoint.stderr);
    assert.equal(checkpoint.stdout, "");
  });

  test("skip with no note, skip with no argument and pending with an extra argument exit 1", async () => {
    const c = checkout();
    const cases: [string[], RegExp][] = [
      [["skip", "https://github.com/acme/app/pull/99"], /^spp race skip: no Race record noted for https:\/\/github\.com\/acme\/app\/pull\/99\n$/],
      [["skip"], /usage: spp race note/],
      [["pending", "extra"], /usage: spp race note/],
    ];
    for (const [args, stderr] of cases) {
      const r = await race(c, args);
      assert.equal(r.code, 1, args.join(" "));
      assert.match(r.stderr, stderr);
    }
  });
});

test("spp race --help prints every form", async () => {
  const c = checkout();
  const r = await race(c, ["--help"]);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /spp race note <epic>/);
  assert.match(r.stdout, /spp race file <pull request URL>/);
  assert.match(r.stdout, /spp race pending\n/);
  assert.match(r.stdout, /spp race skip <pull request URL>\n/);
});

describe("spp race totals", () => {
  const SEARCH_ALL = `api --paginate -X GET search/issues -f q="Race records: " in:title repo:${FEEDBACK} is:issue --jq .items[] | [.number, .title, .body] | @json`;
  const ALL_COMMENTS = (n: number) => `api repos/${FEEDBACK}/issues/${n}/comments --paginate --jq .[] | [.body, .user.login, .author_association, .updated_at] | @json`;
  const ISSUE_BODY = `${RACE_ISSUE_MARKER}\nRace records of one repo.\n`;
  type Rev = { tokens: number | null; minutes: number | null };
  let keys = 0;
  const rec = (gate: string, review: Rev, next: Rev, findings: [string, string][]) => ({
    record: 1,
    key: `k${++keys}`,
    version: "2.0.0",
    gate,
    mode: "Anonymous",
    auto: false,
    reviews: { review: { verdicts: [], ...review }, "review-next": { verdicts: [], ...next } },
    findings: findings.map(([source, outcome]) => ({ source, severity: "important", outcome, round: 1 })),
  });
  const comment = (data: Record<string, unknown>) => `${RACE_MARKER}\nreadable text\n\n${encodeTrailer(data)}\n`;
  // Comments as the jq prints them, each by a MEMBER unless given as [body, login, association, updated_at].
  const lines = (...rows: (string | [string, string, string, string])[]) =>
    rows.map((b) => JSON.stringify(typeof b === "string" ? [b, "lead", "MEMBER", "2026-01-01T00:00:00Z"] : b)).join("\n") + "\n";
  const issues = (...rows: [number, string, string][]) => ({ [SEARCH_ALL]: { stdout: rows.map((r) => JSON.stringify(r)).join("\n") + "\n" } });

  const slice1 = rec("slice", { tokens: 100, minutes: 1.5 }, { tokens: 40, minutes: 0.5 }, [["review", "fixed"], ["review", "dismissed"], ["review-next", "fixed"], ["review-next", "refuted"]]);
  const slice2 = rec("slice", { tokens: null, minutes: null }, { tokens: 60, minutes: 2 }, [["both", "fixed"], ["review-next", "fixed"], ["review-next", "confirmed"], ["review", "raised"]]);
  const main1 = rec("main", { tokens: 900, minutes: 31 }, { tokens: 150, minutes: 4.25 }, [["review", "fixed"], ["review-next", "dismissed"]]);
  const HAPPY = {
    ...issues([900, "Race records: abc", ISSUE_BODY], [901, "Race records: acme/app", ISSUE_BODY]),
    [ALL_COMMENTS(900)]: { stdout: lines(comment(slice1), comment(slice2)) },
    [ALL_COMMENTS(901)]: { stdout: lines(comment(main1)) },
  };
  const COLUMNS =
    "Fixed: the author fixed the finding. False alarms: refuted by a verifier or dismissed by a person. Each finding counts for the review that raised it, and review has no verifier, so its false alarms are dismissals alone.\n";
  // A review's two lines, the trusted authors' sums then everyone's, the same text unless `everyone` differs.
  const both = (review: string, trusted: string, everyone = trusted) => [`  ${review}: ${trusted} (trusted authors)`, `  ${review}: ${everyone} (everyone)`];
  const HAPPY_OUT =
    [
      "Slice gate: 2 Race records, 2 from trusted authors",
      ...both("review", "fixed 2, false alarms 1, cost 100 tokens (1 not recorded), 1.5 minutes (1 not recorded)"),
      ...both("review-next", "fixed 2, false alarms 1, cost 100 tokens, 2.5 minutes"),
      "Main gate: 1 Race record, 1 from trusted authors",
      ...both("review", "fixed 1, false alarms 0, cost 900 tokens, 31.0 minutes"),
      ...both("review-next", "fixed 0, false alarms 1, cost 150 tokens, 4.3 minutes"),
      "",
    ].join("\n") + COLUMNS;
  const SLICE1_ONLY = ["Slice gate: 1 Race record, 1 from trusted authors", ...both("review", "fixed 1, false alarms 1, cost 100 tokens, 1.5 minutes")].join("\n") + "\n";

  test("it sums every Race record per gate and review, with no gh write, and says what each column holds", async () => {
    const r = await race(checkout(), ["totals"], HAPPY);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, HAPPY_OUT);
    assert.equal(r.stderr, "");
    assert.deepEqual(writes(r), []);
  });

  test("with no Race records both gates print zeros", async () => {
    const r = await race(checkout(), ["totals"], issues());
    assert.equal(r.code, 0, r.stderr);
    const zero = "fixed 0, false alarms 0, cost 0 tokens, 0.0 minutes";
    const gate = (name: string) => [`${name} gate: 0 Race records, 0 from trusted authors`, ...both("review", zero), ...both("review-next", zero)].join("\n") + "\n";
    assert.equal(r.stdout, gate("Slice") + gate("Main") + COLUMNS);
  });

  test("an issue without the body marker and a remark are passed over; unreadable records are skipped and counted", async () => {
    const gh = {
      ...issues([800, "Race records: acme/app", "no marker here\n"], [900, "Race records: abc", ISSUE_BODY]),
      [ALL_COMMENTS(800)]: { stdout: lines(comment(main1)) },
      [ALL_COMMENTS(900)]: { stdout: lines(comment(slice1), "a person's remark", `${RACE_MARKER}\nno trailer\n`) },
    };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "spp race totals: skipped 1 unreadable Race records\n");
    assert.ok(r.stdout.startsWith(SLICE1_ONLY), r.stdout);
    assert.match(r.stdout, /Main gate: 0 Race records, 0 from trusted authors\n/);
  });

  test("a record whose fields have the wrong types is unreadable and never blocks or corrupts the totals", async () => {
    const withReview = (over: Record<string, unknown>) => ({ ...slice1, reviews: { ...slice1.reviews, review: { verdicts: [], tokens: 1, minutes: 1, ...over } } });
    const bad = [{ ...slice1, findings: [null] }, { ...slice1, reviews: { ...slice1.reviews, review: {} } }, withReview({ minutes: "2" }), withReview({ tokens: "7" })];
    const gh = { ...issues([900, "Race records: abc", ISSUE_BODY]), [ALL_COMMENTS(900)]: { stdout: lines(comment(slice1), ...bad.map(comment)) } };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "spp race totals: skipped 4 unreadable Race records\n");
    assert.ok(r.stdout.startsWith(SLICE1_ONLY), r.stdout);
  });

  test("a record of format 2 and one of gate panel are skipped as unreadable, and the sums hold the readable record alone", async () => {
    const gh = { ...issues([900, "Race records: abc", ISSUE_BODY]), [ALL_COMMENTS(900)]: { stdout: lines(comment(slice1), comment({ ...slice1, record: 2 }), comment({ ...slice1, gate: "panel" })) } };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "spp race totals: skipped 2 unreadable Race records\n");
    assert.ok(r.stdout.startsWith(SLICE1_ONLY), r.stdout);
    assert.match(r.stdout, /Main gate: 0 Race records, 0 from trusted authors\n/);
  });

  test("two records with no string key from one author are both summed", async () => {
    const { key: _, ...keyless } = slice1;
    const gh = { ...issues([900, "Race records: abc", ISSUE_BODY]), [ALL_COMMENTS(900)]: { stdout: lines(comment(keyless), comment(keyless)) } };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    const expected = ["Slice gate: 2 Race records, 2 from trusted authors", ...both("review", "fixed 2, false alarms 2, cost 200 tokens, 3.0 minutes")].join("\n") + "\n";
    assert.ok(r.stdout.startsWith(expected), r.stdout);
  });

  test("it prints the same totals under Self-improvement mode Off and with CI set, and holds no rate or verdict", async () => {
    const r = await race(checkout("Off"), ["totals"], HAPPY, { ci: "true", attended: false });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, HAPPY_OUT);
    assert.doesNotMatch(r.stdout, /%|rate|winner|pass|fail/i);
  });

  for (const order of ["newer read first", "older read first"]) {
    test(`one pull request's record filed on two issues by one author counts once, the latest comment winning (${order})`, async () => {
      const stale = { ...slice1, findings: [] };
      const newer = [comment(slice1), "lead", "MEMBER", "2026-03-01T00:00:00Z"] as [string, string, string, string];
      const older = [comment(stale), "lead", "MEMBER", "2026-02-01T00:00:00Z"] as [string, string, string, string];
      const [first, second] = order === "newer read first" ? [newer, older] : [older, newer];
      const gh = {
        ...issues([900, "Race records: abc", ISSUE_BODY], [901, "Race records: acme/app", ISSUE_BODY]),
        [ALL_COMMENTS(900)]: { stdout: lines(first) },
        [ALL_COMMENTS(901)]: { stdout: lines(second, [comment(slice1), "other", "MEMBER", "2026-01-01T00:00:00Z"]) },
      };
      const r = await race(checkout(), ["totals"], gh);
      assert.equal(r.code, 0, r.stderr);
      // lead's two comments with slice1's key are one record (the March one, with its findings); other's is a second.
      const expected = ["Slice gate: 2 Race records, 2 from trusted authors", ...both("review", "fixed 2, false alarms 2, cost 200 tokens, 3.0 minutes")].join("\n") + "\n";
      assert.ok(r.stdout.startsWith(expected), r.stdout);
    });
  }

  test("a shared place counts today's both finding for review and review-next's own finding for review-next", async () => {
    const shared = {
      ...rec("slice", { tokens: 1, minutes: 1 }, { tokens: 1, minutes: 1 }, []),
      findings: [
        { source: "both", severity: "minor", outcome: "raised", round: 1 },
        { source: "review-next", severity: "critical", outcome: "fixed", round: 1 },
        { source: "both", severity: "important", outcome: "dismissed", round: 1 },
        { source: "review-next", severity: "minor", outcome: "refuted", round: 1 },
        { source: "review-next", severity: "important", outcome: "fixed", round: 1 },
      ],
    };
    const gh = { ...issues([900, "Race records: abc", ISSUE_BODY]), [ALL_COMMENTS(900)]: { stdout: lines(comment(shared)) } };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    // review: the dismissed both finding is its false alarm. review-next: two fixed and the refuted one, never review's.
    const expected = [
      "Slice gate: 1 Race record, 1 from trusted authors",
      ...both("review", "fixed 0, false alarms 1, cost 1 tokens, 1.0 minutes"),
      ...both("review-next", "fixed 2, false alarms 1, cost 1 tokens, 1.0 minutes"),
    ].join("\n") + "\n";
    assert.ok(r.stdout.startsWith(expected), r.stdout);
  });

  test("every author's records count, and those by the gh user or an OWNER, MEMBER or COLLABORATOR are also totalled apart", async () => {
    const gh = {
      ...ME,
      ...issues([900, "Race records: abc", ISSUE_BODY]),
      [ALL_COMMENTS(900)]: { stdout: lines(comment(slice1), [comment(main1), "stranger", "NONE", "2026-01-01T00:00:00Z"], [comment(slice2), "me", "NONE", "2026-01-01T00:00:00Z"]) },
    };
    const r = await race(checkout(), ["totals"], gh);
    assert.equal(r.code, 0, r.stderr);
    // slice1 by a MEMBER and slice2 by the gh user are trusted; main1 by a stranger counts only for everyone.
    assert.match(r.stdout, /^Slice gate: 2 Race records, 2 from trusted authors\n/);
    const main = ["Main gate: 1 Race record, 0 from trusted authors", ...both("review", "fixed 0, false alarms 0, cost 0 tokens, 0.0 minutes", "fixed 1, false alarms 0, cost 900 tokens, 31.0 minutes")].join("\n");
    assert.ok(r.stdout.includes(`\n${main}\n`), r.stdout);
  });

  test("a failing gh call exits 1 with one totals line and no stdout", async () => {
    const r = await race(checkout(), ["totals"], { [SEARCH_ALL]: { stderr: "boom", code: 1 } });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /^spp race totals: /);
    assert.equal(r.stdout, "");
  });

  test("an extra argument exits 1 with the usage", async () => {
    const r = await race(checkout(), ["totals", "extra"], {});
    assert.equal(r.code, 1);
    assert.match(r.stderr, /usage: spp race note/);
    assert.equal(r.stdout, "");
  });
});
