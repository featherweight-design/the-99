// Walkthrough B3, in a browser at 390 and 1300 (read-only; the audit account's collection is only read):
//   3.2a  Typing in the Collection search keeps the input live (every key is in the box at once) while the list under it
//         waits for a pause: right after the last key the list is unchanged, a moment later it has filtered.
//   3.2b  With many filters on at 390, "Clear all filters" is on screen, inside the chassis, and a press clears them.
//   4.2   With the keyboard up (a visual viewport shorter than the layout viewport) the card search sheet's page-colour
//         backdrop still reaches the bottom of the layout viewport, so the page's own search bar cannot show through.
//         A headless browser has no on-screen keyboard: the probe shrinks window.visualViewport's height to stand in for it.
//
//   PROBE_OUT=<dir> PROBE_BASE=http://localhost:3213 E2E_AUDIT_USER_EMAIL=... node scripts/probe-walkthrough-b3.mjs

import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const OUT = process.env.PROBE_OUT ?? "/tmp/b3";
mkdirSync(OUT, { recursive: true });

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

// The input's own clear mark (a ✕) appears with the first letter and the live region announces a count after a change;
// the list is what is compared.
const listText = (page) => page.evaluate(() => (document.querySelector("main")?.innerText ?? "").replaceAll("✕", "").replace(/\n[^\n]* results\n/g, "\n").replace(/\n+/g, "\n"));

async function search(page, tag) {
  await page.goto(`${BASE}/collection?view=rows`, { waitUntil: "networkidle" });
  const box = page.getByRole("searchbox", { name: "Search your cards" }).or(page.getByPlaceholder(/search your cards/i)).first();
  await box.waitFor({ timeout: 20_000 });
  await box.click();
  await page.waitForTimeout(1500);
  const before = await listText(page);
  await page.keyboard.type("sol", { delay: 20 });
  await page.waitForTimeout(60);
  const live = await box.inputValue();
  const early = await listText(page);
  report(`${tag} 3.2a every key is in the box at once`, live === "sol", `value "${live}"`);
  report(`${tag} 3.2a the list has not re-filtered 60ms after the last key`, early === before);
  await page.waitForTimeout(900);
  const late = await listText(page);
  report(`${tag} 3.2a the list filters once typing pauses`, late !== before);
  await page.screenshot({ path: `${OUT}/search-${tag}.png` });
  // A Clear press does not wait.
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Backspace");
  await page.waitForTimeout(900);
  const total = (t) => t.match(/^[\d,]{3,}$/m)?.[0];
  report(`${tag} 3.2a deleting the text restores the full count`, (await box.inputValue()) === "" && total(await listText(page)) === total(before), `${total(before)}`);
}

async function clearAll(page) {
  const params = "view=rows&q=legendary+creature+goblin&c=W,U,B,R,G&m=exact&t=Creature,Instant,Sorcery,Artifact,Enchantment,Land,Planeswalker&avail=free&s=cmd,c13,c14,c15,c16,c17,c18,c19,c20,c21,cmr,2x2,m21,khm,neo,snc,mh2,mh3";
  await page.goto(`${BASE}/collection?${params}`, { waitUntil: "networkidle" });
  const btn = page.locator("[data-collection-chip-shelf] > button");
  await btn.waitFor({ timeout: 20_000 });
  const chipCount = await page.locator("[data-collection-chip-shelf] [aria-label^=\"Remove\"]").count();
  console.log(`       (${chipCount} chips on)`);
  const vp = page.viewportSize();
  const r = await btn.boundingBox();
  const chips = await page.locator("[data-collection-chip-shelf]").boundingBox();
  const inView = !!r && r.x >= 0 && r.x + r.width <= vp.width + 0.5 && r.y >= 0 && r.y + r.height <= vp.height;
  const insideChassis = !!r && !!chips && r.y >= chips.y - 0.5 && r.y + r.height <= chips.y + chips.height + 0.5;
  report("3.2b Clear all filters is on screen at 390 with many filters on", inView, JSON.stringify(r));
  report("3.2b and inside the chip shelf", insideChassis, `row ${JSON.stringify(chips)}`);
  await page.screenshot({ path: `${OUT}/clear-all-390.png` });
  await btn.click();
  await page.waitForTimeout(400);
  report("3.2b a press clears them", (await page.locator("[data-collection-chip-shelf]").count()) === 0);
}

async function keyboard(page) {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Search all cards", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Search all cards" });
  await sheet.waitFor({ timeout: 5000 });
  // The keyboard: a visual viewport 330px shorter than the layout viewport, panned a little (iOS does both).
  await page.evaluate(() => {
    const vv = window.visualViewport;
    const h = window.innerHeight - 330;
    Object.defineProperty(vv, "height", { configurable: true, get: () => h });
    Object.defineProperty(vv, "offsetTop", { configurable: true, get: () => 40 });
    vv.dispatchEvent(new Event("resize"));
  });
  await page.keyboard.type("sol", { delay: 20 });
  await page.waitForTimeout(300);
  const probe = await page.evaluate(() => {
    const sheet = document.querySelector("[data-card-search-sheet]");
    const r = sheet.getBoundingClientRect();
    const bottom = window.innerHeight - 2;
    // What the eye sees at the bottom strip, below the sheet's own frame: the topmost element there.
    const el = document.elementFromPoint(window.innerWidth / 2, Math.max(r.bottom + 4, 0) < bottom ? r.bottom + 4 : bottom);
    const cs = getComputedStyle(sheet, "::before");
    return { sheetBottom: r.bottom, layoutH: window.innerHeight, hit: el?.closest("[data-card-search-sheet]") !== null, before: { pos: cs.position, bg: cs.backgroundColor } };
  });
  report("4.2 the sheet frame stops short of the layout bottom with the keyboard up (the cause)", probe.sheetBottom < probe.layoutH - 10, `sheet bottom ${probe.sheetBottom} < ${probe.layoutH}`);
  report("4.2 the strip below the frame is still the sheet's backdrop, not the page", probe.hit, JSON.stringify(probe.before));
  await page.screenshot({ path: `${OUT}/keyboard-390.png` });
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const [tag, width, height] of [["390", 390, 844], ["1300", 1300, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500 });
    const page = await ctx.newPage();
    await signIn(page);
    await search(page, tag);
    if (width < 500) {
      await clearAll(page);
      await keyboard(page);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
