// probe:arrow-sweep — every forward "→" in a button or link is inked at least 1.2x its label (ArrowLabel / ARROW_CLASS).
//
// The glyph is inked at about 0.96em of its font size, so a bare "→" reads small beside its label on a phone. This walks
// each route's laid-out text, finds every text node that ENDS in "→" inside a link or button (a forward arrow; a
// "5 → 7" value change has text after the arrow and is not one), and compares the arrow's rendered font size with the
// control's own. It fails on any arrow under 1.2x, and fails when a route that should carry arrows shows none.
//
// FIXTURE. Signs in as the dev-instance user PROBE_EMAIL (default issues-polish-probe+clerk_test@the99.app; the
// +clerk_test email_code 424242 flow). Read-only: it navigates and measures, writes nothing.
//
//   PROBE_BASE=http://localhost:3341 pnpm probe:arrow-sweep
//   PROBE_SHOTS=<dir> also photographs each route at both widths.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

requireEnv(["CLERK_SECRET_KEY"]);
const EMAIL = process.env.PROBE_EMAIL ?? "issues-polish-probe+clerk_test@the99.app";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const MIN_RATIO = 1.2;
// Signs in and walks pages: local dev only, never a deployed host.
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);

const VIEWPORTS = [
  { tag: "390", width: 390, height: 844 },
  { tag: "1300", width: 1300, height: 900 },
];
// `expect`: the route must show at least one forward arrow, or the probe is measuring nothing.
const ROUTES = [
  { path: "/", name: "home", expect: 0 },
  { path: "/decks", name: "decks", expect: 0 },
  { path: "/decks/new", name: "deck-new", expect: 1 },
  { path: "/decks/import", name: "deck-import", expect: 1 },
  { path: "/decks/precons", name: "deck-precons", expect: 0 },
  { path: "/commanders", name: "commanders", expect: 0 },
  { path: "/collection", name: "collection", expect: 0 },
  { path: "/credits", name: "credits", expect: 0 },
  { path: "/about/decks", name: "about-decks", expect: 0 },
];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? " PASS " : " FAIL "} ${name}${detail ? `  (${detail})` : ""}`);
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const result = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return { error: `sign-in status: ${attempt.status}` };
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return {};
    } catch (error) {
      return { error: error?.errors?.[0]?.longMessage ?? String(error) };
    }
  }, EMAIL);
  if (result.error) throw new Error(`Clerk sign-in failed: ${result.error}`);
}

/** Every visible forward arrow inside a link or button: its rendered size against the control's own. */
function measureArrows() {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = node.textContent ?? "";
    if (!/→\s*$/.test(text)) continue;
    const el = node.parentElement;
    const control = el?.closest("a,button");
    if (!control) continue;
    const box = control.getBoundingClientRect();
    if (el.getClientRects().length === 0 || box.width === 0 || box.height === 0 || getComputedStyle(control).visibility === "hidden") continue;
    // A stretch of text before the arrow in the SAME node means the arrow is plain text in the label: compare it with
    // the node's own size (ratio 1). A separate span carries its own size.
    const arrow = parseFloat(getComputedStyle(el).fontSize);
    const label = parseFloat(getComputedStyle(control).fontSize);
    const before = el.previousSibling ?? null;
    let gap = null;
    if (before && before.nodeType === Node.TEXT_NODE && /\S/.test(before.textContent ?? "")) {
      const r = document.createRange();
      r.setStart(before, 0);
      r.setEnd(before, before.textContent.trimEnd().length);
      // An arrow that wrapped onto its own line has no horizontal gap to the label; only a same-line arrow is measured.
      const rr = r.getBoundingClientRect();
      const ar = el.getBoundingClientRect();
      gap = ar.top < rr.bottom - 1 && ar.bottom > rr.top + 1 ? ar.left - rr.right : null;
    }
    out.push({ gap, text: (control.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40), ratio: arrow / label });
  }
  return out;
}

const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await clerkSetup();
    await signIn(page);
    for (const route of ROUTES) {
      await page.goto(`${BASE}${route.path}`, { waitUntil: "domcontentloaded" });
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(1500);
      const arrows = await page.evaluate(measureArrows);
      const small = arrows.filter((a) => a.ratio < MIN_RATIO);
      report(small.length === 0, `${route.name} @${vp.tag}: ${arrows.length} forward arrow(s) all >= ${MIN_RATIO}x`,
        small.map((a) => `${a.text} ${a.ratio.toFixed(2)}x`).join("; "));
      const tight = arrows.filter((a) => a.gap !== null && a.gap < 2);
      report(tight.length === 0, `${route.name} @${vp.tag}: a space before each arrow`, tight.map((a) => a.text).join("; "));
      if (route.expect > 0) report(arrows.length >= route.expect, `${route.name} @${vp.tag}: shows an arrow`, `${arrows.length} found`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${route.name}-${vp.tag}.png` });
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\narrow-sweep probe: all passed" : `\narrow-sweep probe: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
