// pnpm probe:friends-tour (run: tsx scripts/probe-friends-tour.mts): the Friends page's tour and its Pods catch-up
// (walkthroughs plan, PR E) in a real browser, at 1300x900 and 390x844. Per width:
//   1. with the account's marks reset, the first visit to /friends opens the tour on stop 1, and its progress reads
//      `Step 1 of N` with N = 5 where Pods is drawn (the reader has a friend or a pod) and 4 where it is not;
//   2. it walks every stop with Next, in page order (head, Add a friend, requests, friends, Pods), and at each: the
//      lit target's top is inside the viewport and the card is clear of it (at 390 the card docks below the target's
//      top edge, which sits in the band above it);
//   3. at 1300 the head, Add a friend and Pods cards sit under their target (18px under the ring, within 2px; a Pods
//      pane too tall to fit the card under puts it 24px beside, either side) and the requests and friends cards sit beside theirs (left edge >= the section's right + 22, top level with the
//      section's within 2px unless the card is clamped to the frame);
//   4. ✕ ends the tour (no scrim) and a reload does not reopen it;
//   5. About › Friends' `Take the tour →` press lands on `/friends` with the tour open and `?tour=1` stripped, and a
//      direct `/friends?tour=1` replays it;
//   6. the Pods catch-up: with the tour spent and the Pods mark null, a reader who has a friend or pod sees one lone
//      card (`data-tour-lone`, kicker `New · Friends`, ✕ labelled `Close`) over Pods, and a reload does not reopen it.
//      Skipped, with a note, on an account with no friend and no pod (Pods is not drawn): use an account that has one.
// Writes only its own account's `user_prefs` marks (friends_tour_seen_at, pods_stop_seen_at), resetting them through
// `PROBE_DATABASE_URL` (the dev server's database), which is refused on production, staging and local-dev by
// `neon.branch_id`: run it on a scratch branch made from local-dev. Run once with an account that has no friend and no
// pod (four stops) and once with one that has a friend (five stops, the catch-up); the stop-count check reads which.
//   PROBE_BASE=http://localhost:3217 PROBE_DATABASE_URL=<the dev server's> E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app tsx scripts/probe-friends-tour.mts
// Fails with the requests stop's `place` set to "under" in `friends-tour.tsx`: check 3 fails for the requests (and the
// friends) stop at 1300.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { socialCopy } from "../src/lib/copy/social";

