import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills", "review-panel");
const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());

describe("the review panel has no Verify pass", () => {
  test("no file in the panel's folder is named VERIFY.md", () => {
    assert.deepEqual(files.filter((e) => e.name === "VERIFY.md"), []);
  });

  test("no file in the panel's folder mentions the Verify pass, VERIFY.md or --verified", () => {
    for (const e of files) {
      const text = readFileSync(join(e.parentPath, e.name), "utf8");
      assert.doesNotMatch(text, /Verify pass|VERIFY\.md|--verified/, e.name);
    }
  });
});
