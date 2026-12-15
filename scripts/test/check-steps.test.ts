import assert from "node:assert/strict";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { repoRoot, run } from "./fixtures/tree.ts";

// A copy of the repo's skills/, with `edit` applied to the copy before the check runs there.
function skills(edit: (root: string) => void = () => {}): ReturnType<typeof run> {
  const root = mkdtempSync(join(tmpdir(), "spp-steps-"));
  cpSync(join(repoRoot, "skills"), join(root, "skills"), { recursive: true });
  edit(root);
  return run("check-steps.ts", root);
}

// Replaces one heading line of a skill file in the copy.
const rename = (file: string, from: string, to: string) => (root: string) => {
  const path = join(root, file);
  const text = readFileSync(path, "utf8");
  assert.ok(text.split("\n").includes(from), `${file} has the line ${from}`);
  writeFileSync(path, text.replace(`\n${from}\n`, `\n${to}\n`).replace(new RegExp(`^${from}\n`), `${to}\n`));
};
const append = (file: string, ...lines: string[]) => (root: string) => appendFileSync(join(root, file), lines.map((l) => `\n${l}`).join("") + "\n");
const lines = (stderr: string) => stderr.trim().split("\n");

test("the repo and an unedited copy of skills/ pass and print nothing", () => {
  for (const result of [run("check-steps.ts", repoRoot), skills()]) {
    assert.equal(result.stderr, "");
    assert.equal(result.status, 0);
  }
});

test("a renumbered heading and quoted placeholders and listed makers pass", () => {
  const result = skills((root) => {
    rename("skills/building/ONE-OFF.md", "## 4. Hand over", "## 9. Hand over")(root);
    append(
      "skills/feedback/SKILL.md",
      '--by "<skill>"',
      "--by '<skill> <step>'",
      '--by "spp"',
      '--by "implement-issue fix round"',
      "--by 'building gate'",
    )(root);
  });
  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
});

test("a renamed heading fails once, naming the skill, the Step and the heading", () => {
  const cases: [() => ReturnType<typeof run>, string][] = [
    [() => skills(rename("skills/building/RACE.md", "# A raced gate", "# A raced gate, renamed")), 'building race: no heading "A raced gate"'],
    [
      () => skills(rename("skills/triaging/SKILL.md", "### `ready-for-agent`", "### ready-for-agent")),
      'triaging re-pin: no heading "`ready-for-agent`"',
    ],
    [() => skills(rename("skills/implement-issue/FIX-ROUND.md", "# Fix round", "# Fix rounds")), 'implement-issue fix round: no heading "Fix round"'],
  ];
  for (const [go, want] of cases) {
    const result = go();
    assert.equal(result.status, 1);
    const out = lines(result.stderr);
    assert.equal(out.length, 1);
    assert.ok(out[0].startsWith("spp/src/steps.ts: "), out[0]);
    assert.ok(out[0].includes(want), out[0]);
  }
});

test("a --by value the list refuses fails once, with the file, the line and the value", () => {
  for (const value of ['"building panel-fix-4"', '"bulding gate"', "'harden 3'"]) {
    const before = readFileSync(join(repoRoot, "skills/harden/SKILL.md"), "utf8").split("\n").length;
    const result = skills(append("skills/harden/SKILL.md", `--by ${value}`));
    assert.equal(result.status, 1);
    const out = lines(result.stderr);
    assert.equal(out.length, 1);
    assert.ok(out[0].startsWith(`skills/harden/SKILL.md:${before + 1}: `), out[0]);
    assert.ok(out[0].includes(value.slice(1, -1)), out[0]);
  }
});

test("a skill folder with no key, and a key with no folder, each fail once", () => {
  const added = skills((root) => {
    mkdirSync(join(root, "skills/zeta"));
    writeFileSync(join(root, "skills/zeta/SKILL.md"), "# zeta\n");
  });
  assert.equal(added.status, 1);
  assert.deepEqual(lines(added.stderr), ["spp/src/steps.ts: no key for skill zeta"]);
  const removed = skills((root) => rmSync(join(root, "skills/eli5"), { recursive: true }));
  assert.equal(removed.status, 1);
  assert.deepEqual(lines(removed.stderr), ["spp/src/steps.ts: key eli5 has no folder under skills/"]);
});

test("a gone heading and a refused maker together print two lines", () => {
  const result = skills((root) => {
    rename("skills/building/RACE.md", "# A raced gate", "# A raced gate, renamed")(root);
    append("skills/harden/SKILL.md", '--by "building panel-fix-4"')(root);
  });
  assert.equal(result.status, 1);
  assert.equal(lines(result.stderr).length, 2);
});
