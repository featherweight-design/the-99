// Card details' combo line: a pointer press on the "In <deck>" link draws no ring; keyboard focus still does (:focus-visible).
// Finds a combo partner already slotted in another deck (the where-line carries a link to /decks/<id>).
// Makes no writes. Run by hand against a dev server serving this worktree:
//   PROBE_BASE=http://localhost:3187 node scripts/probe-card-deck-link-ring.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

const ROUTE = { path: "/collection?view=rows", trigger: 'button[aria-label*="cop"]:visible' };
const LINK = '[data-testid="combo-partners-block"] [data-where-line] a[href^="/decks/"]:visible';
// What the eye sees on the link: its own outline, a box-shadow ring, and any ancestor outline on the combo line.
const ring = (link) =>
  link.evaluate((a) => {
    const draws = (el) => {
      const cs = getComputedStyle(el);
      return (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none";
    };
    const own = getComputedStyle(a);
    const line = a.closest("[data-combo-line]");
    return {
      link: draws(a),
      line: line ? draws(line) : false,
      text: `link outline ${own.outlineStyle} ${own.outlineWidth}, shadow ${own.boxShadow}`,
    };
  });

async function run(width, height) {
  const tag = String(width < 768 ? 390 : 1300);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height } });
  const signer = await context.newPage();
  try {
    await signIn(signer);
    const page = await context.newPage();
    await signer.close();
    await page.goto(`${BASE}${ROUTE.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2_500);
    const triggers = onPage(page, ROUTE.trigger);
    const count = Math.min(await triggers.count(), 60);
    let found = false;
    for (let i = 0; i < count && !found; i++) {
      if (!(await triggers.nth(i).click({ timeout: 3_000 }).then(() => true, () => false))) continue;
      await page.waitForTimeout(1_500);
      if ((await page.locator('[data-testid="combo-partners-block"]').count()) === 0) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(700);
        continue;
      }
      const all = page.getByRole("button", { name: "All details" }).first();
      if (await all.isVisible().catch(() => false)) {
        await all.click();
        await page.waitForTimeout(900);
      }
      const toggle = page.locator('[data-testid="combo-partners-block"] button[aria-expanded]:visible').first();
      if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-expanded")) === "false") {
        await toggle.click();
        await page.waitForTimeout(600);
      }
      const link = page.locator(LINK).first();
      if ((await link.count()) === 0) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(700);
        continue;
      }
      found = true;
      const before = page.url();
      const box = await link.boundingBox();
      // Hold the press: mouse down, no release.
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const held = await ring(link);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/deck-link-press-held-${tag}.png` });
      // Release off the link so the hold does not navigate.
      await page.mouse.move(2, 2);
      await page.mouse.up();
      report(`${tag} · a held pointer press on the deck-name link draws no ring`, !held.link && !held.line, held.text);
      await page.waitForTimeout(300);
      if (page.url() !== before) await page.goBack().catch(() => null);
      // Keyboard focus still draws one.
      await link.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const kb = await ring(link);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/deck-link-keyboard-${tag}.png` });
      report(`${tag} · keyboard focus on the deck-name link still draws a ring`, kb.link, kb.text);
    }
    if (!found) report(`${tag} · a card whose combo partner sits in another deck`, false, "none of the first cards had one — nothing measured");
  } finally {
    await browser.close();
  }
}

await clerkSetup();
await run(390, 844);
if (!process.env.PROBE_PHONE_ONLY) await run(1300, 900);
if (failures > 0) {
  console.log(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
