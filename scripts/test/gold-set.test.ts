import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { goldSet, type Gh, type GoldSet } from "../gold-set.ts";

const REPO = "repos/syn54x/ferro-orm";
const here = dirname(fileURLToPath(import.meta.url));
const sha = (c: string) => c.repeat(40);

type Comment = { body: string; created_at: string };
type Review = { body: string; submitted_at: string; commit_id: string };
type Record = {
  pr: number;
  comments?: Comment[];
  reviews?: Review[];
  timeline?: unknown[];
  mergedAt?: string;
  into?: string;
  baseRefOid?: string;
};

// A gh runner that answers each call from a table keyed by its joined arguments and fails on any it does not know.
function fakeGh(rec: Record, routes: { [key: string]: string } = {}): Gh {
  const p = rec.pr;
  const table: { [key: string]: string } = {
    [`api --paginate --slurp ${REPO}/issues/${p}/comments`]: JSON.stringify([rec.comments ?? []]),
    [`api --paginate --slurp ${REPO}/pulls/${p}/reviews`]: JSON.stringify([rec.reviews ?? []]),
    [`api --paginate --slurp ${REPO}/issues/${p}/timeline`]: JSON.stringify([rec.timeline ?? []]),
    [`pr view ${p} --repo syn54x/ferro-orm --json baseRefName,baseRefOid,mergedAt`]: JSON.stringify({
      baseRefName: rec.into ?? "main",
      baseRefOid: rec.baseRefOid ?? sha("f"),
      mergedAt: rec.mergedAt ?? "2026-12-08T20:25:00Z",
    }),
    ...routes,
  };
  return (args) => {
    const key = args.join(" ");
    if (!(key in table)) throw new Error(`gh: no route for ${key}`);
    return table[key];
  };
}

const issueRef = (number: number, created_at: string, extra: object = {}) => ({
  event: "cross-referenced",
  source: { type: "issue", issue: { number, created_at, ...extra } },
});

const panelFirst = (findings: string) =>
  `<!-- review-panel -->\n# Review panel: PR #1\n\n## Verdict: FIX FIRST\nText.\n\n## Findings\n${findings}\n\n## Coverage\n- F9 \`x\` · \`a.py:1\` @ \`aaaaaaa\` · not a finding\n`;
const at = (t: string) => `2026-12-08T${t}Z`;

test("a panel record gives one case with the pinned shas and its first finding a real defect", () => {
  const gh = fakeGh(
    {
      pr: 1123,
      comments: [
        {
          created_at: at("13:56:47"),
          body: panelFirst(
            "### Important\n- F1 `adversarial` · `src/ferro/_patch.py:102` @ `d1a94fa` · patch() drops a validator's write\n  Detail line.\n\n### Minor\n- F11 `x` · `a.py:3` @ `d1a94fa` · conf 80 · a minor",
          ),
        },
        { created_at: at("15:34:30"), body: "## Verdict: FIX FIRST · Round 2\n\n## Earlier findings\n| F1 | ADDRESSED |\n| R2-F1 | NOT ADDRESSED |\n" },
      ],
      baseRefOid: sha("b"),
    },
    {
      [`api ${REPO}/commits/d1a94fa --jq .sha`]: `${sha("d")}\n`,
      [`api ${REPO}/compare/${sha("b")}...${sha("d")} --jq .merge_base_commit.sha`]: `${sha("e")}\n`,
    },
  );
  const { gold, lines } = goldSet([1123], gh);
  assert.deepEqual(gold, {
    repo: "syn54x/ferro-orm",
    cases: [
      {
        pr: 1123,
        into: "main",
        review: "panel",
        base: sha("e"),
        head: sha("d"),
        findings: [
          {
            id: "F1",
            severity: "Important",
            where: "src/ferro/_patch.py:102",
            title: "patch() drops a validator's write",
            label: "real defect",
            evidence: '"| F1 | ADDRESSED |"',
            confirmed: false,
          },
        ],
      },
    ],
  });
  assert.deepEqual(lines, ['1123 F1 real defect: "| F1 | ADDRESSED |"']);
});

