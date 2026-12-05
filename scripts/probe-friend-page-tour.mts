// pnpm probe:friend-page-tour (run: tsx scripts/probe-friend-page-tour.mts): a friend's page tour and its Decks and
// Spares catch-ups (walkthroughs plan, PR F) in a real browser, at 1300x900 and 390x844, on the friend `PROBE_FRIEND_PUBLIC_ID`
// names, else the reader's friend with the lowest public id. Per width:
//   1. with the account's marks reset, the first visit to the friend's page opens the tour on stop 1, and its progress
//      reads `Step 1 of N`, N the stops walked: Wishlist always, Decks only when the friend shares a deck, Spares only
//      when the reader is shown a spare (decisions 19 and 20);
//   2. it walks every stop with Next, in strip order (Decks, Spares, Wishlist), and at each: the lit tab's top is inside
//      the viewport and the card is clear of it (at 390 the card docks below the tab's top edge);
//   3. at 1300 every card sits under its tab (18px under the ring, within 2px; boards P1 to P3 and Q1 to Q3);
//   4. ✕ ends the tour (no scrim) and a reload does not reopen it;
//   5. About › Friends' `Tour a friend's page →` press lands on a friend's page with the tour open and `?tour=1`
//      stripped, and a direct `/friends/<id>?tour=1` replays it;
//   6. the catch-ups: with the tour spent and both catch-up marks null, each open plays at most one lone card
//      (`data-tour-lone`, ✕ labelled `Close to skip`), Decks before Spares (decision 24), each only when that tab was a stop in
//      step 1, and a third open plays nothing.
// Writes only its own account's `user_prefs` marks (friend_page_tour_seen_at, friend_decks_stop_seen_at,
// friend_spares_stop_seen_at), resetting them through `PROBE_DATABASE_URL` (the dev server's database), which is refused
// on production, staging and local-dev by `neon.branch_id`: run it on a scratch branch made from local-dev, with an
// account that has a friend (seed one with scripts/seed-trade-sheet-fixture.mts). Reads the account's own friend links
// there to find the page.
//   PROBE_BASE=http://localhost:3217 PROBE_DATABASE_URL=<the dev server's> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-friend-page-tour.mts
// Fails with any stop's `place` set to "beside-start" in `friend-page-tour.tsx` (check 3), and with the layout's
// catch-up pick returning both (check 6: the second open would play nothing).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { tourCopy } from "../src/lib/copy/discovery";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const ORDER = ["decks", "spares", "wishlist"] as const;
type Stop = (typeof ORDER)[number];
const TARGET: Record<Stop, string> = {
  decks: "tour:friend-decks",
  wishlist: "tour:friend-wishlist",
  spares: "tour:friend-spares",
};
const sql = neon(PROBE_DATABASE_URL);
let userId = "";
let friendPath = "";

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
  userId = await page.evaluate(() => (window as any).Clerk.user.id as string);
}

type Box = { x: number; y: number; w: number; h: number };
const fmt = (b: Box | null) => (b ? `${b.x.toFixed(1)},${b.y.toFixed(1)} ${b.w.toFixed(1)}x${b.h.toFixed(1)}` : "none");
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

type Mark = "null" | "now";
const at = (m: Mark) => (m === "now" ? new Date().toISOString() : null);

/** Sets the three marks. The tab's own spent mark is cleared with them. */
async function setMarks(page: Page, tour: Mark, decks: Mark, spares: Mark) {
  await sql`update user_prefs set
    friend_page_tour_seen_at = ${at(tour)},
    friend_decks_stop_seen_at = ${at(decks)},
    friend_spares_stop_seen_at = ${at(spares)}
    where user_id = ${userId}`;
  await page.evaluate(() => sessionStorage.clear()).catch(() => {});
}

/**
 * A friend's page: `PROBE_FRIEND_PUBLIC_ID` when set (a friend sharing a deck, a wishlist and spares walks every stop;
 * the About fixture's Torin does), else the first of the account's own friend links, read on the probe's own database.
 */
