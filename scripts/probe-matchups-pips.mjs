// probe:matchups-pips — Matchups' Colors split draws the shared IdentityPips (decks stats P1-P3).
// Real browser, signed in as the audit account, one deck's Games tab at 390 and 1300, Matchups switched to Colors.
//
// Claims, per width: (1) every Colors thumb draws IdentityPips (a [data-identity-pips] host), none the retired clustered glyph;
// (2) the pips are 7px squares with a 2px gap; (3) the thumb sits on the --elevated tile (never transparent);
// (4) the pips fit inside the thumb (no sideways growth).
//
// Mutation it fails: swap the `IdentityPips` in the Colors thumb of src/components/decks/game-matchups.tsx for a plain `<span>` (IdentityMark is retired).
//
// Read-only. Needs PROBE_DECK = a deck id of the audit account whose games recorded opponents.
//
//   PROBE_DECK=<deck id> PROBE_BASE=http://localhost:3148 pnpm probe:matchups-pips
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = (process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error("probe:matchups-pips signs in with the local development Clerk instance: PROBE_BASE must be http://localhost:<port>.");
  process.exit(2);
}
const DECK = process.env.PROBE_DECK;
if (!DECK) { console.error("probe:matchups-pips needs PROBE_DECK=<deck id>."); process.exit(2); }
const WIDTHS = [
  { label: "phone 390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { label: "desktop 1300", viewport: { width: 1300, height: 900 } },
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


async function run(browser, state, width) {
  const context = await browser.newContext({ storageState: state, viewport: width.viewport, isMobile: width.isMobile, hasTouch: width.hasTouch });
  const page = await context.newPage();
  console.log(`\n${width.label}`);
  await page.goto(`${BASE}/decks/${DECK}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Games" }).click({ timeout: 120_000 });
  await page.waitForSelector("#game-matchups-heading", { timeout: 60_000 });
  await page.getByRole("radio", { name: /^Colors$/ }).click();
  await page.waitForTimeout(800);
  const seen = await page.evaluate(() => {
    const section = document.querySelector("#game-matchups-heading")?.closest("section");
    const thumbs = [...(section?.querySelectorAll("span.h-\\[34px\\]") ?? [])];
    return thumbs.map((t) => {
      const host = t.querySelector("[data-identity-pips]");
      const pips = host ? [...host.children] : [];
      const rects = pips.map((p) => p.getBoundingClientRect());
      const tr = t.getBoundingClientRect();
      const bg = getComputedStyle(t).backgroundColor;
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--elevated)";
      document.body.appendChild(probe);
      const elevated = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        drawn: !!host,
        size: rects.map((r) => Math.round(r.width)),
        gap: rects.length > 1 ? Math.round(rects[1].left - (rects[0].left + rects[0].width)) : null,
        onElevated: bg === elevated && bg !== "rgba(0, 0, 0, 0)",
        inside: rects.every((r) => r.left >= tr.left - 0.5 && r.right <= tr.right + 0.5),
      };
    });
  });
  report(seen.length > 0, "the Colors split draws thumbs", `${seen.length} thumbs`);
  report(seen.every((t) => t.drawn), "every Colors thumb draws IdentityPips", `${seen.filter((t) => t.drawn).length} of ${seen.length}`);
  report(seen.every((t) => t.size.length > 0 && t.size.every((w) => w === 7) && (t.gap === null || t.gap === 2)), "pips are 7px squares, 2px apart", JSON.stringify(seen.map((t) => [t.size[0], t.gap])));
  report(seen.every((t) => t.onElevated), "the thumb sits on the elevated tile", `${seen.filter((t) => t.onElevated).length} of ${seen.length}`);
  report(seen.every((t) => t.drawn && t.inside), "the pips fit inside the thumb", `${seen.filter((t) => t.inside).length} of ${seen.length}`);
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
