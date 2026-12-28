// pnpm check:copy-sheet-roundtrip
// Fails when an UNEDITED export of the copy files does not import back to zero changes. That is the property the whole
// sheet rests on: if a walker change or a new copy shape makes export and import disagree about a row, the first real
// edit would silently rewrite or refuse a string nobody touched. Also fails on a line the on-page editor could not outline or
// would refuse every edit to (`outOfReach`). Reads the working tree; writes nothing.
import { hiddenHoles, redundantBranchHoles } from "./lib/copy-sheet/holes.mjs";
import { outOfReach } from "./lib/copy-sheet/reach.mjs";
import { applySheet, exportSheet, readCopyRows } from "./lib/copy-sheet/sheet.mjs";

const root = process.cwd();
const { csv, editable, readOnly } = exportSheet(root);
try {
  const { changes } = applySheet(csv, root);
  if (changes.length > 0) {
    console.error(`An unedited copy sheet imports ${changes.length} change(s):`);
    for (const c of changes.slice(0, 10)) console.error(`  ${c.key}: "${c.from}" -> "${c.to}"`);
    process.exit(1);
  }
} catch (e) {
  console.error(`An unedited copy sheet does not import: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
const redundant = redundantBranchHoles(readCopyRows(root));
if (redundant.length > 0) {
  console.error(`${redundant.length} copy hole(s) hide words behind an {hN} slot the editor cannot show; inline the text:`);
  for (const r of redundant.slice(0, 10)) console.error(`  ${r}`);
  process.exit(1);
}
const hidden = hiddenHoles(readCopyRows(root));
if (hidden.length > 0) {
  console.error(`${hidden.length} copy hole(s) hold words with no row of their own, so the editor cannot reach them (scripts/lib/copy-sheet/walk.mts, innerRows):`);
  for (const r of hidden.slice(0, 10)) console.error(`  ${r}`);
  process.exit(1);
}
const unreachable = outOfReach(readCopyRows(root));
if (unreachable.length > 0) {
  console.error(`${unreachable.length} copy line(s) the on-page copy editor cannot edit (src/lib/copy-editor/match.ts, validate.ts):`);
  for (const r of unreachable.slice(0, 10)) console.error(`  ${r}`);
  process.exit(1);
}
console.log(`copy sheet round-trip ok: ${editable} editable rows, ${readOnly} read-only, zero changes`);
