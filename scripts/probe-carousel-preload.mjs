// probe:carousel-preload — a swipe through the phone's card details lands on art already loaded (#3450).
//
// At 390 with a touch pointer this opens a card from the collection's rows view (which draws no card art,
// so nothing but the card details can have fetched a card's face) and swipes forward PROBE_SWIPES times
// (default 8, past the first window, so the window must walk with the reader), one swipe every PROBE_GAP ms (default 700). Every card image is held back PROBE_DELAY ms
// (default 2500) on its way to the page, a phone on a slow connection. On the frame each swiped-to card
// becomes current, the probe asks the browser whether that card's face art is already complete: a new
// Image at the face's exact URL reports `complete` at once only when the browser already holds it. With
// the art fetched only for the cards either side, each card two swipes on arrives with its art still
// loading, and the check fails.
//
//   PROBE_BASE=http://localhost:3457 node scripts/probe-carousel-preload.mjs
//
// Writes only the probe account's About row, and restores it.
import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SWIPES = Number(process.env.PROBE_SWIPES ?? 8);
const GAP = Number(process.env.PROBE_GAP ?? 700);
const DELAY = Number(process.env.PROBE_DELAY ?? 2500);
const SHOTS = "contact-sheets/carousel-preload-3450";
mkdirSync(SHOTS, { recursive: true });

const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error(`PROBE_BASE must be a local server, not ${BASE}.`);
const sql = neon(DATABASE_URL);
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`Refusing branch ${branch ?? "(unknown)"}: point DATABASE_URL at local-dev or a scratch branch.`);

let failures = 0;
const fail = (m) => {
  failures++;
  console.log(`  FAIL ${m}`);
};
const ok = (m) => console.log(`  ok   ${m}`);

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

// On every frame: when the title names a new card, read the face's art URL and whether the browser already
// holds it. No named helpers inside: tsx and bundlers inject `__name` into page code.
const START_WATCH = () => {
  const landed = [];
  let last = document.querySelector("#card-modal-title")?.textContent?.trim() ?? null;
  let on = true;
  const tick = () => {
    if (!on) return;
    const name = document.querySelector("#card-modal-title")?.textContent?.trim() ?? null;
    if (name && name !== last) {
      last = name;
      let url = null;
      for (const el of document.querySelectorAll("[data-testid=modal-art-mobile] *")) {
        const m = /url\("?([^")]+)"?\)/.exec(getComputedStyle(el).backgroundImage);
        if (m) { url = m[1]; break; }
      }
      let complete = null;
      if (url) {
        const probe = new Image();
        probe.src = url;
        complete = probe.complete && probe.naturalWidth > 0;
      }
      landed.push({ name, url, complete });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__landing = { landed, stop: () => (on = false) };
};
const STOP_WATCH = () => {
  window.__landing.stop();
  return window.__landing.landed;
};

/** A finger, not a mouse: CDP touch events, which the page reads as `pointerType: "touch"`. */
async function drag(page, [x0, y0], [x1, y1], steps = 8) {
  const cdp = await page.context().newCDPSession(page);
  const at = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x0, y0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

await clerkSetup();
const browser = await chromium.launch();
let aboutCapture = null;
let page = null;
try {
  const auth = await browser.newContext();
  const userId = await signIn(await auth.newPage());
  const state = await auth.storageState();
  await auth.close();
  aboutCapture = await captureAboutSeen(userId);

  const phone = await browser.newContext({ storageState: state, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  // Every card image held back, as on a slow phone connection. Same bytes, later.
  let inFlight = 0;
  await phone.route(/\.(jpe?g|png|webp)(\?.*)?$/i, async (route) => {
    if (route.request().resourceType() !== "image") return route.continue();
    inFlight++;
    try {
      const response = await route.fetch();
      await new Promise((r) => setTimeout(r, DELAY));
      await route.fulfill({ response });
    } finally {
      inFlight--;
    }
  });
  page = await phone.newPage();
  await page.goto(`${BASE}/collection?view=rows`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await clearAboutSheet(page, userId);
  const rows = onPage(page, "button[aria-busy]").filter({ visible: true });
  await rows.first().waitFor({ timeout: 60_000 });
  await rows.nth(1).click();
  await page.locator("#card-modal-title").waitFor({ timeout: 30_000 });
  // The art around the opened card arrives before the first swipe: no image held for a whole second, a minute at most.
  {
    let quietSince = Date.now();
    for (const end = Date.now() + 60_000; Date.now() < end; ) {
      if (inFlight > 0) quietSince = Date.now();
      else if (Date.now() - quietSince >= 1000) break;
      await page.waitForTimeout(100);
    }
    if (inFlight > 0) throw new Error(`${inFlight} images still loading a minute after the card opened`);
  }
  const first = (await page.locator("#card-modal-title").textContent())?.trim();
  console.log(`  phone: opened ${first}, swiping ${SWIPES} cards ${GAP}ms apart, images held ${DELAY}ms`);

  await page.evaluate(START_WATCH);
  for (let i = 0; i < SWIPES; i++) {
    await drag(page, [330, 300], [60, 305]);
    await page.waitForTimeout(GAP);
  }
  await page.waitForTimeout(1500);
  const landed = await page.evaluate(STOP_WATCH);
  if (landed.length < SWIPES) fail(`only ${landed.length} of ${SWIPES} swipes landed on a new card (${landed.map((l) => l.name).join(" → ")})`);
  for (const [i, l] of landed.entries()) {
    if (!l.url) fail(`swipe ${i + 1}: ${l.name} drew no face art`);
    else if (!l.complete) fail(`swipe ${i + 1}: ${l.name}'s art was still loading when it became current`);
    else ok(`swipe ${i + 1}: ${l.name}'s art was already loaded when it became current`);
  }
  await phone.close();
  page = null;
} catch (error) {
  failures++;
  console.log(`  FAIL ${error?.message ?? error}`);
} finally {
  try {
    if (failures && page) await page.screenshot({ path: `${SHOTS}/probe-fail.png` }).catch(() => {});
    if (aboutCapture) await restoreAboutSeen(aboutCapture);
  } finally {
    await browser.close();
  }
}
console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);
