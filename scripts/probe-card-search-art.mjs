// A search result and the card details it opens draw the SAME printing, at 390 and at 1300. It searches a card
// with many printings (default Farseek: the catalog's one printing is not the one the shop stocks cheapest), reads
// the result row's thumbnail, presses the row, and checks the card's art is that printing (same Scryfall id in the
// image path). Before the fix the row drew `cards.image_uri` and the sheet opened on `chainArt`'s printing.
//
//   PROBE_BASE=http://localhost:3437 pnpm probe:card-search-art
//
// Reads only: it opens a card and writes nothing but the browser's own recent-cards entry.

import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const QUERY = process.env.PROBE_QUERY ?? "Farseek";

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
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

/** The Scryfall id in an image URL (`.../front/a/b/<uuid>.jpg?...`), or null. */
const printingId = (src) => src?.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|png)/)?.[1] ?? null;

async function leg(browser, tag, viewport, touch) {
  const context = await browser.newContext({ viewport, hasTouch: touch });
  const page = await context.newPage();
  await signIn(page);
  await page.goto(`${BASE}/collection`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Search all cards", exact: true }).first().click();
  const sheet = page.getByRole("dialog", { name: "Search all cards" });
  await sheet.getByRole("combobox").fill(QUERY);
  const option = sheet.getByRole("option").first();
  await option.waitFor({ timeout: 15_000 });
  const thumb = await option.locator("img").first().getAttribute("src");
  report(`${tag} the row draws a printing`, Boolean(printingId(thumb)), thumb ?? "no image");
  await option.click();
  // The sheet gives way to the card (its own dialog) on a press.
  await sheet.waitFor({ state: "hidden", timeout: 15_000 });
  const card = page.locator('[role="dialog"]').last();
  await card.waitFor({ timeout: 15_000 });
  // Let the sheet settle on its printing: the first image with art that is a card face.
  await page.waitForTimeout(1500);
  // The sheet draws its art as a background image on a plate (and an img elsewhere): read both.
  const srcs = await card.evaluate((el) => [
    ...[...el.querySelectorAll("img")].map((i) => i.currentSrc || i.src),
    ...[...el.querySelectorAll("*")].map((e) => getComputedStyle(e).backgroundImage),
  ]);
  const ids = srcs.map(printingId).filter(Boolean);
  // The sheet's own art is the first card face it draws; a later one may be a sibling or a printing in its picker.
  report(`${tag} card details shows the row's printing`, ids[0] === printingId(thumb), `row ${printingId(thumb)}, sheet ${ids[0]}`);
  await context.close();
}

async function main() {
  await clerkSetup();
  const browser = await chromium.launch();
  await leg(browser, "390:", { width: 390, height: 844 }, true);
  await leg(browser, "1300:", { width: 1300, height: 900 }, false);
  await browser.close();
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
