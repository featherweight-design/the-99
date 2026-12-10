// pnpm probe:collection-tour (run: tsx scripts/probe-collection-tour.mts): Collection's tour (walkthroughs plan, PR C)
// (seven stops, Update collection last, update home T1) and the Update catch-up (T2) in a real browser, at 1300x900,
// 390x844 and 360x780, taken again from About › Collection's head press. Per width:
//   1. About › Collection draws the press (`[data-tour-again]`) and pressing it lands on `/collection` with the tour
//      open on stop 1, the `?tour=1` stripped from the address bar;
//   2. it walks every stop with Next, and at each one: the ring sits on the lit control (the control's box plus the
//      slot's 5px of room, within 2px), the lit control is wholly inside the viewport (decision 13: a stop brings its
//      control into view, sideways too on the phone's scrolled strip), and the card covers none of it;
//   3. at 1300 each card sits under its control (decision 13's `under`: its top 18px below the ring, within 2px) and
//      keeps 14px from the frame; at 390 it docks above the tab bar, below the strip;
//   4. Finish closes the tour and leaves no scrim.
// Writes once: a retake opens whatever the stamp says, and its spend stamps `user_prefs.collection_tour_seen_at` while
// it is null. Run it on a scratch branch made from local-dev, never local-dev itself:
// `PROBE_DATABASE_URL`, the dev server's database, is refused on production, staging and local-dev by `neon.branch_id`. With an account that has cards in.
//   PROBE_BASE=http://localhost:3217 PROBE_DATABASE_URL=<the dev server's> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-collection-tour.mts
// Fails with the stops placed `beside`: check 3 on every desktop stop, and stop 6's card over `Add +`.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const STOPS = ["cards", "sets", "proxies", "history", "wishlist", "add", "update"] as const;

let failed = 0;
let USER_ID = "";
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page: Page): Promise<void> {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as any).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = (window as any).Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await (window as any).Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

type Box = { x: number; y: number; w: number; h: number };
const fmt = (b: Box | null) => (b ? `${b.x.toFixed(1)},${b.y.toFixed(1)} ${b.w.toFixed(1)}x${b.h.toFixed(1)}` : "none");
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The lit control, the ring and the card, once the ring has finished gliding to this stop. */
async function measure(page: Page, stop: string) {
  await page.locator(`[data-tour-card="${stop}"]`).waitFor({ state: "visible", timeout: 15_000 });
  // The ring and the card glide 240ms; the stop's reveal scrolls the strip. Wait for two frames with nothing moving.
  return page.evaluate(async (stop) => {
    const read = () => {
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      // Both Add buttons carry the target; only one has layout at a width.
      const targets = [...document.querySelectorAll(`[data-target="tour:collection-${stop}"]`)].filter(
        (el) => (el as HTMLElement).getClientRects().length > 0 && el.getBoundingClientRect().width > 0,
      );
      return { control: box(targets[0] ?? null), ring: box(document.querySelector("[data-tour-ring]")), card: box(document.querySelector(`[data-tour-card="${stop}"]`)) };
    };
    let last = JSON.stringify(read());
    for (let still = 0, i = 0; still < 6 && i < 120; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const now = JSON.stringify(read());
      still = now === last ? still + 1 : 0;
      last = now;
    }
    return { ...read(), vw: window.innerWidth, vh: window.innerHeight };
  }, stop);
}

