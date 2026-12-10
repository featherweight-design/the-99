// probe:nav-pill — the nav's one highlight travels to the slot you press (shell motion N1-N6, handoff
// design_handoff_the99_shell_motion_foil). Real browser at 390x844 (tab bar) and 1300x900 (rail). Sign in,
// open /, then press the Decks slot with a real mouse click. In the page, on EVERY animation frame from the
// press until the pill stops, it reads the pill's box and the pressed slot's box.
//
// Claims: (1) at rest there is exactly one pill and it sits on the current page's slot (centre within 1px, size
// within 1px); (2) the slots draw no wash of their own (transparent background on every slot); (3) after the
// press the pill reaches the pressed slot within 400ms; (4) it travels: at least 3 frames show it strictly
// between where it started and where it ended (a jump would show none); (5) it starts moving within 100ms of
// the press (the wash follows the press, not the page landing).
//
// Mutation it is built to fail: delete the transition classes from NavPill (the `slide` branch in
// src/components/shell/nav-pill.tsx): the pill jumps, claim 4 fails. Re-adding the per-slot wash to the slot
// classes fails claim 2.
//
// Read-only: it signs in and clicks. Local dev only (development Clerk instance, +clerk_test address, code 424242).
//
//   PROBE_BASE=http://localhost:3101 pnpm probe:nav-pill
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:nav-pill signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const WIDTHS = [
  { label: "phone 390 (tab bar)", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, bar: "nav[data-foot-bar]" },
  { label: "desktop 1300 (rail)", viewport: { width: 1300, height: 900 }, bar: "[data-rail-nav]" },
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

const box = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height });

async function run(browser, state, width) {
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const bar = `${width.bar}:visible`;
  await page.waitForSelector(`${width.bar} [data-nav-pill]`, { timeout: 90_000, state: "attached" });
  await page.waitForTimeout(1500);

  const rest = await page.evaluate((sel) => {
    const nav = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length > 0);
    const pills = nav.querySelectorAll("[data-nav-pill]");
    const cur = nav.querySelector("[data-nav-slot][aria-current='page']");
    const p = pills[0].getBoundingClientRect(), s = cur.getBoundingClientRect();
    const slotBgs = [...nav.querySelectorAll("[data-nav-slot]")].map((a) => getComputedStyle(a).backgroundColor);
    return { count: pills.length, p: { x: p.left + p.width / 2, y: p.top + p.height / 2, w: p.width, h: p.height }, s: { x: s.left + s.width / 2, y: s.top + s.height / 2, w: s.width, h: s.height }, slotBgs };
  }, bar.replace(":visible", ""));
  report(rest.count === 1, "one pill in the bar", `${rest.count}`);
  const near = (a, b) => Math.abs(a - b) <= 1;
  report(near(rest.p.x, rest.s.x) && near(rest.p.y, rest.s.y) && near(rest.p.w, rest.s.w) && near(rest.p.h, rest.s.h), "at rest the pill sits on the current slot", JSON.stringify({ p: rest.p, s: rest.s }));
  report(rest.slotBgs.every((c) => c === "rgba(0, 0, 0, 0)"), "no slot draws a wash of its own", rest.slotBgs.join(" | "));

  // Press Decks with a real click, recording every frame from the press.
  const target = await page.evaluate((sel) => {
    const nav = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length > 0);
    const a = nav?.querySelector("[data-nav-slot='/decks']");
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, bar.replace(":visible", ""));
  if (!target) {
    report(false, "the bar has a Decks slot to press", "no [data-nav-slot='/decks'] (a locked first-run account?)");
    return;
  }
  await page.evaluate((sel) => {
    const nav = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length > 0);
    const seen = (window.__pill = { frames: [], t0: 0, on: true });
    nav.addEventListener("pointerdown", () => { seen.t0 = performance.now(); }, { capture: true, once: true });
    const tick = () => {
      if (!seen.on) return;
      const p = nav.querySelector("[data-nav-pill]").getBoundingClientRect();
      if (seen.t0) seen.frames.push({ t: performance.now() - seen.t0, x: p.left + p.width / 2, y: p.top + p.height / 2 });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, bar.replace(":visible", ""));
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(900);
  const frames = await page.evaluate(() => { window.__pill.on = false; return window.__pill.frames; });
  const from = rest.p, to = target;
  const dist = (f) => Math.hypot(f.x - to.x, f.y - to.y);
  const total = Math.hypot(from.x - to.x, from.y - to.y);
  const arrived = frames.find((f) => dist(f) <= 1);
  report(!!arrived && arrived.t <= 400, "the pill reaches the pressed slot within 400ms of the press", arrived ? `${arrived.t.toFixed(0)}ms` : `never, last ${frames.at(-1) ? dist(frames.at(-1)).toFixed(1) : "n/a"}px away`);
  const moved = frames.find((f) => Math.hypot(f.x - from.x, f.y - from.y) > 1);
  report(!!moved && moved.t <= 100, "it starts moving within 100ms of the press", moved ? `${moved.t.toFixed(0)}ms` : "never moved");
  const between = frames.filter((f) => dist(f) > 1 && Math.hypot(f.x - from.x, f.y - from.y) > 1);
  report(between.length >= 3, "it travels (at least 3 frames between start and end, not a jump)", `${between.length} frames over ${total.toFixed(0)}px`);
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
