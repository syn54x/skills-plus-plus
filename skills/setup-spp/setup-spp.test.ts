// Pins the files /setup-spp writes from: the Routing block template must parse with parseRouting once its slots are
// filled, and the label table must name every label the pipeline reaches for.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseRouting } from "../../spp/src/routing.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(join(here, name), "utf8");

const template = /```markdown\n(<!-- sdd-routing -->[\s\S]*?<!-- \/sdd-routing -->)\n```/.exec(read("BLOCKS.md"))?.[1] ?? "";

// Fills every {{slot}}; a slot left over or a value for a slot the template lacks is a failure, so the template and this map cannot drift.
function fill(values: Record<string, string>): string {
  const used = new Set<string>();
  const text = template.replace(/\{\{(\w+)\}\}/g, (_, slot: string) => {
    used.add(slot);
    assert.ok(slot in values, `template slot {{${slot}}} has no value`);
    return values[slot];
  });
  assert.deepEqual([...used].sort(), Object.keys(values).sort());
  return text;
}

const answers = { mode: "org", sizes: "`size:S/M/L` labels", selfImprovement: "Off", laws: "CLAUDE.md, GLOSSARY.md, docs/adr/" };

// What a run does to an optional line: drop it when there is nothing to put in it.
const without = (text: string, field: string) => text.replace(new RegExp(`^- ${field}:.*\\n`, "m"), "");
// The template filled, with the Review race line left out, as a run does unless the person asks to join a race.
const raceless = (values: Record<string, string>) => without(fill(values), "Review race");

describe("the Routing block template", () => {
  test("is found in BLOCKS.md between the markers", () => {
    assert.ok(template.startsWith("<!-- sdd-routing -->"));
  });

  test("without a Panel line parses with Mode, Sizes, Laws and the default thresholds", () => {
    const text = without(without(raceless({ ...answers, panel: "", merge: "", reviewRace: "" }), "Panel"), "Merge");
    assert.deepEqual(parseRouting(text), {
      mode: "org",
      sizes: "`size:S/M/L` labels",
      laws: ["CLAUDE.md", "GLOSSARY.md", "docs/adr/"],
      panel: { tickets: 4, sizeL: true, lines: 1000 },
      selfImprovement: "Off",
      reviewRace: "off",
    });
  });

  test("reads back each Self-improvement mode the template is filled with", () => {
    for (const selfImprovement of ["Full Detail", "Off", "Anonymous"] as const) {
      const text = without(without(raceless({ ...answers, selfImprovement, panel: "", merge: "", reviewRace: "" }), "Panel"), "Merge");
      assert.equal(parseRouting(text).selfImprovement, selfImprovement);
    }
  });

  test("a slot the test map lacks, such as the old feedback, fails the fill naming the slot", () => {
    const { selfImprovement, ...old } = answers;
    assert.throws(() => fill({ ...old, feedback: "off", panel: "", merge: "", reviewRace: "" }), /\{\{selfImprovement\}\} has no value/);
  });

  test("with a Panel line parses the override", () => {
    const routing = parseRouting(without(raceless({ ...answers, mode: "labels-only", panel: "tickets>=6, size:L, lines>=1500", merge: "", reviewRace: "" }), "Merge"));
    assert.equal(routing.mode, "labels-only");
    assert.deepEqual(routing.panel, { tickets: 6, sizeL: true, lines: 1500 });
  });

  test("filled with Review race main parses to main, and with the line dropped to off", () => {
    const filled = without(without(fill({ ...answers, panel: "", merge: "", reviewRace: "main" }), "Panel"), "Merge");
    assert.equal(parseRouting(filled).reviewRace, "main");
    assert.equal(parseRouting(without(filled, "Review race")).reviewRace, "off");
  });
});

describe("a block that already holds a Merge line", () => {
  const existing = without(raceless({ ...answers, panel: "", merge: "rebase", reviewRace: "" }), "Panel");

  test("keeps its Merge method when parsed, so a re-run has nothing to change", () => {
    assert.equal(parseRouting(existing).merge, "rebase");
  });

  test("a block with no Merge line leaves it unset", () => {
    assert.equal(parseRouting(without(without(raceless({ ...answers, panel: "", merge: "", reviewRace: "" }), "Panel"), "Merge")).merge, undefined);
  });

  test("every field parseRouting reads has a line in the template", () => {
    const source = readFileSync(join(here, "../../spp/src/routing.ts"), "utf8");
    const fields = [...source.matchAll(/field\("([\w ]+)"\)/g)].map((m) => m[1]);
    // parseRouting reads `Upstream feedback` only to migrate it, so the template no longer carries it.
    assert.deepEqual(fields.filter((f) => f !== "Upstream feedback" && !new RegExp(`^- ${f}:`, "m").test(template)), []);
    assert.ok(fields.includes("Upstream feedback"));
    assert.doesNotMatch(template, /Upstream feedback:/);
  });

  test("the migration table in BLOCKS.md agrees with parseRouting row by row", () => {
    const rows = [...read("BLOCKS.md").matchAll(/^\| `(\w+)` \| (Off|Anonymous|Full Detail) \|$/gm)];
    assert.deepEqual(rows.map((m) => m[1]), ["off", "counts", "detailed", "attributed"]);
    for (const [, old, mode] of rows) {
      const text = without(without(without(raceless({ ...answers, panel: "", merge: "", reviewRace: "" }), "Panel"), "Merge"), "Self-improvement mode").replace("- Laws:", `- Upstream feedback: ${old}\n- Laws:`);
      assert.equal(parseRouting(text).selfImprovement, mode, `Upstream feedback: ${old}`);
    }
  });

  test("this repo's own CLAUDE.md is set to Full Detail", () => {
    assert.equal(parseRouting(readFileSync(join(here, "../../CLAUDE.md"), "utf8")).selfImprovement, "Full Detail");
  });
});

describe("the docs page", () => {
  test("keeps the Domain docs row pointing at the instructions file, with the Submission mode row after it", () => {
    const rows = readFileSync(join(here, "../../docs/skills/setup-spp.md"), "utf8").split("\n").filter((l) => l.startsWith("|"));
    const domain = rows.findIndex((l) => l.includes("## Domain docs"));
    assert.match(rows[domain], /^\| the same file \|/);
    assert.match(rows[domain - 1], /CLAUDE\.md/);
    assert.match(rows[domain + 1], /Submission mode/);
  });
});

describe("the label table", () => {
  const names = [...read("GITHUB.md").matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);

  test("names the five triage roles, the claim mark, needs-plan, blocked, the sizes and the wayfinder labels", () => {
    const wanted = [
      "needs-triage", "needs-info", "ready-for-agent", "ready-for-human", "wontfix",
      "claimed", "needs-plan", "blocked", "size:S", "size:M", "size:L",
      "wayfinder:map", "wayfinder:research", "wayfinder:prototype", "wayfinder:grilling", "wayfinder:task",
    ];
    assert.deepEqual(wanted.filter((n) => !names.includes(n)), []);
  });

  test("lists no label twice", () => {
    assert.equal(new Set(names).size, names.length);
  });
});