async function run(page: Page, label: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const desktop = width >= 768;
  await page.goto(`${BASE}/about/collection`, { waitUntil: "networkidle" });
  const press = page.locator("main [data-tour-again]");
  check(`${label} About › Collection draws the tour press`, (await press.count()) === 1, `${await press.count()} presses`);
  if ((await press.count()) !== 1) return;
  await press.click();
  await page.waitForURL((u) => u.pathname === "/collection", { timeout: 20_000 });
  const opened = await page
    .getByRole("dialog", { name: "Everything you own", exact: true })
    .waitFor({ state: "visible", timeout: 20_000 })
    .then(() => true, () => false);
  check(`${label} the press opens the tour on stop 1`, opened);
  if (!opened) return;
  check(`${label} the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));

  for (const [i, stop] of STOPS.entries()) {
    const m = await measure(page, stop);
    const { control, ring, card } = m;
    if (!control || !ring || !card) {
      check(`${label} stop ${i + 1} (${stop}) draws control, ring and card`, false, `control ${fmt(control)} ring ${fmt(ring)} card ${fmt(card)}`);
      break;
    }
    // The ring keeps 6px from the frame, so a control at the screen's edge draws a ring clamped in from its 5px halo.
    const left = Math.max(control.x - 5, 6);
    const right = Math.min(control.x + control.w + 5, m.vw - 6);
    const off = Math.max(Math.abs(ring.x - left), Math.abs(ring.y - (control.y - 5)), Math.abs(ring.x + ring.w - right), Math.abs(ring.h - (control.h + 10)));
    check(`${label} stop ${i + 1} (${stop}) the ring sits on the control`, off <= 2, `control ${fmt(control)} ring ${fmt(ring)}`);
    const inside = control.x >= 0 && control.y >= 0 && control.x + control.w <= m.vw && control.y + control.h <= m.vh;
    check(`${label} stop ${i + 1} (${stop}) the control is wholly in view`, inside, `control ${fmt(control)} in ${m.vw}x${m.vh}`);
    check(`${label} stop ${i + 1} (${stop}) the card covers none of the control`, !overlaps(card, control), `card ${fmt(card)}`);
    if (desktop) {
      const gap = card.y - (ring.y + ring.h);
      check(`${label} stop ${i + 1} (${stop}) the card sits 18px under the ring`, Math.abs(gap - 18) <= 2, `gap ${gap.toFixed(1)}`);
      const frame = Math.min(card.x, m.vw - (card.x + card.w), card.y, m.vh - (card.y + card.h));
      check(`${label} stop ${i + 1} (${stop}) the card keeps 14px from the frame`, frame >= 13.5, `least ${frame.toFixed(1)}`);
    } else {
      check(`${label} stop ${i + 1} (${stop}) the card docks below the strip`, card.y > ring.y + ring.h, `card top ${card.y.toFixed(1)}, ring foot ${(ring.y + ring.h).toFixed(1)}`);
    }
    // Discovery r4: no card carries a foot line, stop 1 included; the ✕ (named Close to skip) is the way out.
    {
      const words = (await page.locator(`[data-tour-card="${stop}"]`).first().textContent()) ?? "";
      const foot = /stops? ·|See this tour again|skips the tour/.test(words);
      check(`${label} stop ${i + 1} (${stop}) ends at its buttons, with no foot`, !words.includes("Close to skip") && !foot, words.slice(-120));
    }
    const next = page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: i === STOPS.length - 1 ? "Finish" : "Next", exact: true });
    await next.click();
  }
  const gone = await page
    .locator("[data-tour-scrim]")
    .waitFor({ state: "detached", timeout: 5_000 })
    .then(() => true, () => false);
  check(`${label} Finish closes the tour`, gone);
}

/** T2: the tour spent and the Update mark null plays Update alone on the lone card; its close stamps nothing more. */
async function catchUp(page: Page, label: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const sql = neon(PROBE_DATABASE_URL);
  await sql`update user_prefs set collection_tour_seen_at = coalesce(collection_tour_seen_at, now()), collection_update_stop_seen_at = null where user_id = ${USER_ID}`;
  // The tab remembers a spend in sessionStorage (`PageTour`), so a second catch-up in this tab needs it forgotten.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });
  const dialog = page.getByRole("dialog", { name: "Bring in a newer file", exact: true });
  const opened = await dialog.waitFor({ state: "visible", timeout: 20_000 }).then(() => true, () => false);
  check(`${label} the catch-up plays Update alone`, opened);
  if (!opened) {
    await page.screenshot({ path: `${process.env.PROBE_SHOTS ?? "."}/catchup-fail-${label.replace("@", "")}.png` });
    return;
  }
  const words = (await dialog.textContent()) ?? "";
  check(`${label} the catch-up is the lone card (New kicker, no Next)`, /New/.test(words) && (await dialog.getByRole("button", { name: "Next", exact: true }).count()) === 0, words.slice(0, 80));
  const m = await measure(page, "update");
  check(`${label} the catch-up lights the control and the card covers none of it`, !!m.control && !!m.card && !overlaps(m.card, m.control), `control ${fmt(m.control)} card ${fmt(m.card)}`);
  await page.screenshot({ path: `${process.env.PROBE_SHOTS ?? "."}/catchup-${label.replace("@", "")}.png` });
  await dialog.getByRole("button", { name: "Finish", exact: true }).click();
  const [row] = await sql`select collection_update_stop_seen_at as at from user_prefs where user_id = ${USER_ID}`;
  check(`${label} the catch-up claimed its own mark`, row?.at != null);
  await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });
  await page.waitForTimeout(3000);
  check(`${label} a later visit plays nothing`, (await page.getByRole("dialog").count()) === 0);
}

async function main() {
  // The spend writes through the dev server: `PROBE_DATABASE_URL` is the database it was started on, refused on
  // production, staging and local-dev before the first press.
  const [{ id: branch }] = await neon(PROBE_DATABASE_URL)`select current_setting('neon.branch_id', true) as id`;
  assertScratchBranch(branch, "probe:collection-tour");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  // Service workers off, so a cached shell never stands in for the route.
  await context.route("**/sw.js", (route) => route.abort());
  // tsx names the helpers inside `measure`'s page function with an `__name` call the page does not define.
  await context.addInitScript({ content: "window.__name = (f) => f;" });
  const page = await context.newPage();
  try {
    await clerkSetup();
    await signIn(page);
    USER_ID = await page.evaluate(() => (window as any).Clerk.user.id as string);
    await run(page, "@1300", 1300, 900);
    await run(page, "@390", 390, 844);
    await run(page, "@360", 360, 780);
    for (const [label, w, h] of [["@1300", 1300, 900], ["@390", 390, 844], ["@360", 360, 780]] as const) await catchUp(page, label, w, h);
  } finally {
    await browser.close();
  }
  console.log(failed ? `\n${failed} FAILED` : "\nALL PASS");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
