// Keys on the house style, the charts and Lineup (Wishlist keys PR 5): Cards your decks share and This deck among yours
// (Stats), the Games matchups key, Commander Synergy's key and Role coverage's one key each draw in the hairline key box
// (1px border, 12px corners) as a named group. Coverage's dash entry is present exactly when a chip the panels draw shows no
// EDHREC figure, expanded panels included, and the per-panel dash legends are gone. Measures the real screen at 390 and
// 1300; reads only. Needs a scratch or local-dev server with a signed-in account that has a deck with games (its Games tab draws the matchups), and a commander
// page with synergy and coverage figures:
//   PROBE_BASE=http://localhost:3251 PROBE_USER_EMAIL=... PROBE_COMMANDER=<slug> PROBE_DECK=<deck id> [PROBE_SHOTS=<dir>] pnpm probe:keys-charts
// Exits 1 on any FAIL.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { CLERK_SECRET_KEY } = requireEnv(["CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const { PROBE_USER_EMAIL: EMAIL, PROBE_COMMANDER: COMMANDER, PROBE_DECK: DECK, PROBE_SHOTS: SHOTS } = process.env;
if (!EMAIL || !COMMANDER || !DECK) throw new Error("probe:keys-charts: set PROBE_USER_EMAIL, PROBE_COMMANDER and PROBE_DECK.");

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

// Commander pages draw a phone tree and a desktop tree and hide one with CSS, so only a group that is on screen counts.
// Every on-screen key group named `label`: how many, and the first one's box, words and sideways scroll.
const measure = (page, label) =>
  page.evaluate((label) => {
    const groups = [...document.querySelectorAll(`[role="group"][aria-label="${label}"]`)].filter((el) => el.getClientRects().length > 0);
    const g = groups[0];
    if (!g) return { count: 0 };
    const box = getComputedStyle(g.parentElement);
    return {
      count: groups.length,
      border: box.borderTopWidth,
      radius: box.borderTopLeftRadius,
      entries: g.children.length,
      text: g.textContent,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, label);

const boxed = (label, m, width) => {
  check(`${label} @${width}: key drawn`, m.count > 0, "no group with that name");
  if (!m.count) return false;
  check(`${label} @${width}: one key`, m.count === 1, `${m.count} groups`);
  check(`${label} @${width}: in the key box (1px, 12px corners)`, m.border === "1px" && m.radius === "12px", `${m.border} ${m.radius}`);
  check(`${label} @${width}: no sideways scroll`, !m.overflowX);
  return true;
};

// A contact-sheet cell: seat toasts hidden, the key scrolled to the middle of the screen so it is in view.
const shot = async (page, name, width, label) => {
  if (!SHOTS) return;
  await page.evaluate((label) => {
    for (const el of document.querySelectorAll("body *")) {
      if (/seated you at/.test(el.textContent || "") && ["fixed", "sticky"].includes(getComputedStyle(el).position)) el.style.display = "none";
    }
    [...document.querySelectorAll(`[role="group"][aria-label="${label}"]`)].find((el) => el.getClientRects().length > 0)?.parentElement?.scrollIntoView({ block: "center" });
  }, label);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: false });
};

// The coverage invariant: the key draws the dash entry exactly when a chip in the section shows the dash.
const dashState = (page) =>
  page.evaluate(() => {
    const g = [...document.querySelectorAll('[role="group"][aria-label="What the marks mean"]')].find((el) => el.getClientRects().length > 0);
    const section = g?.closest("section") ?? document;
    const chips = [...section.querySelectorAll("*")].filter((el) => el.getClientRects().length > 0 && !g?.contains(el) && el.children.length === 0 && el.textContent.trim() === "—");
    return { chips: chips.length, keyHasDash: (g?.textContent ?? "").includes("no EDHREC figure"), legendLeft: /—\s*=\s*no EDHREC/.test(section.textContent) };
  });

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: WIDTHS[0] });
  const page = await context.newPage();
  await signIn(page);
  for (const vp of WIDTHS) {
    await page.setViewportSize(vp);
    const open = async (url, label) => {
      await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
      await page.locator(`[role="group"][aria-label="${label}"]`).first().waitFor({ state: "attached", timeout: 45_000 }).catch(() => {});
      await page.waitForTimeout(600);
    };

    // The Lineup cards open collapsed: Expand all draws the keys.
    await page.goto(`${BASE}/decks?view=stats`, { waitUntil: "domcontentloaded" });
    await page.getByText("Expand all", { exact: true }).first().click({ timeout: 45_000 }).catch(() => {});
    await page.locator('[role="group"][aria-label="What the squares mean"]').first().waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(600);
    const shared = await measure(page, "What the squares mean");
    if (boxed("Lineup shared", shared, vp.width)) {
      check(`Lineup shared @${vp.width}: has a copy and no copy left`, /has a copy/i.test(shared.text) && /no copy left/i.test(shared.text), shared.text);
      await shot(page, "lineup-shared", vp.width, "What the squares mean");
    }
    const among = await measure(page, "What the strip marks mean");
    if (boxed("Lineup among", among, vp.width)) await shot(page, "lineup-among", vp.width, "What the strip marks mean");

    await open(`/decks/${DECK}?tab=games`, "What the squares mean");
    const games = await measure(page, "What the squares mean");
    if (boxed("Games matchups", games, vp.width)) {
      const sq = await page.evaluate(() => [...document.querySelectorAll("[data-matchups-key] [role=group] [data-mark], [data-matchups-key] [role=group] span[aria-hidden] > *")].map((e) => Math.round(e.getBoundingClientRect().width)));
      check(`Games matchups @${vp.width}: samples are the rows' 16px squares`, sq.length > 0 && sq.every((w) => w === 16), sq.join(","));
      await shot(page, "games-matchups", vp.width, "What the squares mean");
    }

    await open(`/commanders/${COMMANDER}`, "What the figures and dots mean");
    const syn = await measure(page, "What the figures and dots mean");
    if (boxed("Synergy", syn, vp.width)) {
      check(`Synergy @${vp.width}: synergy, of decks, owned, not owned`, ["synergy", "of decks", "owned", "not owned"].every((w) => syn.text.includes(w)), syn.text);
      check(`Synergy @${vp.width}: "no figure" is desktop only`, syn.text.includes("no figure") === vp.width >= 768, syn.text);
      await shot(page, "synergy", vp.width, "What the figures and dots mean");
    }
    const cov = await measure(page, "What the marks mean");
    if (boxed("Coverage", cov, vp.width)) {
      let d = await dashState(page);
      check(`Coverage @${vp.width}: per-panel dash legends gone`, !d.legendLeft);
      check(`Coverage @${vp.width}: dash entry matches the chips drawn`, d.keyHasDash === d.chips > 0, `chips=${d.chips} keyHasDash=${d.keyHasDash}`);
      // Expand every panel that offers it: the 40-card slice must keep the invariant.
      const toggles = page.locator('section:has([role="group"][aria-label="What the marks mean"]) button[aria-expanded="false"]:visible');
      for (let i = 0, n = await toggles.count(); i < n; i++) await toggles.nth(0).click({ timeout: 3_000 }).catch(() => {});
      await page.waitForTimeout(400);
      d = await dashState(page);
      check(`Coverage @${vp.width}: still one dash decision once expanded`, d.keyHasDash === d.chips > 0, `chips=${d.chips} keyHasDash=${d.keyHasDash}`);
      await shot(page, "coverage", vp.width, "What the marks mean");
    }
  }
  await context.close();
} finally {
  await browser.close();
}
if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall keys-charts checks passed");
