// ADR 0015: harden teaches the Assumptions section from the examples in its ASSUMPTIONS.md, and spp lint ticket
// judges the section harden writes. These keep the two from drifting apart: each example must pass the lint.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { lintTicket } from "../../spp/src/ticket.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const reference = readFileSync(join(root, "skills", "harden", "ASSUMPTIONS.md"), "utf8");
const hardened = JSON.parse(readFileSync(join(root, "spp", "test", "fixtures", "lint", "hardened", "gh.json"), "utf8"))[
  "issue view 12 --json body,labels"
].stdout;
const labels = (hardened.labels as { name: string }[]).map((l) => l.name);
// A contract that passes the lint, with `section` as its Assumptions section, which the lint then requires.
const contract = (section: string) => `${hardened.body}\n${section}\n`;

describe("harden's Assumptions examples pass the ticket lint", () => {
  test("the fenced example whose first line is ## Assumptions", () => {
    const block = [...reference.matchAll(/^```[^\n]*\n(## Assumptions\n[\s\S]*?)^```/gm)].map((m) => m[1]);
    assert.equal(block.length, 1, "expected one fenced example opening with ## Assumptions");
    assert.match(block[0], /^\s+Evidence: read\b/m);
    assert.deepEqual(lintTicket(contract(block[0]), labels, true), []);
  });

  test("the Assumptions: none, because example line", () => {
    const line = /^\s*(Assumptions: none, because .+)$/m.exec(reference)?.[1].replace(/`/g, "");
    assert.ok(line, "no Assumptions: none, because example line");
    assert.doesNotMatch(line, /<reason>/);
    assert.deepEqual(lintTicket(contract(`## Assumptions\n\n${line}`), labels, true), []);
  });
});

// Review of #512: an example that copies an eval case's answer lets the plugin arm pass by quoting the skill, so the
// case stops showing that harden applies the rule to an issue it has not seen. Each pattern is one case's answer.
test("harden's skill text quotes no harden eval case's answer", () => {
  const text = reference + readFileSync(join(root, "skills", "harden", "SKILL.md"), "utf8");
  for (const answer of [/stored once/i, /imports? started at once/i, /status before (every|each) step/i]) {
    assert.doesNotMatch(text, answer);
  }
});
