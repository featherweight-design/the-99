// Card details' combo cards: a pointer press draws no ring, and Back from a combo partner walks the layers
// (partner card, combo sheet, origin card) to the route instead of leaving the app.
// (Reported on Android: Collection > card > combo card > Back > Back closed the app; not reproduced here yet.)
// Makes no writes. Run by hand against a dev server serving this worktree:
//   PROBE_BASE=http://localhost:3000 node scripts/probe-card-partner-back.mjs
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
const dialogs = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="dialog"]')]
      .filter((d) => d.getClientRects().length > 0 && getComputedStyle(d).visibility !== "hidden")
      .map((d) => d.getAttribute("aria-label") ?? d.id ?? "(unnamed)"),
  );
const where = (page) => page.evaluate(() => ({ path: location.pathname, search: location.search, len: history.length, at: navigation.currentEntry?.index ?? -1, ents: navigation.entries().map((e) => new URL(e.url).pathname.slice(0, 11) + (new URL(e.url).search.includes('card=') ? '?card' : '')).join(' ') }));
async function back(page) {
  await page.goBack({ waitUntil: "commit" }).catch(() => null);
  await page.waitForTimeout(Number(process.env.PROBE_BACK_MS ?? 1_200));
}

const ROUTES = [
  { name: "collection", path: "/collection?view=rows", trigger: 'button[aria-label*="cop"]:visible' },
];

async function run(width, height, route) {
  const tag = `${width < 768 ? "390" : "1300"} ${route.name}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height } });
  const signer = await context.newPage();
  let page;
  try {
    await signIn(signer);
    // A fresh tab, so the route is its FIRST entry, as in an installed app opened on it: one Back too many leaves the app.
    page = await context.newPage();
    await signer.close();
    // The route is the FIRST entry, as in an installed app opened on it: one Back too many leaves the app.
    await page.goto(`${BASE}${route.path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2_500);
    const triggers = onPage(page, route.trigger);
    const count = Math.min(await triggers.count(), 40);
    let found = false;
    for (let i = 0; i < count && !found; i++) {
      if (!(await triggers.nth(i).click({ timeout: 3_000 }).then(() => true, () => false))) continue;
      await page.waitForTimeout(1_500);
      if ((await page.locator('[data-testid="combo-partners-block"]').count()) === 0) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(700);
        continue;
      }
      // On the phone the sheet opens as a teaser: the details column, and the combo block in it, draw only in the full sheet.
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
      const line = page.locator("[data-combo-press]:visible").first();
      if ((await line.count()) > 0) {
        found = true;
        const log = [];
        const snap = async (label) => {
          const w = await where(page);
          log.push(`${label}: idx ${w.at} [${w.ents}] dialogs ${JSON.stringify(await dialogs(page))} ${w.path}${w.search}`);
          return w;
        };
        await snap("card");
        // A pointer press on the line draws no ring; only keyboard focus does (:focus-visible).
        const box = await line.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        const held = await line.evaluate((b) => { const li = b.closest("[data-combo-line]"); const cs = getComputedStyle(li); return cs.outlineStyle + " " + cs.outlineWidth; });
        if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/combo-press-held-${width}.png` });
        // The release is the click that opens the combo sheet.
        await page.mouse.up();
        report(`${tag} · a pointer press on the combo line draws no outline`, held.startsWith("none"), `held outline ${held}`);
        await page.waitForTimeout(1_500);
        await snap("combo sheet");
        const plate = page.locator('[data-testid="receipt-tile"]:not([data-plate-still])').first();
        if ((await plate.count()) === 0) {
          report(`${tag} · the combo sheet draws a partner plate`, false, log.join(" | "));
          break;
        }
        await plate.click();
        await page.waitForTimeout(2_000);
        await snap("partner card");
        await back(page);
        const mid = await snap("back 1");
        await back(page);
        let closedAt = null;
        for (let n = 2; n <= 6 && closedAt === null; n++) {
          const w = await snap(`back ${n}`);
          if ((await dialogs(page)).length === 0 && w.path === route.path.split("?")[0] && !w.search.includes("card=")) closedAt = n;
          else await back(page);
        }
        console.log(`  ${tag}\n    ${log.join("\n    ")}`);
        const final = await where(page);
        report(`${tag} · Back walks the layers and lands on the route, not out of the app`, closedAt !== null && final.path === route.path.split("?")[0], `closed after Back ${closedAt}, now at ${final.path}${final.search}`);
        void mid;
      } else {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(700);
      }
    }
    if (!found) report(`${tag} · a card with a combo partner`, false, "none of the first cards had one — nothing measured");
  } finally {
    await browser.close();
  }
}

await clerkSetup();
for (const route of ROUTES) {
  await run(390, 844, route);
  if (!process.env.PROBE_PHONE_ONLY) await run(1300, 900, route);
}
if (failures > 0) {
  console.log(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
