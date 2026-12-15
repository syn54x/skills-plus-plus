import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { passDecision } from "../src/attended.ts";
import { notesFile } from "../src/notes-log.ts";
import { CHECKPOINT_STEPS, RACE_CHECKPOINT_STEPS } from "../src/commands/feedback.ts";
import { fingerprint, signalsFile, type Signal } from "../src/signals.ts";
import { runCase } from "./harness.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ROUTING = (mode: string) => `# x\n\n<!-- sdd-routing -->\n- Mode: org\n- Self-improvement mode: ${mode}\n<!-- /sdd-routing -->\n`;
const FP1 = fingerprint("building", "gate", "step-unclear");
const FP2 = fingerprint("implement-issue", "fix round", "fix-round");

type Checkout = { dir: string; state: string; config: string };

// A git checkout on `main` whose origin is acme/app (unless `origin` is false), with a Routing block holding `mode`.
function checkout(mode = "Anonymous", origin = true): Checkout {
  const dir = mkdtempSync(join(tmpdir(), "spp-checkpoint-"));
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
  if (origin) spawnSync("git", ["remote", "add", "origin", "https://github.com/acme/app.git"], { cwd: dir });
  writeFileSync(join(dir, "CLAUDE.md"), ROUTING(mode));
  return { dir, state: mkdtempSync(join(tmpdir(), "spp-state-")), config: mkdtempSync(join(tmpdir(), "spp-config-")) };
}

function signal(c: Checkout, skill: string, step: string, category: Signal["category"]): void {
  const line = { at: "2026-01-01T00:00:00.000Z", repo: "acme/app", category, skill, step, version: "2.3.0", evidence: "e", fingerprint: fingerprint(skill, step, category) };
  const file = signalsFile({ XDG_STATE_HOME: c.state, HOME: c.dir }, "acme/app");
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, JSON.stringify(line) + "\n");
}

// Two Signals of FP1 and one of FP2.
function seeded(mode = "Anonymous"): Checkout {
  const c = checkout(mode);
  signal(c, "building", "gate", "step-unclear");
  signal(c, "building", "gate", "step-unclear");
  signal(c, "implement-issue", "fix round", "fix-round");
  return c;
}

// Runs `spp feedback <args>` in an Attended session with CI unset; `env` overrides or (undefined) deletes variables.
const feedback = (c: Checkout, args: string[], env: Record<string, string | undefined> = {}) => spp("feedback", c, args, env);

// Runs `spp <command> <args>` as `feedback` describes.
async function spp(command: string, c: Checkout, args: string[], env: Record<string, string | undefined> = {}) {
  writeFileSync(join(c.dir, "args"), args.join("\n") + "\n");
  writeFileSync(join(c.dir, "gh.json"), "{}");
  const saved = { ...process.env };
  Object.assign(process.env, { XDG_STATE_HOME: c.state, XDG_CONFIG_HOME: c.config, CLAUDE_CODE_SESSION_ATTENDED: "1" });
  delete process.env.CI;
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await runCase(command, c.dir);
  } finally {
    process.env = saved;
  }
}

const EPIC = "https://github.com/acme/app/issues/12";
const PR31 = "https://github.com/acme/app/pull/31";

// Notes one raced round of `pr` with #555's `spp race note`, which makes its Race record pending.
async function noteRace(c: Checkout, pr = PR31, round = 1): Promise<void> {
  writeFileSync(join(c.dir, "merged.json"), JSON.stringify({ findings: [] }));
  const flags = ["--gate", "slice", "--pr", pr, "--round", String(round), "--head", "abc1234", "--merged", "merged.json"];
  const r = await spp("race", c, ["note", EPIC, ...flags, "--review-verdict", "spec=pass", "--next-verdict", "spec=pass"]);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout, `noted ${pr} round ${round}\n`);
}

const RACE_BLOCK = `spp: 1 Race records pending for acme/app:\nhttps://github.com/acme/app/pull/31 slice https://github.com/acme/app/issues/12\n\n${RACE_CHECKPOINT_STEPS}`;

const silent = (r: { code: number; stdout: string; stderr: string }) => {
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout, "");
};

describe("happy path", () => {
  test("two pending candidates: the header, the pending lines, a blank line and the steps", async () => {
    const c = seeded();
    const pending = await feedback(c, ["pending"]);
    const r = await feedback(c, ["checkpoint"]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, `spp: 2 Skill feedback candidates pending for acme/app:\n${pending.stdout}\n${CHECKPOINT_STEPS}`);
    assert.equal(pending.stdout.split("\n").filter(Boolean).length, 2);
  });

  test("after a skip, only the other candidate is offered", async () => {
    const c = seeded();
    assert.equal((await feedback(c, ["skip", FP1])).code, 0);
    const r = await feedback(c, ["checkpoint"]);
    assert.equal(r.code, 0, r.stderr);
    const [head, line, blank] = r.stdout.split("\n");
    assert.equal(head, "spp: 1 Skill feedback candidates pending for acme/app:");
    assert.equal(line, `${FP2} 1 implement-issue fix round fix-round`);
    assert.equal(blank, "");
  });
});

