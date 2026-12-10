// probe:deck-bar-gap — on Deck details, the pinned "Your deck" bar and the app header move together on a
// scroll back up: no gap between them ever shows cards, and the bar never lands before the header does.
// Hugh, 2026-12-09: scrolling the cards with the bar stuck at the top, then scrolling back up, the header
// snapped back abruptly and cards flashed in the gap between the header and the bar.
//
// Real browser at 390x844 (phone, quick-return header) and 1300x900 (desktop, no header). Sign in, open the
// first deck on /decks, scroll its cards down until the bar is stuck, then scroll up in small wheel steps.
// In the page, on EVERY animation frame of the scroll up, it reads the header's bottom edge (0 when it is
// off screen or not drawn) and the bar's top edge, and records the gap between them: bar top minus header
// bottom. A positive gap is page showing between the two. A negative one (the bar under the header) hides no
// page, so only the widest positive gap is asserted.
//
// Both legs (up, then down) run at full speed and again with the CPU four times slower (phone only).
//
// Mutations it is built to fail: the riders' translate dropped (delete the `el.animate(...)` loop in
// use-quick-return.ts): the bar's `top` lands at the header's room at once while the header takes 320ms to
// arrive, and the gap reads the header's missing height for those frames. Publishing `--header-offset` in the
// scroll tick instead of at the commit fails it too, by a smaller gap on the first frames.
//
// Read-only: it signs in and scrolls. Local dev only (development Clerk instance, +clerk_test address, code 424242).
//
//   PROBE_BASE=http://localhost:3101 pnpm probe:deck-bar-gap
//   PROBE_SHOTS=<dir> also saves the frame with the widest gap (or the last frame) at each width.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:deck-bar-gap signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const SHOTS = process.env.PROBE_SHOTS ?? null;
// Sub-pixel layout slack.
const SLACK_PX = 1;
const WIDTHS = [
  { label: "phone 390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, cpu: 1 },
  // The same scroll with the main thread four times slower: a `top` transition starts a frame or more after the
  // header's compositor slide and the gap opens (shell motion handoff H3, measured 15px at full speed, 52px at 4x).
  { label: "phone 390, CPU x4", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, cpu: 4 },
  { label: "desktop 1300", viewport: { width: 1300, height: 900 }, cpu: 1 },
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

// Armed before the scroll up. Every frame: where the visible header's bottom edge is (0 with none drawn or
// scrolled off) and where the bar's top edge is, while the bar is stuck.
const WATCH = () => {
  const seen = (window.__gap = { frames: [], on: true });
  // PROBE_TRACE=1 also prints the riders' translate calls (the keyframes and length each head was given).
  seen.anim = [];
  if (!window.__animWrapped) {
    window.__animWrapped = true;
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (k, o) {
      window.__gap.anim.push({ t: performance.now(), k: JSON.stringify(k), o: JSON.stringify(o), rider: this.hasAttribute('data-rides-header') });
      return orig.call(this, k, o);
    };
  }
  const tick = () => {
    if (!seen.on) return;
    const header = [...document.querySelectorAll("header[data-quick-return]")].find((el) => el.getClientRects().length > 0);
    const hb = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const bar = document.querySelector("[data-deck-tabs-bar]");
    if (!bar) return requestAnimationFrame(tick);
    const r = bar.getBoundingClientRect();
    seen.frames.push({ t: performance.now(), y: window.scrollY, hb, bt: r.top });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function run(browser, state, width) {
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  if (width.cpu > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: width.cpu });
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => [...document.querySelectorAll("main a[href^='/decks/']")].some((a) => /^\/decks\/[0-9a-f-]{36}$/.test(a.getAttribute("href"))),
    null,
    { timeout: 90_000 },
  );
  const href = await page.evaluate(() =>
    [...document.querySelectorAll("main a[href^='/decks/']")].map((a) => a.getAttribute("href")).find((h) => /^\/decks\/[0-9a-f-]{36}$/.test(h)),
  );
  if (!href) throw new Error("no deck on /decks to open");
  console.log(`deck ${href}`);
  await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-deck-tabs-bar]", { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await page.mouse.move(width.viewport.width / 2, width.viewport.height / 2);

  // Down: the bar sticks at the top and the header leaves. A deck short of cards cannot be scrolled far enough.
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(600);
  const room = await page.evaluate(() => ({ y: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight }));
  report(room.y > 400 && room.max - room.y > 400, "the deck scrolls far enough to stick the bar and still go up", `y ${Math.round(room.y)} of ${Math.round(room.max)}`);
  const stuck = await page.evaluate(() => Math.abs(document.querySelector("[data-deck-tabs-bar]").getBoundingClientRect().top));
  report(stuck <= SLACK_PX, "the bar is stuck at the top, header away", `bar top ${stuck.toFixed(1)}`);

  // Up (the header comes back), then down again (it leaves): each in wheel steps a thumb makes, one frame apart.
  for (const [leg, dy] of [["up", -40], ["down", 40]]) {
    await measureLeg(page, width, leg, dy);
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/deck-bar-gap-${width.viewport.width}-cpu${width.cpu}.png` });
  await context.close();
}

async function measureLeg(page, width, leg, dy) {
  await page.evaluate(WATCH);
  // Short of where the bar lets go of the top and rides the page again (a gap under a carried bar is the page).
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(700 * width.cpu);
  const frames = await page.evaluate(() => {
    window.__gap.on = false;
    return window.__gap.frames;
  });
  if (process.env.PROBE_TRACE) console.log('   animate calls', JSON.stringify(await page.evaluate(() => window.__gap.anim)));
  // Frames where the bar is stuck (not carried by the page): its top within a header's height of the screen's.
  const gaps = frames.filter((f) => f.bt < 140).map((f) => ({ ...f, gap: f.bt - f.hb }));
  const worst = gaps.reduce((a, f) => (f.gap > a.gap ? f : a), { gap: -Infinity });
  if (process.env.PROBE_TRACE) for (const f of gaps.filter((g) => process.env.PROBE_TRACE === 'bad' ? g.gap > SLACK_PX : true).slice(0, 30)) console.log(`   t${Math.round(f.t)} y${Math.round(f.y)} hb${f.hb.toFixed(1)} bt${f.bt.toFixed(1)}`);
  const sawHeader = frames.some((f) => f.hb > 0);
  report(width.viewport.width >= 768 || sawHeader, `the header was drawn during the scroll ${leg}`, `${frames.length} frames`);
  report(gaps.length > 0 && worst.gap <= SLACK_PX, `scroll ${leg}: no frame shows page between the header and the bar`, `${gaps.length} frames, widest gap ${worst.gap === -Infinity ? "n/a" : worst.gap.toFixed(1)}px at header bottom ${worst.hb?.toFixed?.(1)} / bar top ${worst.bt?.toFixed?.(1)}`);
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