const { E2E_AUDIT_USER_EMAIL: EMAIL, PROBE_DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "PROBE_DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const ORDER = ["head", "add", "requests", "friends", "pods"] as const;
type Stop = (typeof ORDER)[number];
const TARGET: Record<Stop, string> = {
  head: "tour:friends-head",
  add: "tour:friends-add",
  requests: "tour:friends-requests",
  friends: "tour:friends-list",
  pods: "tour:friends-pods",
};
const BESIDE: ReadonlySet<Stop> = new Set(["requests", "friends"]);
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

/** Sets the two marks: `friends` and `pods` are "null" or "now". The tab's own spent mark is cleared with them. */
async function setMarks(page: Page, friends: "null" | "now", pods: "null" | "now") {
  await sql`update user_prefs set
    friends_tour_seen_at = ${friends === "now" ? new Date().toISOString() : null},
    pods_stop_seen_at = ${pods === "now" ? new Date().toISOString() : null}
    where user_id = ${userId}`;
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
    async ({ stop, target, invite }) => {
      const read = () => {
        const box = (el: Element | null) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        };
        // Add a friend lights the press itself, registered by its ref (no `data-target` box): found by its label.
        const found = invite
          ? [...document.querySelectorAll("main button")].filter((el) => invite.includes(el.textContent?.trim() ?? ""))
          : [...document.querySelectorAll(`[data-target="${target}"]`)];
        const targets = found.filter(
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
    { stop, target: TARGET[stop], invite: stop === "add" ? ([socialCopy.page.invite, socialCopy.page.invitePending] as string[]) : null },
  );
}

/** Whether Pods is drawn here: the reader has a friend or a pod. */
const podsDrawn = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-target="tour:friends-pods"]')].some((el) => el.getBoundingClientRect().width > 0));

async function walk(page: Page, label: string, desktop: boolean, expectPods: boolean) {
  const expected = ORDER.filter((s) => expectPods || s !== "pods");
  const walked: Stop[] = [];
  for (let i = 0; i < expected.length; i++) {
    const stop = ((await page.locator("[data-tour-card]").first().getAttribute("data-tour-card")) ?? "") as Stop;
    walked.push(stop);
    const m = await measure(page, stop);
    const { control, ring, card } = m;
    const tag = `${label} stop ${i + 1} (${stop})`;
    if (!control || !ring || !card) {
      check(`${tag} draws target, ring and card`, false, `target ${fmt(control)} ring ${fmt(ring)} card ${fmt(card)}`);
      break;
    }
    check(`${tag} the target's top is in view`, control.y >= -1 && control.y < m.vh && control.x >= 0 && control.x + control.w <= m.vw + 1, `target ${fmt(control)} in ${m.vw}x${m.vh}`);
    if (desktop) {
      check(`${tag} the card covers none of the target`, !overlaps(card, control), `card ${fmt(card)}`);
      if (BESIDE.has(stop)) {
        const clamped = card.y + card.h > m.vh - 14 - 0.5;
        const right = control.x + control.w;
        check(`${tag} the card sits beside the section (24px right)`, card.x >= right + 22, `card left ${card.x.toFixed(1)}, section right ${right.toFixed(1)}`);
        if (!clamped) check(`${tag} the card's top is level with the section's`, Math.abs(card.y - control.y) <= 2, `card top ${card.y.toFixed(1)}, section top ${control.y.toFixed(1)}`);
      } else if (control.h + 23 + card.h > m.vh - 28) {
        // Too tall to fit the card under at any scroll (Pods with the fixture's pods): 24px beside it, either side.
        const beside = card.x >= control.x + control.w + 22 || card.x + card.w <= control.x - 22;
        check(`${tag} the card sits beside the tall target (24px off either side)`, beside, `card ${fmt(card)}, target ${fmt(control)}`);
      } else {
        const gap = card.y - (ring.y + ring.h);
        const room = m.vh - (ring.y + ring.h) >= card.h + 18 + 14;
        if (room) check(`${tag} the card sits 18px under the ring`, Math.abs(gap - 18) <= 2, `gap ${gap.toFixed(1)}`);
      }
    } else {
      check(`${tag} the target's top edge is in the band above the docked card`, control.y < card.y, `target top ${control.y.toFixed(1)}, card top ${card.y.toFixed(1)}`);
    }
    if (i === 0) {
      const progress = (await page.locator(`[data-tour-card="${stop}"] [role="img"]`).first().getAttribute("aria-label")) ?? "";
      check(`${label} the stop count reads ${expected.length}`, progress === `Step 1 of ${expected.length}`, progress);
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
  check(`${label} the stops run in page order`, walked.join(",") === expected.join(","), walked.join(" > "));
  const gone = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
  check(`${label} Finish closes the tour`, gone);
}

async function run(page: Page, label: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const desktop = width >= 768;

  // 1 and 2/3: the first visit opens once, and the walk.
  await setMarks(page, "null", "null");
  await visit(page, "/friends");
  const opened = await cardOpens(page);
  check(`${label} the first visit opens the tour`, opened);
  if (!opened) return;
  const expectPods = await podsDrawn(page);
  console.log(`NOTE ${label} Pods is ${expectPods ? "drawn (a friend or pod)" : "not drawn (new account)"}`);
  await walk(page, label, desktop, expectPods);

  // 4: ✕ ends it, a reload does not reopen it.
  await setMarks(page, "null", "null");
  await visit(page, "/friends");
  if (await cardOpens(page)) {
    await page.locator("[data-tour-card]").first().getByRole("button", { name: "Skip the tour", exact: true }).click();
    const closed = await page.locator("[data-tour-scrim]").waitFor({ state: "detached", timeout: 5_000 }).then(() => true, () => false);
    check(`${label} ✕ ends the tour`, closed);
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, "/friends");
    check(`${label} a reload does not reopen it`, !(await cardOpens(page, 3_000)));
  } else check(`${label} the tour reopens after the marks reset`, false);

  // 5: About › Friends' press, and a direct ask.
  await visit(page, "/about/friends");
  const press = page.locator("main [data-tour-again]");
  check(`${label} About › Friends draws the tour press`, (await press.count()) === 1, `${await press.count()} presses`);
  if ((await press.count()) === 1) {
    await press.click();
    await page.waitForURL((u) => u.pathname === "/friends", { timeout: 20_000 });
    check(`${label} the press opens the tour`, await cardOpens(page));
    check(`${label} the ask is stripped from the address bar`, !new URL(page.url()).searchParams.has("tour"), page.url().replace(BASE, ""));
    await page.locator("[data-tour-card]").first().getByRole("button", { name: "Skip the tour", exact: true }).click();
  }
  await page.evaluate(() => sessionStorage.clear());
  await visit(page, "/friends?tour=1");
  check(`${label} /friends?tour=1 replays the tour`, await cardOpens(page));
  await page.locator("[data-tour-card]").first().getByRole("button", { name: "Skip the tour", exact: true }).click().catch(() => {});

  // 6: the Pods catch-up.
  if (!expectPods) {
    console.log(`SKIP ${label} Pods catch-up: no friend and no pod on this account, so Pods is not drawn. TODO: run again with an account that has a friend (seed with scripts/seed-trade-sheet-fixture.mts).`);
    return;
  }
  await setMarks(page, "now", "null");
  await visit(page, "/friends");
  const lone = page.locator("[data-tour-card='pods'][data-tour-lone]");
  const catchUp = await lone.waitFor({ state: "visible", timeout: 30_000 }).then(() => true, () => false);
  check(`${label} the Pods catch-up plays one lone card`, catchUp);
  if (catchUp) {
    check(`${label} the catch-up's kicker reads New · Friends`, ((await lone.textContent()) ?? "").includes("New · Friends"));
    const loneWords = (await lone.textContent()) ?? "";
    check(`${label} the catch-up carries no foot line`, !/Close to skip|stops? ·|See this tour again|skips the tour/.test(loneWords), loneWords.slice(-120));
    const m = await measure(page, "pods");
    check(`${label} the catch-up's target is in view`, !!m.control && m.control.y >= -1 && m.control.y < m.vh, `target ${fmt(m.control)}`);
    if (desktop && m.control && m.card) check(`${label} the catch-up's card covers none of the target`, !overlaps(m.card, m.control), `card ${fmt(m.card)}, target ${fmt(m.control)}`);
    await lone.getByRole("button", { name: "Close", exact: true }).click();
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, "/friends");
    check(`${label} a reload does not reopen the catch-up`, !(await cardOpens(page, 3_000)));
  }
}

async function main() {
  const [{ id: branch }] = await sql`select current_setting('neon.branch_id', true) as id`;
  assertScratchBranch(branch, "probe:friends-tour");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  await context.route("**/sw.js", (route) => route.abort());
  // tsx names the helpers inside `measure`'s page function with an `__name` call the page does not define.
  await context.addInitScript({ content: "window.__name = (f) => f;" });
  const page = await context.newPage();
  try {
    await clerkSetup();
    await signIn(page);
    // The account's two marks as found, put back however the run ends.
    const [found] = await sql`select friends_tour_seen_at as friends, pods_stop_seen_at as pods from user_prefs where user_id = ${userId}`;
    try {
      await run(page, "@1300", 1300, 900);
      await run(page, "@390", 390, 844);
    } finally {
      if (found) await sql`update user_prefs set friends_tour_seen_at = ${found.friends}, pods_stop_seen_at = ${found.pods} where user_id = ${userId}`;
    }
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
