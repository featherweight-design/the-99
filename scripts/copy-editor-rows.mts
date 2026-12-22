// pnpm copy:rows
// Writes .generated/copy-rows.json: the rows of src/lib/copy that the on-page copy editor matches visible text against.
// Runs before `next build` (see the build scripts), so the route reads a file and the compiler stays out of its trace.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { EditorRow } from "../src/lib/copy-editor/rows";
import { STAGING_HOST } from "../src/lib/copy-editor/staging-host";
import { kindOf, readCopyRows } from "./lib/copy-sheet/sheet.mjs";

// The production project never serves the editor (the gate shuts it), so its build does not depend on this step
// succeeding. Staging's own deployment also reports VERCEL_ENV=production, so the skip keys on the project, as the gate does.
if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL !== STAGING_HOST) {
  console.log("copy editor rows: skipped on a production deploy");
  process.exit(0);
}

const out = join(process.cwd(), ".generated", "copy-rows.json");
const found = readCopyRows(process.cwd());
const base = (key: string) => key.replace(/#t\d+$/, "");
const leaves = new Map<string, number>();
for (const r of found) leaves.set(base(r.key), (leaves.get(base(r.key)) ?? 0) + 1);
// A line whose plural or clause has a row of its own is edited together with it, as a line with two wordings is.
const rows: EditorRow[] = found.map((r) => ({ key: r.key, kind: !r.readOnly && leaves.get(base(r.key))! > 1 ? "branch" : kindOf(r), ...(r.part && { part: true as const }), text: r.text, placeholders: r.placeholders, fills: r.fills, context: kindOf(r) === "text" && leaves.get(base(r.key)) === 1 ? "" : r.context, readOnly: r.readOnly }));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(rows));
console.log(`copy editor rows: ${rows.length} written to .generated/copy-rows.json`);
