// Keys on the house style, the remaining surfaces (Wishlist keys PR 4): the open precon view, a friend's deck, a friend's
// wishlist have-key, Rule Zero's read and the landing demo each draw their key in the hairline key box (1px border, 12px
// corners) on Collection's grid: three columns on a phone and one wrapping line from md, except Rule Zero, which keeps two
// columns at both widths. Measures the real screen at 390 and 1300; reads only, apart from this browser's storage.
// Needs a scratch-branch server with a signed-in account that has a friend, a friend deck, a precon and a Rule Zero table
// (`scripts/seed-rule-zero-fixture.mts` plus a friend with a deck and a wishlist), named on the command line:
//   PROBE_BASE=http://localhost:3000 PROBE_USER_EMAIL=... PROBE_FRIEND=<public id> PROBE_FRIEND_DECK=<deck id> \
//   PROBE_PRECON=<file name> PROBE_TABLE=<table id> [PROBE_SHOTS=<dir>] pnpm probe:keys-remaining
// The landing demo is walked signed out, in its own context. Exits 1 on any FAIL.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { CLERK_SECRET_KEY } = requireEnv(["CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const EMAIL = process.env.PROBE_USER_EMAIL;
const { PROBE_FRIEND: FRIEND, PROBE_FRIEND_DECK: FDECK, PROBE_PRECON: PRECON, PROBE_TABLE: TABLE, PROBE_SHOTS: SHOTS } = process.env;
if (!EMAIL || !FRIEND || !FDECK || !PRECON || !TABLE) throw new Error("probe:keys-remaining: set PROBE_USER_EMAIL, PROBE_FRIEND, PROBE_FRIEND_DECK, PROBE_PRECON and PROBE_TABLE.");

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : detail ? `  (${detail})` : ""}`);
};

// Ticket sign-in: one attempt per run, no password or email code.
async function signIn(page) {
  const headers = { Authorization: `Bearer ${CLERK_SECRET_KEY}`, "Content-Type": "application/json" };
  const found = await (await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(EMAIL)}`, { headers })).json();
  if (!found[0]?.id) throw new Error("Clerk: no user for PROBE_USER_EMAIL.");
  const made = await (await fetch("https://api.clerk.com/v1/sign_in_tokens", { method: "POST", headers, body: JSON.stringify({ user_id: found[0].id, expires_in_seconds: 120 }) })).json();
  if (!made.token) throw new Error("Clerk: could not mint a sign-in token.");
  await clerkSetup();
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (ticket) => {
    try {
      const attempt = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, made.token);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const WIDTHS = [{ width: 390, height: 844 }, { width: 1300, height: 900 }];

// The key group whose text holds every word in `words` (inside `within`, when given), measured.
const measure = (page, words, within) =>
  page.evaluate(({ words, within }) => {
    const root = within ? document.querySelector(within) : document;
    const groups = [...(root?.querySelectorAll('[role="group"]') ?? [])].filter((g) => words.every((w) => g.textContent.includes(w)));
    const g = groups[0];
    if (!g) return null;
    const cs = getComputedStyle(g);
    const box = g.parentElement ? getComputedStyle(g.parentElement) : null;
    const rect = g.getBoundingClientRect();
    return {
      count: groups.length,
      display: cs.display,
      cols: cs.display === "grid" ? cs.gridTemplateColumns.split(" ").length : 0,
      border: box?.borderTopWidth,
      radius: box?.borderTopLeftRadius,
      boxInside: g.parentElement ? g.parentElement.getBoundingClientRect().width >= rect.width : false,
      entries: g.children.length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, { words, within });

const verdict = (label, m, { phoneCols, deskCols }, width) => {
  if (!m) return check(`${label} @${width}: key drawn`, false, "no key group found");
  const want = width < 768 ? phoneCols : deskCols;
  check(`${label} @${width}: in the key box (1px, 12px corners)`, m.border === "1px" && m.radius === "12px", `${m.border} ${m.radius}`);
  check(`${label} @${width}: ${want ? `${want} columns` : "one wrapping line"}`, want ? m.cols === want : m.display === "flex", `${m.display} cols=${m.cols}`);
  check(`${label} @${width}: no sideways scroll`, !m.overflowX);
};

// A contact-sheet cell: seat toasts hidden, the key scrolled to the middle of the screen so it is in view.
const shot = async (page, name, width, within) => {
  if (!SHOTS) return;
  await page.evaluate((within) => {
    for (const el of document.querySelectorAll("body *")) {
      if (/seated you at/.test(el.textContent || "") && ["fixed", "sticky"].includes(getComputedStyle(el).position)) el.style.display = "none";
    }
    const g = (within ? document.querySelector(within) : document)?.querySelector('[role="group"]');
    g?.parentElement?.scrollIntoView({ block: "center" });
  }, within);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: false });
};

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: WIDTHS[0] });
  const page = await context.newPage();
  await signIn(page);
  const SURFACES = [
    { label: "open precon", url: `/decks/precons/${PRECON}`, words: ["you own it", "you don’t"], rule: { phoneCols: 3, deskCols: 0 } },
    { label: "friend deck", url: `/friends/${FRIEND}/decks/${FDECK}`, words: ["you own it", "you don’t"], rule: { phoneCols: 3, deskCols: 0 } },
    { label: "friend wishlist have-key", url: `/friends/${FRIEND}/wishlist`, words: [], within: '[data-testid="have-key"]', rule: { phoneCols: 3, deskCols: 0 } },
    { label: "rule zero read", url: `/friends/table/${TABLE}`, words: ["Game changers"], rule: { phoneCols: 2, deskCols: 2 } },
  ];
  for (const s of SURFACES) {
    for (const vp of WIDTHS) {
      await page.setViewportSize(vp);
      await page.goto(`${BASE}${s.url}`, { waitUntil: "domcontentloaded" });
      await page.locator(s.within ? `${s.within} [role="group"]` : '[role="group"]').first().waitFor({ state: "attached", timeout: 45_000 }).catch(() => {});
      await page.waitForTimeout(600);
      const m = await measure(page, s.words, s.within);
      verdict(s.label, m, s.rule, vp.width);
      if (s.label === "friend deck" && m) check(`friend deck @${vp.width}: no lead word`, !(await page.getByText("Your collection", { exact: true }).count()));
      await shot(page, s.label.replace(/\W+/g, "-"), vp.width, s.within);
    }
  }
  await context.close();

  // The landing demo, signed out: walk the nine steps and measure every key the demo draws.
  const anon = await browser.newContext({ viewport: WIDTHS[0] });
  const lp = await anon.newPage();
  for (const vp of WIDTHS) {
    await lp.setViewportSize(vp);
    await lp.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await lp.getByTestId("demo-start").click();
    let seen = 0;
    for (let step = 1; step <= 9; step++) {
      if (!(await lp.getByTestId("demo-step").waitFor({ timeout: 8_000 }).then(() => true, () => false))) break;
      await lp.waitForTimeout(400);
      const m = await measure(lp, [], '[data-testid="demo-dialog"]');
      if (m) {
        seen++;
        verdict(`landing demo step ${step}`, m, { phoneCols: 3, deskCols: 0 }, vp.width);
        await shot(lp, `landing-demo-step-${step}`, vp.width, '[data-testid="demo-dialog"]');
      }
      if (!(await lp.getByTestId("demo-next").click({ timeout: 3_000 }).then(() => true, () => false))) break;
    }
    check(`landing demo @${vp.width}: draws at least one key`, seen > 0);
  }
} finally {
  await browser.close();
}
if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall keys-remaining checks passed");
