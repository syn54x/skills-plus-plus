import { readFileSync } from "node:fs";

export function loadRates(): Record<string, number> {
  return JSON.parse(readFileSync("rates.json", "utf8")) as Record<string, number>;
}
