// pnpm probe:commanders-tour (run: tsx scripts/probe-commanders-tour.mts): Commanders' tour (discovery r4,
// `design_handoff_the99_discovery_onboarding/r4/README.md` › Commanders page tour) in a real browser, at 1300x900 and
// 390x844. Per width:
//   1. with the account's mark reset, the first open of a Commanders tab opens the tour on Discover, whichever tab it is
//      (For you here: the layout mounts it, so it plays on any tab), with progress `Step 1 of 2`;
//   2. it walks Discover then Help me choose with Next and ends on Finish, and at each stop: the lit tab is in view and
//      the card covers none of it; at 1300 the card sits 18px under the ring (within 2px); at 390 the card docks below
//      the tab and inside the viewport;
//   3. the tour's mark is stamped, and a reload opens nothing;
//   4. ✕ ends a fresh run (no scrim);
//   5. About › Commanders' `Take the tour →` lands on /commanders/discover with the tour open and `?tour=1` stripped.
// Writes only its own account's `user_prefs.commanders_tour_seen_at`, resetting it through `PROBE_DATABASE_URL` (the dev
// server's database), which is refused on production, staging and local-dev by `neon.branch_id`: run it on a scratch
// branch made from local-dev, with an account that has cards (the tour is gated on uniqueCards > 0).
//   PROBE_BASE=http://localhost:3142 PROBE_DATABASE_URL=<the dev server's> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-commanders-tour.mts
// Fails with a stop's `place` set to "beside-start" in `commanders-tour.tsx` (check 2 at 1300), and with the tour mounted
// in the Discover page instead of the layout (check 1: For you opens nothing).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { tourCopy, tourAgainCopy } from "../src/lib/copy/discovery";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const ORDER = ["discover", "choose"] as const;
type Stop = (typeof ORDER)[number];
const TARGET: Record<Stop, string> = { discover: "tour:commanders-discover", choose: "tour:commanders-choose" };
const sql = neon(PROBE_DATABASE_URL);
let userId = "";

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

async function resetMark(page: Page) {
  await sql`insert into user_prefs (user_id) values (${userId}) on conflict (user_id) do nothing`;
  await sql`update user_prefs set commanders_tour_seen_at = null where user_id = ${userId}`;
  await page.evaluate(() => sessionStorage.clear()).catch(() => {});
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

async function walk(page: Page, label: string, desktop: boolean) {
  const walked: string[] = [];
  for (let i = 0; i < ORDER.length; i++) {
    const stop = ((await page.locator("[data-tour-card]").first().getAttribute("data-tour-card")) ?? "") as Stop;
    walked.push(stop);
    const m = await measure(page, stop);
    const { control, ring, card } = m;
    const tag = `${label} stop ${i + 1} (${stop})`;
    if (!control || !ring || !card) {
      check(`${tag} draws target, ring and card`, false, `target ${fmt(control)} ring ${fmt(ring)} card ${fmt(card)}`);
      return walked;
    }
    check(`${tag} the tab is in view`, control.y >= 0 && control.y < m.vh && control.x >= 0 && control.x + control.w <= m.vw + 1, `target ${fmt(control)} in ${m.vw}x${m.vh}`);
    check(`${tag} the card covers none of the tab`, !overlaps(card, control), `card ${fmt(card)} target ${fmt(control)}`);
    if (desktop) {
      const gap = card.y - (ring.y + ring.h);
      check(`${tag} the card sits 18px under the ring`, Math.abs(gap - 18) <= 2, `gap ${gap.toFixed(1)}`);
    } else {
      check(`${tag} the card docks below the tab, inside the viewport`, control.y + control.h < card.y && card.y + card.h <= m.vh + 1, `tab bottom ${(control.y + control.h).toFixed(1)}, card ${fmt(card)}`);
    }
    if (i === 0) {
      const progress = (await page.locator(`[data-tour-card="${stop}"] [role="img"]`).first().getAttribute("aria-label")) ?? "";
      check(`${label} the progress reads Step 1 of 2`, progress === "Step 1 of 2", progress);
    }
    const finish = page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: tourCopy.finish, exact: true });
    if ((await finish.count()) === 1) {
      await finish.click();
      break;
    }
    await page.locator(`[data-tour-card="${stop}"]`).getByRole("button", { name: tourCopy.next, exact: true }).click();
  }
  check(`${label} the stops are Discover then Help me choose`, walked.join(">") === ORDER.join(">"), walked.join(" > "));
  const gone = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
  check(`${label} Finish closes the tour`, gone);
  return walked;
}

const skip = (page: Page) =>
  page.locator("[data-tour-card]").first().getByRole("button", { name: tourCopy.skip, exact: true }).click().catch(() => {});

async function run(page: Page, label: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const desktop = width >= 768;

  // 1 and 2: the first open of a tab that is not a stop (For you) opens the tour on Discover, and the walk.
  await resetMark(page);
  await visit(page, "/commanders");
  const opened = await cardOpens(page);
  check(`${label} the first open of For you opens the tour`, opened);
  if (!opened) return;
  await walk(page, label, desktop);

  // 3: stamped once, and a reload opens nothing.
  const [row] = await sql`select commanders_tour_seen_at is not null as seen from user_prefs where user_id = ${userId}`;
  check(`${label} the tour's mark is stamped`, row?.seen === true);
  await page.evaluate(() => sessionStorage.clear());
  await visit(page, "/commanders/discover");
  check(`${label} a reload opens nothing`, !(await cardOpens(page, 3_000)));

  // 4: ✕ ends a fresh run.
  await resetMark(page);
  await visit(page, "/commanders/choose");
  if (await cardOpens(page)) {
    await skip(page);
    const closed = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
    check(`${label} ✕ ends the tour`, closed);
  } else check(`${label} the tour reopens after the mark resets`, false);

  // 5: About › Commanders' press.
  await visit(page, "/about/commanders");
  const press = page.locator("main [data-tour-again]").filter({ hasText: tourAgainCopy.aboutPress });
  check(`${label} About › Commanders draws Take the tour →`, (await press.count()) === 1, `${await press.count()} presses`);
  if ((await press.count()) === 1) {
    await press.click();
    await page.waitForURL((u) => u.pathname === "/commanders/discover", { timeout: 20_000 });
    check(`${label} the press opens the tour`, await cardOpens(page));
    check(`${label} the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));
    await skip(page);
  }
}

async function main() {
  const [{ id: branch }] = await sql`select current_setting('neon.branch_id', true) as id`;
  assertScratchBranch(branch, "probe:commanders-tour");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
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