test("a panel whose first round is a review is read from that review, not from a later panel comment", () => {
  const gh = fakeGh(
    {
      pr: 577,
      reviews: [
        {
          commit_id: sha("1"),
          submitted_at: at("01:00:00"),
          body: panelFirst("### Critical\n- F1 `a` · `src/a.rs:1` @ `be236b1` · conf 90 · first round\n"),
        },
        { commit_id: sha("2"), submitted_at: at("02:00:00"), body: "## Scoped re-review\n- F1 · ADDRESSED · fixed\n" },
      ],
      comments: [
        {
          created_at: at("03:00:00"),
          body: panelFirst("### Important\n- F15 `a` · `src/b.rs:2` @ `b4765d0` · conf 88 · second panel\n"),
        },
      ],
      baseRefOid: sha("b"),
    },
    {
      [`api ${REPO}/commits/be236b1 --jq .sha`]: sha("d"),
      [`api ${REPO}/compare/${sha("b")}...${sha("d")} --jq .merge_base_commit.sha`]: sha("e"),
    },
  );
  const [c] = goldSet([577], gh).gold.cases;
  assert.equal(c.head, sha("d"));
  assert.deepEqual(
    c.findings.map((f) => [f.id, f.label]),
    [["F1", "real defect"]],
  );
});

test("a single review numbers its Critical and Important bullets and ignores later rounds' new ones", () => {
  const review = (n: string, body: string): Review => ({
    commit_id: sha(n),
    submitted_at: at(`0${n}:00:00`),
    body,
  });
  const gh = fakeGh(
    {
      pr: 1118,
      into: "feat/x",
      comments: [{ created_at: at("01:00:00"), body: "<!-- spp-verdict -->\n**Spec:** pass" }],
      reviews: [
        review(
          "1",
          "## Spec: FAIL\n- Critical · [ticket#AC] · src/a.py:113 · server value leaks\n\n## Quality: FAIL\n- Critical · [none] · src/a.py:202 · hidden route\n- Important · [none] · src/a.py:80 · slow\n- Minor · [none] · src/a.py:9 · nit\n",
        ),
        review(
          "2",
          "## Spec: FAIL\n- ADDRESSED F1 · src/a.py:100 · fixed\n- Critical · [ticket#AC] · src/a.py:108 · new one\n\n## Quality: PASS\n- ADDRESSED F2 · src/a.py:186 · fixed\n- ADDRESSED F3 · src/a.py:89 · fixed\n",
        ),
        review("3", "## Spec: PASS\n- ADDRESSED F1 · src/a.py:108 · the new one\n"),
      ],
      baseRefOid: sha("b"),
    },
    { [`api ${REPO}/compare/${sha("b")}...${sha("1")} --jq .merge_base_commit.sha`]: sha("c") },
  );
  const { gold } = goldSet([1118], gh);
  const [c] = gold.cases;
  assert.equal(c.review, "single");
  assert.equal(c.into, "feat/x");
  assert.equal(c.head, sha("1"));
  assert.equal(c.base, sha("c"));
  assert.deepEqual(
    c.findings.map((f) => [f.id, f.severity, f.where, f.title, f.label]),
    [
      ["F1", "Critical", "src/a.py:113", "server value leaks", "real defect"],
      ["F2", "Critical", "src/a.py:202", "hidden route", "real defect"],
      ["F3", "Important", "src/a.py:80", "slow", "real defect"],
    ],
  );
});

