// probe:deck-part-foil — the deck page's part-foil tally (issue #3847, foil handoff F2/Q1).
// Real browser, signed in as the audit account, one deck at 390 and 1300. A line the reader holds some, not all, of in foil
// shows the glint and the count on the deck's tile and on its list row; one line (the first part-foil it finds) is measured.
//
// Claims, per width: (1) at least one part-foil mark draws a count after its glint (tile on the grid view, row on the list view);
// (2) the count is the "n" of the spoken "n of m foil" (tile label) or "n of your m copies are foil" (row description); (3) glint and count sit 2px
// apart (+-1) on one line; (4) the host never grows sideways for the tally.
//
// Mutation it fails: make `foilCopies` never reach the deck line (drop the `foilCopies` spread in src/lib/decks/read.ts):
// no deck card draws a count and claim 1 fails.
//
// Read-only. Needs PROBE_DECK = a deck id of the audit account holding a line with ×N and fewer than N foil copies.
//
//   PROBE_DECK=<deck id> PROBE_BASE=http://localhost:3147 pnpm probe:deck-part-foil
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:deck-part-foil signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const DECK = process.env.PROBE_DECK;
if (!DECK) { console.error("probe:deck-part-foil needs PROBE_DECK=<deck id>."); process.exit(2); }
const WIDTHS = [
  { label: "phone 390, card view", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, view: "card" },
  { label: "phone 390, list view", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, view: "list" },
  { label: "desktop 1300, card view", viewport: { width: 1300, height: 900 }, view: "card" },
  { label: "desktop 1300, list view", viewport: { width: 1300, height: 900 }, view: "list" },
];

let failures = 0;
function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " ok " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  await page.evaluate(async (email) => {
    const s = window.Clerk.client.signIn;
    let a = await s.create({ identifier: email });
    if (a.status !== "complete") {
      const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
      await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
      a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
    }
    if (a.status !== "complete") throw new Error(`sign-in status ${a.status}`);
    await window.Clerk.setActive({ session: a.createdSessionId });
  }, EMAIL);
  const state = await context.storageState();
  await context.close();
  return state;
}


async function run(browser, state, width) {
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  await context.addInitScript((v) => { try { localStorage.setItem("the99:deck-view", v); } catch {} }, width.view);
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  await page.goto(`${BASE}/decks/${DECK}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main [data-testid='foil-mark']", { timeout: 120_000, state: "attached" }).catch(() => {});
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    const out = { tallies: [], whole: 0 };
    for (const g of document.querySelectorAll("main [data-testid='foil-mark']")) {
      const tally = g.closest("[data-testid='foil-tally']");
      if (!tally) { out.whole += 1; continue; }
      const host = g.closest("[data-decklist-row], li") ?? tally.parentElement;
      const count = tally.lastElementChild;
      const gr = g.getBoundingClientRect(), cr = count.getBoundingClientRect();
      const said = `${host.querySelector("button[aria-label]")?.getAttribute("aria-label") ?? ""} ${host.textContent ?? ""}`;
      out.tallies.push({
        n: count.textContent.trim(),
        spoken: /(\d+) of (?:your )?(\d+) (?:copies (?:is|are) )?(?:etched |foil)/.exec(said)?.slice(1, 3) ?? null,
        gap: cr.left - (gr.left + gr.width),
        dy: Math.abs((cr.top + cr.height / 2) - (gr.top + gr.height / 2)),
        overflow: host.scrollWidth - host.clientWidth,
      });
    }
    return out;
  });
  report(seen.tallies.length > 0, "a part-foil line draws a count after its glint", `${seen.tallies.length} tallies, ${seen.whole} glints alone`);
  for (const t of seen.tallies.slice(0, 6)) {
    report(t.spoken && t.spoken[0] === t.n, "the count is the n of the spoken 'n of m'", `count ${t.n}, spoken ${t.spoken?.join(" of ")}`);
    report(t.gap >= 1 && t.gap <= 3.5 && t.dy <= 2, "glint and count sit 2px apart on one line", `gap ${t.gap.toFixed(1)}px, dy ${t.dy.toFixed(1)}px`);
  }
  const worst = Math.max(0, ...seen.tallies.map((t) => t.overflow));
  report(worst <= 1, "no host grows sideways for the tally", `worst ${worst}px of ${seen.tallies.length}`);
  await context.close();
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  const state = await signIn(browser);
  for (const width of WIDTHS) await run(browser, state, width);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