async function findFriend(): Promise<string | null> {
  const named = process.env.PROBE_FRIEND_PUBLIC_ID;
  if (named) {
    const held = await sql`select 1 from friend_links fl join social_profiles sp on sp.user_id = fl.friend_user_id
      where fl.user_id = ${userId} and sp.public_id::text = ${named}`;
    return held.length ? `/friends/${encodeURIComponent(named)}` : null;
  }
  const rows = await sql`select sp.public_id from friend_links fl
    join social_profiles sp on sp.user_id = fl.friend_user_id
    where fl.user_id = ${userId} order by sp.public_id limit 1`;
  return rows.length ? `/friends/${rows[0].public_id as string}` : null;
}

async function visit(page: Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
}

const cardOpens = (page: Page, timeout = 30_000) =>
  page.locator("[data-tour-card]").waitFor({ state: "visible", timeout }).then(() => true, () => false);

/** Target, ring and card for a stop, once the ring and card have finished gliding. */
async function measure(page: Page, stop: Stop) {
  await page.locator(`[data-tour-card="${stop}"]`).waitFor({ state: "visible", timeout: 15_000 });
  return page.evaluate(
    async ({ stop, target }) => {
      const read = () => {
        const box = (el: Element | null) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        };
        const targets = [...document.querySelectorAll(`[data-target="${target}"]`)].filter(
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
    },
    { stop, target: TARGET[stop] },
  );
}

/** Walks the run, returning the stops it showed. */
async function walk(page: Page, label: string, desktop: boolean): Promise<Stop[]> {
  const walked: Stop[] = [];
  let count = 0;
  for (let i = 0; i < ORDER.length; i++) {
    const stop = ((await page.locator("[data-tour-card]").first().getAttribute("data-tour-card")) ?? "") as Stop;
    walked.push(stop);
    const m = await measure(page, stop);
    const { control, ring, card } = m;
    const tag = `${label} stop ${i + 1} (${stop})`;
    if (!control || !ring || !card) {
      check(`${tag} draws target, ring and card`, false, `target ${fmt(control)} ring ${fmt(ring)} card ${fmt(card)}`);
      break;
    }
    check(`${tag} the tab's top is in view`, control.y >= 0 && control.y < m.vh && control.x >= 0 && control.x + control.w <= m.vw + 1, `target ${fmt(control)} in ${m.vw}x${m.vh}`);
    if (desktop) {
      check(`${tag} the card covers none of the tab`, !overlaps(card, control), `card ${fmt(card)}`);
      const gap = card.y - (ring.y + ring.h);
      const room = m.vh - (ring.y + ring.h) >= card.h + 18 + 14;
      if (room) check(`${tag} the card sits 18px under the ring`, Math.abs(gap - 18) <= 2, `gap ${gap.toFixed(1)}`);
    } else {
      check(`${tag} the tab's top edge is in the band above the docked card`, control.y < card.y, `target top ${control.y.toFixed(1)}, card top ${card.y.toFixed(1)}`);
    }
    if (i === 0) {
      const progress = (await page.locator(`[data-tour-card="${stop}"] [role="img"]`).first().getAttribute("aria-label")) ?? "";
      count = Number(progress.match(/^Step 1 of (\d)$/)?.[1] ?? 0);
      check(`${label} the progress reads Step 1 of N`, count >= 1 && count <= 3, progress);
    }
    const finish = page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: "Finish", exact: true });
    if ((await finish.count()) === 1) {
      await finish.click();
      break;
    }
    await page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: "Next", exact: true }).click();
  }
  const inOrder = walked.every((s, i) => i === 0 || ORDER.indexOf(walked[i - 1]) < ORDER.indexOf(s));
  check(`${label} the stops run in strip order`, inOrder, walked.join(" > "));
  check(`${label} Wishlist is always a stop (decision 20)`, walked.includes("wishlist"), walked.join(" > "));
  check(`${label} the count is the stops walked`, count === walked.length, `${count} vs ${walked.length}`);
  const gone = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
  check(`${label} Finish closes the tour`, gone);
  return walked;
}

