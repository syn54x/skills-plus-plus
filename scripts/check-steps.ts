#!/usr/bin/env node
// Keeps the Step list (spp/src/steps.ts) in step with the skill text, run from the repo root. Usage: node scripts/check-steps.ts
// 1. Each Step of a skill must stand for a heading line in some .md file of skills/<skill>/ (its text, without the #
//    marks and a leading "<digits>. ", equals the Step's heading). 2. Each quoted --by value in skills/**/*.md must be
//    listed (isListed), a value holding "<" being a placeholder and skipped. 3. Every skill folder must be a key of
//    STEPS, and every key but spp a skill folder. Exits 1 with one line per violation.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isListed, STEPS } from "../spp/src/steps.ts";

const folders = (existsSync("skills") ? readdirSync("skills") : []).filter((name) => existsSync(join("skills", name, "SKILL.md"))).sort();
const errors: string[] = [];

// Every .md file under skills/, as paths from the repo root.
const files = (existsSync("skills") ? (readdirSync("skills", { recursive: true }) as string[]) : [])
  .filter((path) => path.endsWith(".md"))
  .sort()
  .map((path) => ({ path: `skills/${path.split("\\").join("/")}`, lines: readFileSync(join("skills", path), "utf8").split("\n") }));

const headingText = (line: string) => line.match(/^#{1,6} +(.*)$/)?.[1].replace(/^\d+\. /, "").trimEnd();

for (const skill of folders) {
  if (!Object.hasOwn(STEPS, skill)) {
    errors.push(`spp/src/steps.ts: no key for skill ${skill}`);
    continue;
  }
  const headings = new Set(files.filter((f) => f.path.startsWith(`skills/${skill}/`)).flatMap((f) => f.lines.map(headingText)));
  for (const { name, heading } of STEPS[skill])
    if (!headings.has(heading)) errors.push(`spp/src/steps.ts: ${skill} ${name}: no heading "${heading}" in skills/${skill}/`);
}
for (const key of Object.keys(STEPS)) if (key !== "spp" && !folders.includes(key)) errors.push(`spp/src/steps.ts: key ${key} has no folder under skills/`);

for (const { path, lines } of files)
  lines.forEach((line, i) => {
    for (const [, , value] of line.matchAll(/--by (["'])(.*?)\1/g)) {
      if (value.includes("<")) continue;
      const [skill = "", ...step] = value.split(/\s+/).filter(Boolean);
      if (!isListed(skill, step.join(" "))) errors.push(`${path}:${i + 1}: --by "${value}" names no listed maker`);
    }
  });

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
