// probe:foil-tally — the Collection's part-foil tally (foil handoff F1-F5, `design_handoff_the99_shell_motion_foil`).
// Real browser, signed in as the audit account, /collection at 390 (rows), 390 (grid, toggled) and 1300 (grid). A card the reader holds some,
// not all, of in foil shows the glint and the count (F2); a card with every copy foil shows the glint alone.
//
// Claims, per width: (1) at least one part-foil card is on screen and draws a count after its glint; (2) the count is
// the "n" of the spoken "n of m": the surface's accessible name carries ", n of m foil" (or "etched foil"); (3) the
// glint and the count sit 2px apart (+-1) on one line, (4) a tile or row never grows
// sideways for the tally: its own scrollWidth is within 1px of its clientWidth.
//
// Mutation it is built to fail: make `foilTallyOfCounts` (src/lib/collection/foil-tally.ts) always return the glint alone
// (`return { finish }` in place of the part branch): no card draws a count and claim 1 fails.
//
// Card details (same file, per width): the first part-foil card opened draws the glint and the same count beside its owned count.
// Mutation for that: drop the `{tally && <FoilTally …/>}` from `OwnedLine` (card-detail-blocks.tsx, phone) or the `tally` prop on the desktop `MetaField` (card-modal-sheet.tsx).
//
// The film over the art in details (same open): a visible [data-testid='foil-film'] in the dialog on a part-foil card.
// Mutation for that: make `faceFilm` (src/lib/collection/browse.ts) return `soleFoilFinish(printing.finishes)` in place of `heldFoilFinish(...)`.
//
// The film over the art on the Collection grid (foil ruling 2026-12-11, `addendum-part-film`): in a grid view the first six part-foil tiles each
// carry `data-foil` (foil, etched or none) equal to the film their card details draws, so the tile and the dialog it opens agree. The rows draw no art of their own.
// Mutation for that: `soleFoilFinish(printing.finishes)` in place of `heldFoilFinish(...)` in `cardArt` (`browse.ts`): tiles lose a film their details keeps, the claim FAILS.
//
// Read-only: it signs in and reads the page. Needs an audit account holding at least one card in part-foil.
//
//   PROBE_BASE=http://localhost:3101 pnpm probe:foil-tally
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:foil-tally signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const WIDTHS = [
  { label: "phone 390 (rows)", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { label: "phone 390 (grid, toggled)", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, view: "grid" },
  { label: "desktop 1300 (grid)", viewport: { width: 1300, height: 900 } },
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
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  await page.goto(`${BASE}/collection?quick=foil${width.view ? `&view=${width.view}` : ""}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main button [data-testid='foil-mark']", { timeout: 90_000, state: "attached" }).catch(() => {});
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    const out = { tallies: [], whole: 0 };
    for (const g of document.querySelectorAll("main button [data-testid='foil-mark']")) {
      const tally = g.closest("[data-testid='foil-tally']");
      const host = g.closest("button");
      if (!tally) { out.whole += 1; continue; }
      const count = tally.lastElementChild;
      const gr = g.getBoundingClientRect(), cr = count.getBoundingClientRect();
      const label = host.getAttribute("aria-label") ?? host.textContent ?? "";
      out.tallies.push({
        n: count.textContent.trim(),
        spoken: /, (\d+) of (\d+) (etched )?foil/.exec(label)?.slice(1, 3) ?? null,
        gap: cr.left - (gr.left + gr.width),
        dy: Math.abs((cr.top + cr.height / 2) - (gr.top + gr.height / 2)),
        color: getComputedStyle(count).color,
        overflow: host.scrollWidth - host.clientWidth,
      });
    }
    out.muted = getComputedStyle(document.documentElement).getPropertyValue("--fg-muted").trim();
    return out;
  });
  report(seen.tallies.length > 0, "a part-foil card draws a count after its glint", `${seen.tallies.length} tallies, ${seen.whole} glints alone`);
  for (const t of seen.tallies.slice(0, 6)) {
    report(t.spoken && t.spoken[0] === t.n, "the count is the n of the spoken 'n of m'", `count ${t.n}, spoken ${t.spoken?.join(" of ")}`);
    report(t.gap >= 1 && t.gap <= 3.5 && t.dy <= 2, "glint and count sit 2px apart on one line", `gap ${t.gap.toFixed(1)}px, dy ${t.dy.toFixed(1)}px`);
  }
  if (width.label.includes("grid")) {
    // The tile says what card details says: for the first part-foil tiles, the tile's `data-foil` (foil, etched or none) is the film its dialog draws.
    const tileFilm = () => page.evaluate(() => [...document.querySelectorAll("main button")].filter((b) => b.querySelector("[data-testid='foil-tally']")).map((b) => b.querySelector("[data-foil]")?.getAttribute("data-foil") ?? null));
    const films = (await tileFilm()).slice(0, 6);
    let agree = 0, filmed = 0;
    for (let i = 0; i < films.length; i += 1) {
      await page.locator("main button:has([data-testid='foil-tally'])").nth(i).click();
      await page.waitForSelector("[role='dialog'] [data-testid='foil-tally']", { state: "visible", timeout: 30_000 }).catch(() => {});
      await page.waitForTimeout(400);
      const dialogFilm = await page.evaluate(() => [...document.querySelectorAll("[role='dialog'] [data-testid='foil-film']")].find((e) => e.getClientRects().length > 0)?.getAttribute("data-foil") ?? null);
      if (dialogFilm === films[i]) agree += 1;
      if (films[i]) filmed += 1;
      await page.keyboard.press("Escape");
      await page.waitForSelector("[role='dialog']", { state: "detached", timeout: 10_000 }).catch(() => {});
    }
    report(films.length > 0 && agree === films.length, "a part-foil grid tile's data-foil is the film card details draws", `${agree} of ${films.length} agree, ${filmed} filmed`);
  }
  const worst = Math.max(0, ...seen.tallies.map((t) => t.overflow));
  report(worst <= 1, "no tally host grows sideways (every part-foil card on screen)", `worst ${worst}px of ${seen.tallies.length}`);
  // Card details says what the tile says (one rule, `foilTallyOfCounts`): open the first part-foil card and read its owned line.
  if (seen.tallies.length > 0) {
    await page.locator("main button:has([data-testid='foil-tally'])").first().click();
    await page.waitForSelector("[role='dialog'] [data-testid='foil-tally']", { state: "visible", timeout: 30_000 }).catch(() => {});
    // The VISIBLE tally in the dialog: the phone's owned line or the desktop's "You own" field (the other is display:none).
    const det = await page.evaluate(() => {
      const t = [...document.querySelectorAll("[role='dialog'] [data-testid='foil-tally']")].find((e) => e.getClientRects().length > 0);
      // The FILM over the art (not the chip): a part-foil card opens with the film an all-foil card gets, on the layout in view.
      const film = [...document.querySelectorAll("[role='dialog'] [data-testid='foil-film']")].find((e) => e.getClientRects().length > 0);
      return { glint: !!t?.querySelector("[data-testid='foil-mark']"), count: t?.lastElementChild?.textContent.trim() ?? null, film: film?.getAttribute("data-foil") ?? null };
    });
    report(det.film === "foil" || det.film === "etched", "card details lays the foil film over the art of a part-foil card", `film ${det.film}`);
    report(det.glint, "card details draws the glint on a part-foil card (owned line on the phone, You own on desktop)");
    report(det.count !== null && det.count === seen.tallies[0].n, "details counts the same foil copies as the tile", `tile ${seen.tallies[0].n}, details ${det.count}`);
  }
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