describe("Race records", () => {
  test("one Race record and no candidate: the race header, its line, a blank line and the race steps", async () => {
    const c = checkout();
    await noteRace(c);
    const r = await feedback(c, ["checkpoint"]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, RACE_BLOCK);
  });

  test("candidates and a Race record: the Skill feedback block, one blank line, then the Race record block", async () => {
    const c = seeded();
    const pending = await feedback(c, ["pending"]);
    await noteRace(c);
    const r = await feedback(c, ["checkpoint"]);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, `spp: 2 Skill feedback candidates pending for acme/app:\n${pending.stdout}\n${CHECKPOINT_STEPS}\n${RACE_BLOCK}`);
  });

  test("with a Race record pending, nothing is printed under CI, unattended, Off or in a worker's checkout", async () => {
    const cases: [string, (c: Checkout) => void, Record<string, string | undefined>][] = [
      ["CI=true", () => {}, { CI: "true" }],
      ["not Attended", () => {}, { CLAUDE_CODE_SESSION_ATTENDED: undefined }],
      ["Off", (c) => writeFileSync(join(c.dir, "CLAUDE.md"), ROUTING("Off")), {}],
      ["sdd/12-add-export", (c) => void spawnSync("git", ["checkout", "-q", "-b", "sdd/12-add-export"], { cwd: c.dir }), {}],
    ];
    for (const [name, after, env] of cases) {
      const c = checkout();
      await noteRace(c);
      after(c);
      const r = await feedback(c, ["checkpoint"], env);
      assert.equal(r.code, 0, `${name}: ${r.stderr}`);
      assert.equal(r.stdout, "", name);
    }
  });
});

describe("edge cases: nothing printed, exit 0", () => {
  test("CI=true", async () => silent(await feedback(seeded(), ["checkpoint"], { CI: "true" })));
  test("CLAUDE_CODE_SESSION_ATTENDED unset", async () => silent(await feedback(seeded(), ["checkpoint"], { CLAUDE_CODE_SESSION_ATTENDED: undefined })));
  test("Self-improvement mode Off", async () => silent(await feedback(seeded("Off"), ["checkpoint"])));
  test("a worker's sdd/ branch", async () => {
    const c = seeded();
    spawnSync("git", ["checkout", "-q", "-b", "sdd/12-add-export"], { cwd: c.dir });
    silent(await feedback(c, ["checkpoint"]));
  });
  test("a desktop driver's sdd-<N> branch (F21: the one worker check)", async () => {
    const c = seeded();
    spawnSync("git", ["checkout", "-q", "-b", "sdd-12"], { cwd: c.dir });
    silent(await feedback(c, ["checkpoint"]));
  });
  test("an empty Signal log", async () => silent(await feedback(checkout(), ["checkpoint"])));
  // R2-F19: the gate ran first, so a worker's checkpoint asked gh for its issue (and acted on the answer) for nothing.
  test("a worker returns before the gate: its passed decision is never checked against gh", async () => {
    const c = seeded();
    spawnSync("git", ["checkout", "-q", "-b", "sdd/12-add-export"], { cwd: c.dir });
    const env = { XDG_STATE_HOME: c.state, HOME: c.dir };
    passDecision(env, "acme/app", 12, true);
    writeFileSync(join(c.dir, "args"), "checkpoint\n");
    const saved = { ...process.env };
    Object.assign(process.env, { XDG_STATE_HOME: c.state, XDG_CONFIG_HOME: c.config, CLAUDE_CODE_SESSION_ATTENDED: "1" });
    delete process.env.CI;
    // A closed issue makes the gate delete the decision, so the file is left only when gh is never asked.
    writeFileSync(join(c.dir, "gh.json"), JSON.stringify({ "issue view 12 -R acme/app --json state": { stdout: { state: "CLOSED" } } }));
    try {
      silent(await runCase("feedback", c.dir));
    } finally {
      process.env = saved;
    }
    assert.ok(existsSync(`${notesFile(env, "acme/app").replace(/\.jsonl$/, ".attended")}/12`));
  });
});

describe("error paths", () => {
  test("no origin remote: one line on stderr, still exit 0", async () => {
    const r = await feedback(checkout("Anonymous", false), ["checkpoint"]);
    silent(r);
    const lines = r.stderr.split("\n").filter(Boolean);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^spp feedback checkpoint: /);
  });

  test("an extra argument is a usage error", async () => {
    const r = await feedback(seeded(), ["checkpoint", "extra"]);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /usage: spp feedback/);
    assert.match(r.stderr, /spp feedback checkpoint\n/);
  });
});

describe("integration", () => {
  test("hooks.json runs the checkpoint on SessionStart startup only", () => {
    const hooks = JSON.parse(readFileSync(join(root, "hooks", "hooks.json"), "utf8")) as { hooks: Record<string, { matcher?: string; hooks: { command: string }[] }[]> };
    const groups = hooks.hooks.SessionStart;
    assert.equal(groups.length, 1);
    assert.equal(groups[0].matcher, "startup");
    assert.deepEqual(groups[0].hooks.map((h) => h.command), ['"${CLAUDE_PLUGIN_ROOT}/bin/spp" feedback checkpoint']);
  });
});