test("a finding's label follows its status line, then the issues that cite the pull request", () => {
  const rec = (timeline: unknown[]): Record => ({
    pr: 630,
    comments: [
      {
        created_at: at("15:49:31"),
        body:
          panelFirst(
            [
              "### Critical\nnone\n\n### Important",
              ...[1, 2, 3, 4, 5].map((n) => `- F${n} \`a\` · \`src/a.py:${n}\` @ \`d532071\` · conf 85 · title ${n}`),
            ].join("\n"),
          ) +
          "\n---\n\n## Scoped re-review: `d532071..849e55b`\n- **F1 ADDRESSED** · `src/a.py:1` @ `849e55b` · fixed\n| F2 | NOT ADDRESSED |\n| R2-F3 | ADDRESSED |\n| F30 | ADDRESSED |\n",
      },
    ],
    timeline,
    mergedAt: "2026-10-12T00:00:00Z",
    baseRefOid: sha("b"),
  });
  const routes = {
    [`api ${REPO}/commits/d532071 --jq .sha`]: sha("d"),
    [`api ${REPO}/compare/${sha("b")}...${sha("d")} --jq .merge_base_commit.sha`]: sha("e"),
  };
  const labels = (timeline: unknown[]) =>
    goldSet([630], fakeGh(rec(timeline), routes)).gold.cases[0].findings.map((f) => [f.label, f.evidence]);

  const none = labels([]);
  assert.deepEqual(none[0], ["real defect", '"- **F1 ADDRESSED** · `src/a.py:1` @ `849e55b` · fixed"']);
  assert.equal(none[1][0], "false alarm");
  assert.equal(none[2][0], "false alarm");
  assert.match(none[2][1], /no later round marked it addressed and no later issue cites the pull request/);

  const later = labels([
    issueRef(900, "2026-10-13T00:00:00Z"),
    issueRef(901, "2026-10-13T00:00:00Z", { pull_request: {} }),
  ]);
  assert.equal(later[2][0], "unsettled");
  assert.match(later[2][1], /#900/);
  assert.doesNotMatch(later[2][1], /#901/);
  assert.equal(later[0][0], "real defect");

  const early = labels([issueRef(5, "2026-10-01T00:00:00Z")]);
  assert.equal(early[2][0], "false alarm");
});

test("a review that raised nothing is a clean case with no findings", () => {
  const gh = fakeGh(
    {
      pr: 1108,
      comments: [{ created_at: at("18:59:35"), body: "<!-- spp-verdict -->\n**Spec:** pass" }],
      reviews: [{ commit_id: sha("a"), submitted_at: at("18:59:39"), body: "## Spec: PASS\n\n## Quality: PASS\n" }],
      baseRefOid: sha("b"),
    },
    { [`api ${REPO}/compare/${sha("b")}...${sha("a")} --jq .merge_base_commit.sha`]: sha("c") },
  );
  const { gold, lines } = goldSet([1108], gh);
  assert.deepEqual(gold.cases[0].findings, []);
  assert.deepEqual(lines, ["1108 clean"]);
});

test("a pull request with no review comment has no review record", () => {
  const gh = fakeGh({ pr: 7, comments: [{ created_at: at("00:00:00"), body: "LGTM" }] });
  assert.throws(() => goldSet([7], gh), /^Error: #7: no review record$/);
});

test("the committed cases file holds the 15 pull requests, pinned and unconfirmed", () => {
  const file: GoldSet = JSON.parse(readFileSync(join(here, "..", "gold-set.json"), "utf8"));
  assert.deepEqual(
    file.cases.map((c) => c.pr),
    [577, 630, 777, 814, 917, 1123, 1080, 1111, 1118, 1122, 1130, 1137, 1140, 1108, 1124],
  );
  for (const c of file.cases) {
    assert.match(c.base, /^[0-9a-f]{40}$/);
    assert.match(c.head, /^[0-9a-f]{40}$/);
    for (const f of c.findings) {
      assert.ok(["real defect", "false alarm", "unsettled"].includes(f.label));
      assert.equal(f.confirmed, false);
    }
  }
  for (const pr of [1108, 1124]) assert.deepEqual(file.cases.find((c) => c.pr === pr)?.findings, []);
  const f1123 = file.cases.find((c) => c.pr === 1123)!;
  assert.match(f1123.head, /^d1a94fa/);
  assert.deepEqual(
    f1123.findings.map((f) => [f.id, f.label]),
    Array.from({ length: 10 }, (_, i) => [`F${i + 1}`, "real defect"]),
  );
});
