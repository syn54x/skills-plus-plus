export function importRows(rows: string[][], header: string[]): Record<string, string>[] {
  if (rows.length === 0) {
    throw new Error("no rows to import: pass at least one row, or skip the import");
  }
  if (header.length === 0) {
    throw new Error("header is empty");
  }
  return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ""])));
}
