// #529: the review panel runs the Verify pass between its first cut and its verdict merge. Since #526,
// `spp findings merge --verdict` refuses a round with an unanswered Critical or Important finding, so every
// verdict call the panel's steps make must pass the round's answers file.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

// Each `spp findings merge` command in a Markdown file, inline or fenced, with backslash continuations joined.
const joined = (text: string) => text.replace(/\\\n\s*/g, " ");
const mergeCalls = (text: string) => joined(text).match(/spp findings merge[^`\n]*/g) ?? [];

test("every verdict merge the panel runs passes the round's answers file", () => {
  for (const path of ["skills/review-panel/SKILL.md", "skills/building/EPIC.md"]) {
    const verdictCalls = mergeCalls(read(path)).filter((call) => call.includes("--verdict"));
    assert.ok(verdictCalls.length > 0, `${path} has no spp findings merge call with --verdict`);
    for (const call of verdictCalls) {
      assert.ok(call.includes('--verified "$ROUND_DIR/verified.jsonl"'), `${path}: ${call}`);
    }
  }
});

test("step 6 creates the answers file, takes the first cut, sends the reader to VERIFY.md, then merges the verdict", () => {
  const skill = read("skills/review-panel/SKILL.md");
  const step = joined(skill.slice(skill.indexOf("\n## 6."), skill.indexOf("\n## 7.")));
  assert.ok(step.startsWith("\n## 6."), "SKILL.md has no step 6");

  const create = step.indexOf(': > "$ROUND_DIR/verified.jsonl"');
  const cutCall = 'spp findings merge "$ROUND_DIR"/*.json --json > "$PANEL_DIR/cut-$R.json"';
  const cut = step.indexOf(cutCall);
  const verify = step.indexOf("VERIFY.md");
  const verdict = mergeCalls(step).find((call) => /--verified .*--verdict/.test(call));
  assert.ok(create >= 0, "step 6 does not create $ROUND_DIR/verified.jsonl");
  assert.ok(cut > create, "the first cut does not follow the answers file");
  assert.ok(verify > cut, "VERIFY.md is not named after the first cut");
  assert.ok(verdict, "step 6 has no --verified ... --verdict merge");
  assert.ok(step.indexOf(verdict) > verify, "the verdict merge does not follow VERIFY.md");
  assert.doesNotMatch(mergeCalls(step).find((call) => call.includes("cut-$R.json")) ?? "", /--verdict/);

  // A .json file written into the round's folder would be read back by the "$ROUND_DIR"/*.json glob.
  assert.doesNotMatch(step, />\s*"?\$ROUND_DIR\/[^\s"]*\.json\b/);
});
