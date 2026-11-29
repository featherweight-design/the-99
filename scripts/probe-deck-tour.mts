// pnpm probe:deck-tour (run: tsx scripts/probe-deck-tour.mts): the deck page's tour (walkthroughs plan, PR D) in a
// real browser, at 1300x900 and 390x844, taken again from About › Decks' head press. Per width:
//   1. About › Decks draws the press (`[data-tour-again]`) and pressing it lands on `/decks/<latest>` with the tour open
//      on its first drawn stop, the `?tour=1` stripped from the address bar;
//   2. it walks every stop with Next, in page order (next step, Recommended mix, Your deck, Analysis, Tuning, Games; a
//      finished deck draws no next step, decision 3), and at each one: the ring sits on the lit control (the control's
//      box plus the slot's 5px of room, within 2px), the lit control's top is inside the viewport (decision 13), and the
//      card covers none of it;
//   3. at 1300 each card sits under its control (its top 18px below the ring, within 2px) and keeps 14px from the
//      frame, unless the control is too tall to leave room under it; at 390 it docks below the control;
//   4. the four tabs are always stops, and Finish closes the tour and leaves no scrim.
// Writes once: a retake opens whatever the stamp says, and its spend stamps `user_prefs.deck_tour_seen_at` while it is
// null. Run it on a scratch branch made from local-dev, never local-dev itself:
// `PROBE_DATABASE_URL`, the dev server's database, is refused on production, staging and local-dev by `neon.branch_id`. With an account that has a deck.
//   PROBE_BASE=http://localhost:3217 PROBE_DATABASE_URL=<the dev server's> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-deck-tour.mts
// Fails with the tab targets left off `BuilderTabs` (builder-shell's `targets=`): check 4, with no tab stop drawn.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const ORDER = ["next", "mix", "deck", "analysis", "tuning", "games"] as const;
const TABS = ["deck", "analysis", "tuning", "games"];

let failed = 0;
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
      const targets = [...document.querySelectorAll(`[data-target="tour:deck-${stop}"]`)].filter(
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
  await page.goto(`${BASE}/about/decks`, { waitUntil: "networkidle" });
  const press = page.locator("main [data-tour-again]");
  check(`${label} About › Decks draws the tour press`, (await press.count()) === 1, `${await press.count()} presses`);
  if ((await press.count()) !== 1) return;
  const href = (await press.getAttribute("href")) ?? "";
  await press.click();
  const deckPath = href.split("?")[0];
  await page.waitForURL((u) => u.pathname === deckPath, { timeout: 20_000 });
  const opened = await page
    .locator("[data-tour-card]")
    .waitFor({ state: "visible", timeout: 30_000 })
    .then(() => true, () => false);
  check(`${label} the press opens the tour on ${deckPath.replace(/[0-9a-f-]{36}/, "<latest>")}`, opened);
  if (!opened) return;
  check(`${label} the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));

  const walked: string[] = [];
  for (let i = 0; i < ORDER.length; i++) {
    const stop = (await page.locator("[data-tour-card]").getAttribute("data-tour-card")) ?? "";
    walked.push(stop);
    const m = await measure(page, stop);
    const { control, ring, card } = m;
    if (!control || !ring || !card) {
      check(`${label} stop ${i + 1} (${stop}) draws control, ring and card`, false, `control ${fmt(control)} ring ${fmt(ring)} card ${fmt(card)}`);
      break;
    }
    const off = Math.max(Math.abs(ring.x - (control.x - 5)), Math.abs(ring.y - (control.y - 5)), Math.abs(ring.w - (control.w + 10)), Math.abs(ring.h - (control.h + 10)));
    check(`${label} stop ${i + 1} (${stop}) the ring sits on the control`, off <= 2, `control ${fmt(control)} ring ${fmt(ring)}`);
    const inside = control.x >= 0 && control.y >= 0 && control.x + control.w <= m.vw && control.y < m.vh;
    check(`${label} stop ${i + 1} (${stop}) the control is in view`, inside, `control ${fmt(control)} in ${m.vw}x${m.vh}`);
    check(`${label} stop ${i + 1} (${stop}) the card covers none of the control`, !overlaps(card, control), `card ${fmt(card)}`);
    if (desktop) {
      const gap = card.y - (ring.y + ring.h);
      const room = m.vh - (ring.y + ring.h) >= card.h + 18 + 14;
      if (room) check(`${label} stop ${i + 1} (${stop}) the card sits 18px under the ring`, Math.abs(gap - 18) <= 2, `gap ${gap.toFixed(1)}`);
      const frame = Math.min(card.x, m.vw - (card.x + card.w), card.y, m.vh - (card.y + card.h));
      check(`${label} stop ${i + 1} (${stop}) the card keeps 14px from the frame`, frame >= 13.5, `least ${frame.toFixed(1)}`);
    } else {
      check(`${label} stop ${i + 1} (${stop}) the card docks below the control`, card.y > ring.y + ring.h, `card top ${card.y.toFixed(1)}, ring foot ${(ring.y + ring.h).toFixed(1)}`);
    }
    // Hugh's walkthrough (2026-11-29): stop 1 ends on "Close to skip" alone, and no later card carries a foot line.
    {
      const words = (await page.locator(`[data-tour-card="${stop}"]`).first().textContent()) ?? "";
      const foot = /stops? ·|See this tour again|skips the tour/.test(words);
      check(`${label} stop ${i + 1} (${stop}) ${i === 0 ? "carries only the Close to skip foot" : "ends at its buttons, with no foot"}`, i === 0 ? words.includes("Close to skip") && !foot : !words.includes("Close to skip") && !foot, words.slice(-120));
    }
    const finish = page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: "Finish", exact: true });
    if ((await finish.count()) === 1) {
      await finish.click();
      break;
    }
    await page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: "Next", exact: true }).click();
  }
  const inOrder = walked.every((s, i) => i === 0 || ORDER.indexOf(s as (typeof ORDER)[number]) > ORDER.indexOf(walked[i - 1] as (typeof ORDER)[number]));
  check(`${label} the stops run in page order`, inOrder, walked.join(" > "));
  check(`${label} the four tabs are stops`, TABS.every((t) => walked.includes(t)), walked.join(" > "));
  const gone = await page
    .locator("[data-tour-scrim]")
    .waitFor({ state: "detached", timeout: 5_000 })
    .then(() => true, () => false);
  check(`${label} Finish closes the tour`, gone);
}

async function main() {
  // The spend writes through the dev server: `PROBE_DATABASE_URL` is the database it was started on, refused on
  // production, staging and local-dev before the first press.
  const [{ id: branch }] = await neon(PROBE_DATABASE_URL)`select current_setting('neon.branch_id', true) as id`;
  assertScratchBranch(branch, "probe:deck-tour");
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
    await run(page, "@1300", 1300, 900);
    await run(page, "@390", 390, 844);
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
