// The Step list (ADR 0017): for every spp skill, the Steps a Signal or a Run may be charged to. It holds only the
// Steps the evidence already charges, and a new one arrives by pull request. It lives here because the npm package
// ships no skill files. It imports nothing.

/**
 * One Step: its `name`, which a maker's `--by` gives, and the `heading` it stands for, the text of a Markdown heading
 * line in a `.md` file of `skills/<skill>/` without its `#` marks and without a leading `<digits>. `.
 */
export type Step = { name: string; heading: string };

/** Every folder under `skills/`, plus `spp` for the tool itself, each with its Steps in list order. */
export const STEPS: Readonly<Record<string, readonly Step[]>> = {
  "ask-spp": [],
  "auto-grill": [],
  // Accepted on write; read as `building` when Signals and Runs are grouped (ADR 0017).
  build: [],
  building: [
    { name: "gate", heading: "Gate" },
    { name: "fix-round", heading: "Fix round" },
    { name: "hand-back", heading: "Hand-back" },
    { name: "merge", heading: "Merge" },
    { name: "main-gate", heading: "Main gate" },
    { name: "race", heading: "A raced gate" },
    { name: "hand-over", heading: "Hand over" },
  ],
  "chief-of-staff": [],
  "close-epic": [],
  "codebase-design": [],
  delegating: [],
  "diagnosing-bugs": [],
  discuss: [],
  "domain-modeling": [],
  eli5: [],
  feedback: [],
  grill: [],
  grilling: [],
  harden: [],
  // Two words, as `spp findings` writes it.
  "implement-issue": [{ name: "fix round", heading: "Fix round" }],
  "improve-architecture": [],
  pr: [],
  "prepare-release-notes": [],
  prototype: [],
  research: [],
  retro: [],
  review: [],
  "review-next": [{ name: "verify-pass", heading: "The Verify pass" }],
  "review-panel": [],
  "setup-spp": [],
  tdd: [],
  "test-audit": [],
  "to-spec": [],
  "to-tickets": [{ name: "check-the-set", heading: "Check the set" }],
  triage: [],
  triaging: [{ name: "re-pin", heading: "`ready-for-agent`" }],
  wayfinder: [],
  "writing-for-agents": [],
  "writing-for-humans": [],
  spp: [],
};

/** The skill's Step names in list order, or null when the skill is no key of {@link STEPS}. */
export function stepsOf(skill: string): readonly string[] | null {
  return Object.hasOwn(STEPS, skill) ? STEPS[skill].map((s) => s.name) : null;
}

/** True when the skill is a key of {@link STEPS} and `step` is `""` or one of its Step names. */
export function isListed(skill: string, step: string): boolean {
  const names = stepsOf(skill);
  return names !== null && (step === "" || names.includes(step));
}
