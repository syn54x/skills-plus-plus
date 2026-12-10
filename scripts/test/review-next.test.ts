// #551: review-next carries its own copy of the reviewed steps and decides no gate, while review goes back to main's text.
// These read the skill files as they ship, so an edit that couples the two reviews or lets review-next decide a gate fails here.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const next = join(root, "skills", "review-next");
const read = (...parts: string[]) => readFileSync(join(root, ...parts), "utf8");
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
const nextFiles = () => filesUnder(next);
const nextMarkdown = () => nextFiles().filter((f) => f.endsWith(".md"));
const opening = "review-next (experimental): this review decides no gate.";
const moved = [
  "epic-mode-adds-a-quality-verdict",
  "epic-mode-reports-a-redundant-test",
  "epic-mode-rereads-the-combined-fix-diff",
  "epic-mode-verifies-before-a-verdict-fails",
  "lists-a-refuted-finding",
  "sends-each-finding-to-a-verifier",
  "verifier-refutes-a-false-finding",
];

describe("review-next", () => {
  test("is a model-invoked skill named review-next whose description opens Experimental.", () => {
    const skill = read("skills", "review-next", "SKILL.md");
    const front = /^---\n([\s\S]*?)\n---/.exec(skill)?.[1] ?? "";
    assert.match(front, /^name: review-next$/m);
    assert.match(front, /^description: "?Experimental\./m);
    assert.doesNotMatch(front, /disable-model-invocation/);
    assert.doesNotMatch(read("skills", "review-next", "agents", "openai.yaml"), /allow_implicit_invocation/);
  });

  test("keeps every .md file at 8,192 bytes or less", () => {
    for (const f of nextMarkdown()) assert.ok(statSync(f).size <= 8192, `${relative(root, f)} is ${statSync(f).size} bytes`);
  });

  test("links only files inside its own folder, and SKILL.md links RETURN.md", () => {
    for (const f of nextMarkdown()) {
      for (const [, target] of readFileSync(f, "utf8").matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
        if (/^[a-z]+:/.test(target)) continue;
        const path = resolve(dirname(f), target);
        assert.ok(path.startsWith(next + "/"), `${relative(root, f)} links outside the folder: ${target}`);
        assert.ok(existsSync(path), `${relative(root, f)} links a missing file: ${target}`);
      }
    }
    assert.match(read("skills", "review-next", "SKILL.md"), /\]\(RETURN\.md\)/);
  });

  test("never decides a gate, records no outcome, answers no panel and names nothing of review", () => {
    const banned = [/spp verdict/, /spp-verdict/, /spp wave/, /spp:reviewer(?!-next)/, /gh pr review/, /For the panel/, /skills\/review\//, /^## (Spec|Coherence|Quality):/m];
    for (const f of nextFiles()) {
      const text = readFileSync(f, "utf8");
      for (const re of banned) assert.doesNotMatch(text, re, `${relative(root, f)} matches ${re}`);
    }
  });

  test("opens each comment with its experimental line, and RETURN.md gives the return request and reply", () => {
    for (const name of ["SKILL.md", "PONYTAIL.md"]) assert.ok(read("skills", "review-next", name).includes(opening), `${name} lacks the opening line`);
    const ret = read("skills", "review-next", "RETURN.md");
    for (const s of ["Return, do not post.", "Findings:", "Answers:", '"persona": "review-next"']) assert.ok(ret.includes(s), `RETURN.md lacks ${s}`);
  });

  test("has its own agent with the pull request and finding jobs and no Persona job", () => {
    const agent = read("agents", "reviewer-next.md");
    const front = /^---\n([\s\S]*?)\n---/.exec(agent)?.[1] ?? "";
    assert.match(front, /^name: reviewer-next$/m);
    const preloads = [...(/^skills:\n((?:\s+- .+\n?)+)/m.exec(front)?.[1] ?? "").matchAll(/- (\S+)/g)].map((m) => m[1]);
    assert.deepEqual(preloads.sort(), ["spp:codebase-design", "spp:review-next"]);
    assert.ok(agent.includes("**A pull request.**"));
    assert.ok(agent.includes("**A finding.**"));
    assert.ok(!agent.includes("**A Persona.**"));
  });
});

describe("review is back to main's text", () => {
  test("has no VERIFY.md, no VERDICTS.md and no Verify pass", () => {
    const dir = join(root, "skills", "review");
    assert.ok(!existsSync(join(dir, "VERIFY.md")));
    assert.ok(!existsSync(join(dir, "VERDICTS.md")));
    for (const f of filesUnder(dir)) assert.doesNotMatch(readFileSync(f, "utf8"), /Verify pass(?!ed)/, relative(root, f));
  });

  test("building's Main gate merges findings without --verified", () => {
    const calls = [...read("skills", "building", "EPIC.md").matchAll(/spp findings merge[^`\n]*/g)].map((m) => m[0]);
    assert.ok(calls.length > 0);
    for (const c of calls) assert.doesNotMatch(c, /--verified/, c);
  });
});

describe("the review-next eval cases", () => {
  test("moved from review-* to review-next-* and name nothing of review", () => {
    for (const b of moved) {
      assert.ok(existsSync(join(root, "evals", `review-next-${b}`)), `review-next-${b} is missing`);
      assert.ok(!existsSync(join(root, "evals", `review-${b}`)), `review-${b} is still there`);
      for (const f of filesUnder(join(root, "evals", `review-next-${b}`))) {
        const text = readFileSync(f, "utf8");
        for (const re of [/skills\/review\//, /\/spp:review /, /spp:reviewer(?!-next)/]) assert.doesNotMatch(text, re, `${relative(root, f)} matches ${re}`);
      }
    }
  });
});
