// The Routing block: the lines between `<!-- sdd-routing -->` and `<!-- /sdd-routing -->` in a repo's CLAUDE.md or
// AGENTS.md. `parseRouting` is pure (text in, Routing out); `readRouting` is the one place that touches the filesystem.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GhError, runGh } from "./gh.ts";
import { currentRepo } from "./notes.ts";

/** The Self-improvement mode: the most a skill-feedback issue may say about the repo's work; under Off nothing is recorded or filed. */
export type SelfImprovementMode = "Off" | "Anonymous" | "Full Detail";

/** Every Self-improvement mode, from least to most a report may say: the one list of them. */
export const SELF_IMPROVEMENT_MODES: readonly SelfImprovementMode[] = ["Off", "Anonymous", "Full Detail"];

/** The lower of two Self-improvement modes: the one that lets a report say less. */
export const lowerMode = (a: SelfImprovementMode, b: SelfImprovementMode): SelfImprovementMode =>
  SELF_IMPROVEMENT_MODES.indexOf(a) <= SELF_IMPROVEMENT_MODES.indexOf(b) ? a : b;

/** A repo's Routing block, parsed: the `--json` shape of `spp preflight`. */
export type Routing = {
  /** The `Mode:` line. */
  mode: "org" | "labels-only";
  /** The `Sizes:` line, as written. */
  sizes: string;
  /** The documents on the `Laws:` line. */
  laws: string[];
  /** When the main gate runs the review panel: at `tickets` Sub-issues or more, on any size L ticket when `sizeL`, or at `lines` changed lines or more. */
  panel: { tickets: number; sizeL: boolean; lines: number };
  /** The `Self-improvement mode:` line, else an old `Upstream feedback:` line migrated; a missing or unknown value is Off. */
  selfImprovement: SelfImprovementMode;
  /** How `spp merge` merges a slice; absent means squash. */
  merge?: "squash" | "merge" | "rebase";
  /**
   * The `Review race:` line: which gates run `review-next` beside today's review. `main` races the Main gate, `all`
   * races every Slice gate and every One-off's gate too, and `off` (also what no line reads as) races none. Only today's review decides a gate.
   */
  reviewRace: "off" | "main" | "all";
};

const MERGE_METHODS = ["squash", "merge", "rebase"];
const REVIEW_RACES = ["off", "main", "all"];
const MODES = new Map(SELF_IMPROVEMENT_MODES.map((m) => [m.toLowerCase(), m]));
// The old `Upstream feedback:` profiles, each mapped to the mode that keeps its outbound rules.
const UPSTREAM = new Map<string, SelfImprovementMode>([["off", "Off"], ["counts", "Anonymous"], ["detailed", "Anonymous"], ["attributed", "Full Detail"]]);

const ROUTING_FILES = ["CLAUDE.md", "AGENTS.md"];
const PANEL_DEFAULT = { tickets: 4, sizeL: true, lines: 1000 };

// `Panel: tickets>=6, no-size-L, lines>=1000`: each token overrides one threshold, the rest keep their defaults.
// `size:L` keeps the size-L trigger on (the default) and `no-size-L` turns it off.
function parsePanel(value: string): Routing["panel"] {
  const panel = { ...PANEL_DEFAULT };
  const tokens = value.split(",").map((t) => t.trim()).filter(Boolean);
  if (tokens.includes("size:L") && tokens.includes("no-size-L")) throw new Error("Routing block: Panel cannot hold both size:L and no-size-L");
  for (const token of tokens) {
    const m = /^(tickets|lines)\s*>=\s*(\d+)$/.exec(token);
    if (m) panel[m[1] as "tickets" | "lines"] = Number(m[2]);
    else if (token === "size:L" || token === "no-size-L") panel.sizeL = token === "size:L";
    else throw new Error(`Routing block: unknown Panel threshold "${token}" (use tickets>=N, size:L, no-size-L, lines>=N)`);
  }
  return panel;
}

export function parseRouting(text: string): Routing {
  const block = /<!-- sdd-routing -->([\s\S]*?)<!-- \/sdd-routing -->/.exec(text.replace(/\r/g, ""));
  if (!block) throw new Error("no Routing block (<!-- sdd-routing -->) in the text");
  const field = (name: string) => new RegExp(`^[-*]\\s*${name}\\s*:\\s*(.*?)\\s*$`, "im").exec(block[1])?.[1];
  const mode = field("Mode");
  if (mode !== "org" && mode !== "labels-only") throw new Error(`Routing block: Mode must be org or labels-only, got ${mode === undefined ? "nothing" : `"${mode}"`}`);
  const merge = field("Merge");
  if (merge !== undefined && !MERGE_METHODS.includes(merge)) throw new Error(`Routing block: Merge must be squash, merge or rebase, got "${merge}"`);
  const race = field("Review race") ?? "off";
  if (!REVIEW_RACES.includes(race)) throw new Error(`Routing block: Review race must be off, main or all, got "${race}"`);
  const improve = field("Self-improvement mode");
  const selfImprovement = improve !== undefined ? MODES.get(improve.toLowerCase()) : UPSTREAM.get(field("Upstream feedback") ?? "");
  return {
    mode,
    sizes: field("Sizes") ?? "",
    laws: (field("Laws") ?? "").split(",").map((l) => l.trim()).filter(Boolean),
    panel: parsePanel(field("Panel") ?? ""),
    selfImprovement: selfImprovement ?? "Off",
    ...(merge && { merge: merge as Routing["merge"] }),
    reviewRace: race as Routing["reviewRace"],
  };
}

// The first of CLAUDE.md and AGENTS.md in `dir` that carries a Routing block, with the file's name; null when neither does.
export function readRouting(dir: string): { file: string; routing: Routing } | null {
  for (const file of ROUTING_FILES) {
    const path = join(dir, file);
    if (!existsSync(path)) continue;
    const text = readFileSync(path, "utf8");
    if (text.includes("<!-- sdd-routing -->")) return { file, routing: parseRouting(text) };
  }
  return null;
}

// The repo's Self-improvement mode; Off when `dir` has no Routing block.
export const readSelfImprovementMode = (dir: string): SelfImprovementMode => readRouting(dir)?.routing.selfImprovement ?? "Off";

/**
 * Any repo's Self-improvement mode: the checkout's own Routing block when `repo` is the checkout in `dir`, otherwise
 * the first of the same files on `repo`'s default branch, read over gh, that carries a Routing block. Neither file,
 * or no block, is Off; a gh error other than a failing read (a missing file) is thrown. A caller that already
 * resolved the checkout's repo passes it as `own`, so git is not asked again.
 */
export async function selfImprovementModeOf(repo: string, dir: string = process.cwd(), own?: string | null): Promise<SelfImprovementMode> {
  if (own === undefined) {
    own = null;
    try {
      own = currentRepo(dir);
    } catch {} // no GitHub origin: every repo is another repo
  }
  if (own?.toLowerCase() === repo.toLowerCase()) return readSelfImprovementMode(dir);
  for (const file of ROUTING_FILES) {
    let text: string;
    try {
      text = await runGh(["api", `repos/${repo}/contents/${file}`, "-H", "Accept: application/vnd.github.raw"]);
    } catch (e) {
      if (e instanceof GhError) continue;
      throw e;
    }
    if (text.includes("<!-- sdd-routing -->")) return parseRouting(text).selfImprovement;
  }
  return "Off";
}
