// Fails when code calls `revalidatePath` on a page every reader shares and that draws saved lists. The rule and why it
// exists: `scripts/lib/shared-paths.mjs`. Static: no server, no database.
//
// Run: `pnpm check:shared-paths`

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { sharedPathCalls } from "./lib/shared-paths.mjs";

const files = readdirSync("src", { recursive: true })
  .map((f) => join("src", String(f)))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

let calls = 0;
let problems = 0;
for (const file of files) {
  const source = readFileSync(file, "utf8");
  if (!source.includes("revalidatePath(")) continue;
  calls += 1;
  for (const { line, text, why } of sharedPathCalls(source)) {
    problems += 1;
    console.error(`${file}:${line} revalidatePath(${text}): ${why}`);
  }
}
if (calls === 0) {
  console.error("Found no revalidatePath call at all, so this check is reading the wrong files.");
  process.exit(1);
}
if (problems) {
  console.error(
    `\n${problems} problem(s). It would clear the page's saved lists for EVERY reader. Clear the reader's own with ` +
    "`revalidateUserLists(userId)`, or name the deck's own page. docs/agents/list-cache.md.",
  );
  process.exit(1);
}
console.log(`No revalidatePath call in ${calls} files names a page every reader shares.`);
