// Fails when a component draws a dim in the "control dim" band (0.3 to 0.65) other than the one 0.5.
// Pending pattern K5 (docs/agents/pending-pattern.md): an unavailable control dims once, at 0.5.
// Content that is decorative or out (K8: art washes, ghost stacks, zero-count chips) is named in ALLOWED
// with its reason, so a new stray dim fails here instead of passing as "just decoration".
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ALLOWED = [
  ["src/components/tracker/panel.tsx", "art wash and seam over the commander art (decorative)"],
  ["src/components/tracker/sheet.tsx", "commander art behind the sheet (decorative)"],
  ["src/components/social/friend-card.tsx", "stack back-cards behind the friend card (decorative)"],
  ["src/components/decks/tuning-intro.tsx", "card art wash, grayscale (decorative)"],
  ["src/components/rule-zero/table-closed.tsx", "closed-table glow (decorative)"],
  ["src/components/decks/synopsis-stages.tsx", "timeline rail (decorative)"],
  ["src/components/intake/past-run.tsx", "past-run thumbnail (content)"],
  ["src/components/commanders/pending.ts", "PENDING_OPACITY_CLASS: loading placeholder skeleton (content, not a control)"],
  ["src/components/collection/add-cards-sheet.tsx", "grayscale thumbnail of a card out of the list (K8 content)"],
  ["src/components/collection/scan/scanner-view.tsx", "reduced-motion progress fill (decorative)"],
  ["src/components/rule-zero/home-log-card.tsx", "seat art on a log tile (content art)"],
  ["src/components/rule-zero/table-game.tsx", "seat art, out seats and rank art (content art)"],
  ["src/components/rule-zero/table-your-game.tsx", "seat art on a log tile (content art)"],
  ["src/components/social/pod-card.tsx", "blurred art wash (decorative)"],
  ["src/components/decks/game-log-form.tsx", "held pod-size chip (lane 02 owns this file)"],
];
const allowed = new Map(ALLOWED);

// opacity-NN or opacity-[.NN] / opacity-[0.NN] / opacity-0.NN, with any variant prefix
const TOKEN = /opacity-(?:\[(\d*\.?\d+)\]|(\d*\.\d+)|(\d+))/g;
const toFraction = (m) => (m[1] !== undefined ? Number(m[1]) : m[2] !== undefined ? Number(m[2]) : Number(m[3]) / 100);

const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f));

const hits = [];
for (const f of files) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(TOKEN)) {
      const v = toFraction(m);
      if (v >= 0.3 && v <= 0.65 && v !== 0.5 && !allowed.has(f)) hits.push(`${f}:${i + 1} ${m[0]} (${v})`);
    }
  });
}
if (hits.length === 0) {
  console.log(`no stray dims — ${files.length} files read`);
  process.exit(0);
}
for (const h of hits) console.error(h);
console.error(`\n${hits.length} stray dim(s): an unavailable control dims at opacity-50 only (pending pattern K5). Content that is decorative goes in ALLOWED in scripts/check-stray-dims.mjs with its reason.`);
process.exit(1);
