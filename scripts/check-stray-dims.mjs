// Fails when a component class draws a dim in the "control dim" band (0.2 to 0.65) other than the one `opacity-50`.
// Pending pattern K5 (docs/agents/pending-pattern.md): an unavailable control dims once, at 0.5.
// Scope: Tailwind opacity classes in non-test files under src (`opacity-35`, `opacity-[.45]`, `opacity-[45%]`, any variant
// prefix). Inline `style={{ opacity }}` and CSS declarations are NOT read: they stay a review item.
// Art, ghost stacks and placeholders that are not a control are named in ALLOWED by file and a substring of the line, each
// with its reason, so a new stray dim in the same file still fails.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// [file, substring of the line, reason]
const ALLOWED = [
  ["src/components/tracker/panel.tsx", "opacity-[.22]", "commander art wash and seam (decorative)"],
  ["src/components/tracker/panel.tsx", "dim && !open", "zero-counter chip (content, not a control)"],
  ["src/components/tracker/sheet.tsx", "object-top opacity-40", "commander art behind the sheet (decorative)"],
  ["src/components/social/friend-card.tsx", "opacity-[.55]", "stack back-cards behind the friend card (decorative)"],
  ["src/components/decks/tuning-intro.tsx", "grayscale", "card art wash (decorative)"],
  ["src/components/rule-zero/table-closed.tsx", "opacity-55", "closed-table glow (decorative)"],
  ["src/components/rule-zero/table-seat.tsx", "opacity-[.22]", "seat art wash (decorative)"],
  ["src/components/decks/synopsis-stages.tsx", "opacity-[0.55]", "timeline rail (decorative)"],
  ["src/components/release/release-hero.tsx", "opacity-[.32]", "blurred headliner art behind the release hero (decorative)"],
  ["src/components/release/release-lead.tsx", "opacity-[.3]", "blurred headliner art behind the Home release card (decorative)"],
  ["src/components/release/release-takeover.tsx", "opacity-[.35]", "blurred headliner art behind the release-day takeover (decorative)"],
  ["src/components/intake/past-run.tsx", "opacity-[0.55]", "past-run thumbnail (content)"],
  ["src/components/commanders/pending.ts", "PENDING_OPACITY_CLASS", "waiting placeholder dim; retires with PENDING_OPACITY once its readers draw the busy edge (pending-pattern.md)"],
  ["src/components/collection/add-cards-sheet.tsx", "grayscale", "thumbnail of a card out of the list (K8 content)"],
  ["src/components/collection/scan/scanner-view.tsx", "motion-reduce:opacity-45", "reduced-motion progress fill (decorative)"],
  ["src/components/rule-zero/home-log-card.tsx", "[&_img]:opacity-", "seat art on a log tile (content art)"],
  ["src/components/rule-zero/table-game.tsx", "[&_img]:opacity-", "seat art (content art)"],
  ["src/components/rule-zero/table-your-game.tsx", "[&_img]:opacity-", "seat art on a log tile (content art)"],
  ["src/components/social/pod-card.tsx", "blur(34px)", "blurred art wash (decorative)"],
  ["src/components/social/invite-qr.tsx", "opacity-[.28]", "expired QR (content that is out, K8; decision pending)"],
  ["src/components/home/home-tracker-card.tsx", "opacity-[.28]", "card art wash (decorative)"],
  ["src/components/home/lead-story.tsx", "opacity-[.28]", "card art wash (decorative)"],
  ["src/components/rule-zero/home-table-card.tsx", "opacity-[.28]", "card art wash (decorative)"],
];

// opacity-35, opacity-[.45], opacity-[0.45], opacity-[45%], opacity-0.45
const TOKEN = /opacity-(?:\[(\d*\.?\d+)(%?)\]|(\d*\.\d+)|(\d+))/g;
const fraction = (m) => (m[1] !== undefined ? Number(m[1]) / (m[2] ? 100 : 1) : m[3] !== undefined ? Number(m[3]) : Number(m[4]) / 100);

const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f));

const hits = [];
for (const f of files) {
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    for (const m of line.matchAll(TOKEN)) {
      const v = fraction(m);
      if (v < 0.2 || v > 0.65) continue;
      if (m[0] === "opacity-50") continue;
      if (ALLOWED.some(([file, part]) => file === f && line.includes(part))) continue;
      hits.push(`${f}:${i + 1} ${m[0]} (${v})`);
    }
  });
}
if (hits.length === 0) {
  console.log(`no stray dims — ${files.length} files read`);
  process.exit(0);
}
for (const h of hits) console.error(h);
console.error(`\n${hits.length} stray dim(s): an unavailable control dims at opacity-50 only (pending pattern K5). Art or content that is not a control goes in ALLOWED in scripts/check-stray-dims.mjs with its reason.`);
process.exit(1);
