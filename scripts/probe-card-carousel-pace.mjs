// probe:carousel-pace — the card details open and page at the pace of the finger (Hugh, 2026-11-28).
//
// On each surface that opens the shared card details (Collection > Cards rows and grid, and a deck's list, at 390
// with a touch pointer; Collection rows at 1300 with the keyboard), it times, in the page, the press to the details
// title drawing; then pages forward PROBE_SWIPES times at a reading pace (a swipe on the phone, ArrowRight on
// desktop) and times each lift or key to the next card's title; then pages PROBE_RAPID times PROBE_RAPID_GAP ms
// apart and checks every one registered, by how far down the list the run carried the card. Also counts the
// server actions and long tasks each phase cost. PROBE_ONLY=<label,...> runs a subset; PROBE_CPU=4 slows the page's
// CPU four times, near a phone's, for measurement.
//
//   PROBE_BASE=http://localhost:3472 DATABASE_URL=<local-dev or scratch> node scripts/probe-card-carousel-pace.mjs
//
// Writes only the probe account's About row, and restores it.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SWIPES = Number(process.env.PROBE_SWIPES ?? 6);
const RAPID = Number(process.env.PROBE_RAPID ?? 10);
const RAPID_GAP = Number(process.env.PROBE_RAPID_GAP ?? 60);
const MAX_OPEN = Number(process.env.PROBE_MAX_OPEN_MS ?? 400);
const MAX_SWIPE = Number(process.env.PROBE_MAX_SWIPE_MS ?? 90);

const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error(`PROBE_BASE must be a local server, not ${BASE}.`);
const sql = neon(DATABASE_URL);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`Refusing branch ${branch ?? "(unknown)"}: point DATABASE_URL at local-dev or a scratch branch.`);

let failures = 0;
const check = (ok, label, saw = "") => {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${saw ? `  (${saw})` : ""}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  return page.evaluate(() => window.Clerk.user.id);
}

// In-page stamps. No named helpers inside: bundlers inject `__name` into page code.
const INSTALL = () => {
  const w = window;
  w.__pace = { longs: [], lifts: [], titles: [] };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__pace.longs.push({ at: e.startTime, ms: e.duration });
    }).observe({ type: "longtask", buffered: false });
  } catch {}
  w.addEventListener("pointerup", () => w.__pace.lifts.push(performance.now()), true);
  w.addEventListener("pointerdown", () => { w.__pace.down = performance.now(); }, true);
  w.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") w.__pace.key = performance.now(); }, true);
  let last = document.querySelector("#card-modal-title")?.textContent?.trim() ?? null;
  const tick = () => {
    const t = document.querySelector("#card-modal-title")?.textContent?.trim() ?? null;
    if (t && t !== last) { last = t; w.__pace.titles.push({ at: performance.now(), name: t }); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function drag(page, [x0, y0], [x1, y1], steps = 6) {
  const cdp = await page.context().newCDPSession(page);
  const at = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x0, y0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps) });
    await page.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

await clerkSetup();
const browser = await chromium.launch();
let aboutCapture = null;
const summary = [];
try {
  const auth = await browser.newContext();
  const userId = await signIn(await auth.newPage());
  const state = await auth.storageState();
  await auth.close();
  aboutCapture = await captureAboutSeen(userId);
  // The probe account's biggest deck: the longest list to page through.
  const [deck] = await sql`select d.id from decks d where d.user_id = ${userId}
    order by (select count(*) from deck_cards dc where dc.deck_id = d.id) desc limit 1`;

  const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const DESKTOP = { viewport: { width: 1300, height: 900 } };
  const surfaces = [
    { label: "collection-rows-390", ctx: PHONE, path: "/collection?view=rows", trigger: "button[aria-busy]" },
    { label: "collection-grid-390", ctx: PHONE, path: "/collection?view=grid", trigger: "button[data-collection-tile]" },
    ...(deck ? [{ label: "deck-list-390", ctx: PHONE, path: `/decks/${deck.id}`, trigger: "button[aria-busy]" }] : []),
    { label: "collection-rows-1300", ctx: DESKTOP, path: "/collection?view=rows", trigger: "button[aria-busy]" },
  ].filter((x) => !process.env.PROBE_ONLY || process.env.PROBE_ONLY.split(",").includes(x.label));
  if (!deck) check(false, "the probe account has a deck to page through");

  for (const surface of surfaces) {
    console.log(`\n== ${surface.label} ${surface.path}`);
    const context = await browser.newContext({ storageState: state, ...surface.ctx });
    try {
      summary.push(await runSurface(context, surface, userId));
    } catch (error) {
      check(false, `${surface.label} ran`, error?.message ?? String(error));
    } finally {
      await context.close();
    }
  }
} catch (error) {
  failures++;
  console.log(`  FAIL ${error?.message ?? error}`);
} finally {
  try {
    if (aboutCapture) await restoreAboutSeen(aboutCapture);
  } finally {
    await browser.close();
  }
}
console.log("\nSUMMARY");
for (const r of summary) console.log(`  ${r.label}: open=${r.open}ms swipe median=${r.median}ms max=${r.max}ms rapid=${r.rapid}`);
console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);

