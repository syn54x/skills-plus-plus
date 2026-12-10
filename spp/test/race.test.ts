import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { repoKey } from "../src/feedback-file.ts";
import { readTrailer } from "../src/markers.ts";
import { pendingRaces, skipRace } from "../src/race.ts";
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

// Runs `spp race <args>` in the checkout with `gh` answering from `gh`, Attended unless `attended` is false.
async function race(c: Checkout, args: string[], gh: Record<string, unknown> = {}, opts: { ci?: string; attended?: boolean } = {}) {
  writeFileSync(join(c.dir, "args"), args.join("\n") + "\n");
  writeFileSync(join(c.dir, "gh.json"), JSON.stringify(gh));
  use(c);
  if (opts.attended ?? true) process.env.CLAUDE_CODE_SESSION_ATTENDED = "1";
  else delete process.env.CLAUDE_CODE_SESSION_ATTENDED;
  if (opts.ci === undefined) delete process.env.CI;
  else process.env.CI = opts.ci;
  try {
    return await runCase("race", c.dir);
  } finally {
    delete process.env.CI;
    delete process.env.CLAUDE_CODE_SESSION_ATTENDED;
  }
}

type Finding = { id: string; source: string; severity?: string; file?: string; line?: number; title?: string; body?: string; verify?: { answer: string; evidence: string } };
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