const skip = (page: Page) =>
  page.locator("[data-tour-card]").first().getByRole("button", { name: "Close to skip", exact: true }).click().catch(() => {});

/** The lone card an open plays, or null when nothing opens. */
async function loneStop(page: Page, label: string): Promise<string | null> {
  const lone = page.locator("[data-tour-card][data-tour-lone]");
  const open = await lone.waitFor({ state: "visible", timeout: 15_000 }).then(() => true, () => false);
  if (!open) return null;
  const stop = await lone.getAttribute("data-tour-card");
  // CATCH-UP.md: the lone card's presses are `Finish alone, at the right`.
  const [card, finish] = await Promise.all([lone.boundingBox(), lone.getByRole("button", { name: tourCopy.finish, exact: true }).boundingBox()]);
  const inset = card && finish ? card.x + card.width - (finish.x + finish.width) : null;
  const lead = card && finish ? finish.x - card.x : null;
  check(`${label} the ${stop} catch-up's Finish sits at the right`, inset !== null && lead !== null && inset < lead, `right inset ${inset?.toFixed(1)}, left ${lead?.toFixed(1)}`);
  await lone.getByRole("button", { name: "Close to skip", exact: true }).click();
  await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
  return stop;
}

async function run(page: Page, label: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const desktop = width >= 768;

  // 1 to 3: the first visit opens once, and the walk.
  await setMarks(page, "null", "null", "null");
  await visit(page, friendPath);
  const opened = await cardOpens(page);
  check(`${label} the first visit opens the tour`, opened);
  if (!opened) return;
  const walked = await walk(page, label, desktop);
  console.log(`NOTE ${label} stops: ${walked.join(", ")}`);

  // 4: ✕ ends it, a reload does not reopen it.
  await setMarks(page, "null", "null", "null");
  await visit(page, friendPath);
  if (await cardOpens(page)) {
    await skip(page);
    const closed = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
    check(`${label} ✕ ends the tour`, closed);
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, friendPath);
    check(`${label} a reload does not reopen it`, !(await cardOpens(page, 3_000)));
  } else check(`${label} the tour reopens after the marks reset`, false);

  // 5: About › Friends' friend-page press, and a direct ask.
  await visit(page, "/about/friends");
  const press = page.locator('main [data-tour-again][href^="/friends/"]');
  check(`${label} About › Friends draws the friend-page press`, (await press.count()) === 1, `${await press.count()} presses`);
  if ((await press.count()) === 1) {
    await press.click();
    await page.waitForURL((u) => u.pathname.startsWith("/friends/"), { timeout: 20_000 });
    check(`${label} the press opens the tour`, await cardOpens(page));
    check(`${label} the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));
    await skip(page);
  }
  await page.evaluate(() => sessionStorage.clear());
  await visit(page, `${friendPath}?tour=1`);
  check(`${label} ${friendPath}?tour=1 replays the tour`, await cardOpens(page));
  await skip(page);

  // 6: the catch-ups, one per open, Decks first.
  const owed = (["decks", "spares"] as const).filter((s) => walked.includes(s));
  await setMarks(page, "now", "null", "null");
  for (let i = 0; i <= owed.length; i++) {
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, friendPath);
    const stop = await loneStop(page, label);
    const want = owed[i] ?? null;
    check(`${label} open ${i + 1} plays ${want ? `the ${want} catch-up alone` : "nothing"}`, stop === want, `played ${stop ?? "nothing"}`);
  }
}

async function main() {
  const [{ id: branch }] = await sql`select current_setting('neon.branch_id', true) as id`;
  assertScratchBranch(branch, "probe:friend-page-tour");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  await context.route("**/sw.js", (route) => route.abort());
  // tsx names the helpers inside `measure`'s page function with an `__name` call the page does not define.
  await context.addInitScript({ content: "window.__name = (f) => f;" });
  const page = await context.newPage();
  try {
    await clerkSetup();
    await signIn(page);
    const found = await findFriend();
    if (!found) throw new Error("This account has no friend: seed one (scripts/seed-trade-sheet-fixture.mts) and run again.");
    friendPath = found;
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