async function runSurface(context, { label, path, trigger, ctx }, userId) {
  const touch = !!ctx.hasTouch;
  const page = await context.newPage();
  // PROBE_CPU=<n>: the page's CPU slowed n times, near a phone's (measurement only; the bars are for an unthrottled run).
  if (Number(process.env.PROBE_CPU ?? 1) > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.PROBE_CPU) });
  }
  const actions = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.headers()["next-action"]) actions.push(Date.now());
  });
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await clearAboutSheet(page, userId);
  const rows = onPage(page, trigger).filter({ visible: true });
  await rows.first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  const press = (loc) => (touch ? loc.tap() : loc.click());
  const pageOn = () => (touch ? drag(page, [330, 300], [60, 305]) : page.keyboard.press("ArrowRight"));

  // Warm once (the lazy modal chunk on a dev server compiles on first open), then measure a second open.
  await press(rows.nth(1));
  await page.locator("#card-modal-title").waitFor({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await page.locator("#card-modal-title").waitFor({ state: "detached", timeout: 10_000 });
  await page.waitForTimeout(1000);

  await page.evaluate(INSTALL);
  const a0 = actions.length;
  await press(rows.nth(4));
  await page.locator("#card-modal-title").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(500);
  const open = await page.evaluate(() => {
    const p = window.__pace;
    const first = p.titles[0]?.at;
    return { ms: first != null && p.down != null ? first - p.down : null, longs: p.longs.filter((l) => l.at >= p.down).map((l) => Math.round(l.ms)) };
  });
  console.log(`OPEN ${JSON.stringify(open)} actions=${actions.length - a0}`);
  await page.waitForTimeout(2500); // neighbors and art read ahead

  // Reading pace: one page, wait for it to settle, next. The start is the finger's lift or the key going down.
  const perSwipe = [];
  for (let i = 0; i < SWIPES; i++) {
    const before = await page.evaluate(() => ({ t: window.__pace.titles.length, g: window.__pace.longs.length }));
    const ab = actions.length;
    await pageOn();
    await page.waitForTimeout(1200);
    const r = await page.evaluate((b) => {
      const p = window.__pace;
      const from = Math.max(p.lifts[p.lifts.length - 1] ?? -1, p.key ?? -1);
      const t = p.titles.slice(b.t)[0];
      return { ms: t ? Math.round(t.at - from) : null, name: t?.name ?? null, longs: p.longs.slice(b.g).map((l) => Math.round(l.ms)) };
    }, before);
    console.log(`PAGE ${i + 1} ${JSON.stringify(r)} actions=${actions.length - ab}`);
    perSwipe.push(r.ms);
  }

  // Rapid: a page every RAPID_GAP ms after the last. Registered = how far down the list the run carried the card,
  // not how many titles were drawn: a read the next page overtakes is never painted, so a run can skip a title and
  // still have registered every page.
  const titleNow = async () => (await page.locator("#card-modal-title").textContent())?.trim() ?? "";
  // Each row by the name it holds. A deck row's trigger announces it ("View details for <name>"), matched whole; a
  // collection row's label is its own, so its text is searched, and that text runs the cells together
  // ("×1Abstruse Archaicnone free…"), so the first row holding the name is taken. -1 fails the check below.
  const rowsNow = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((b) => ({ label: b.getAttribute("aria-label") ?? "", text: b.textContent ?? "" })), trigger);
  const posOf = (name) => {
    const whole = rowsNow.findIndex((r) => r.label === `View details for ${name}`);
    return whole >= 0 ? whole : rowsNow.findIndex((r) => r.text.includes(name));
  };
  const startName = await titleNow();
  const rb = await page.evaluate(() => ({ t: window.__pace.titles.length, g: window.__pace.longs.length }));
  const ra = actions.length;
  for (let i = 0; i < RAPID; i++) {
    await pageOn();
    await page.waitForTimeout(RAPID_GAP);
  }
  await page.waitForTimeout(2500);
  const rapid = await page.evaluate((b) => {
    const p = window.__pace;
    return { drawn: p.titles.length - b.t, longs: p.longs.slice(b.g).map((l) => Math.round(l.ms)) };
  }, rb);
  const endName = await titleNow();
  rapid.landed = posOf(endName) - posOf(startName);
  rapid.from = startName;
  rapid.to = endName;
  console.log(`RAPID ${JSON.stringify(rapid)} attempted=${RAPID} actions=${actions.length - ra}`);

  const swipes = perSwipe.filter((x) => x != null);
  check(open.ms != null && open.ms <= MAX_OPEN, `${label}: a press opens the details within ${MAX_OPEN}ms`, `${open.ms?.toFixed(0)}ms`);
  check(perSwipe.every((x) => x != null && x <= MAX_SWIPE), `${label}: every page lands the next card within ${MAX_SWIPE}ms`, JSON.stringify(perSwipe));
  check(posOf(startName) >= 0 && posOf(endName) >= 0, `${label}: the rapid run's first and last cards are rows of the list`, `${rapid.from}, ${rapid.to}`);
  check(rapid.landed === RAPID, `${label}: every rapid page registers`, `${rapid.landed}/${RAPID}, ${rapid.from} to ${rapid.to}`);
  return { label, open: open.ms?.toFixed(0), median: median(swipes), max: swipes.length ? Math.max(...swipes) : null, rapid: `${rapid.landed}/${RAPID}` };
}
