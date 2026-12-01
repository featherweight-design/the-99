// probe:tour-picture: Home's tour, pressed in a real browser at 390x844 and 1300x900.
//
// The claim: pressing Next from a step with a picture to another step with one never paints the previous step's picture
// in the new step's card. Its picture box stays empty until the new picture has arrived, and then shows it.
//
// Why it needs an engine: a reused <img> whose src changes keeps drawing the last image it decoded until the new one is
// ready (its `currentSrc` stays the old file). jsdom loads no images. The probe holds the Decks picture back for 1.5s, so the gap
// is wide enough to see, then photographs the picture box mid-wait: it must be empty (one flat color), not the old picture.
//
// READ-ONLY: it signs in and opens the tour with `/?tour=1`, which a replay leaves unstamped (`home-tour.tsx`); it writes nothing.
//
//   PROBE_BASE=http://localhost:3361 pnpm probe:tour-picture
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import sharp from "sharp";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const CLERK_KEY = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
if (!CLERK_KEY.startsWith("pk_test_")) throw new Error("refusing: not a Clerk development instance");

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];
// The two pictured steps in a row (`STEPS` in src/lib/discovery/tour-steps.ts) and their files (`tourPictureSrc`).
const OLD = "/tour-commanders.webp";
const NEW = "/tour-decks.webp";
const HOLD_MS = 1500;
const shrink = (png) => sharp(png).resize(24, 24, { fit: "fill" }).removeAlpha().raw().toBuffer();
const meanDiff = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};
// Mean per-channel difference (0 to 255) at 24x24 under which the box is one flat colour.
const FLAT_BELOW = 2;
// The same box filled flat with its own average colour: what an empty picture box looks like.
const flat = (a) => {
  const mean = [0, 1, 2].map((c) => {
    let sum = 0;
    for (let i = c; i < a.length; i += 3) sum += a[i];
    return sum / (a.length / 3);
  });
  return Buffer.from(a.map((_, i) => Math.round(mean[i % 3])));
};

let failures = 0;
let passes = 0;
function check(width, label, ok, detail = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
}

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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: w.width, height: w.height },
      serviceWorkers: "block",
      isMobile: w.phone,
      hasTouch: w.phone,
    });
    const page = await context.newPage();
    try {
      await signIn(page);
      await page.goto(`${BASE}/?tour=1`, { waitUntil: "domcontentloaded" });
      const dialog = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Next", exact: true }) });
      const next = dialog.getByRole("button", { name: "Next", exact: true });
      // Step on until the Commanders picture is up and drawn.
      for (let i = 0; i < 6; i++) {
        const shown = await page
          .locator("[data-tour-picture]")
          .evaluateAll((els, old) => els.some((el) => el.currentSrc.endsWith(old) && el.complete && el.naturalWidth > 0), OLD)
          .catch(() => false);
        if (shown) break;
        await next.waitFor({ timeout: 60_000 });
        await next.click();
        await page.waitForTimeout(400);
      }
      await page.waitForFunction(
        (old) => [...document.querySelectorAll("[data-tour-picture]")].some((el) => el.currentSrc.endsWith(old) && el.complete && el.naturalWidth > 0),
        OLD,
        { timeout: 30_000 },
      );

      // Hold the next step's picture back, press Next, and photograph the picture box while the new one is still on its way.
      await page.route(`**${NEW}*`, async (route) => {
        await new Promise((r) => setTimeout(r, HOLD_MS));
        await route.continue();
      });
      if (w.phone) await next.tap();
      else await next.click();
      await page.waitForTimeout(400);
      const box = page.locator("[data-tour-picture]:visible").first();
      const pending = await box.evaluate((el, nu) => Boolean(el.getAttribute("src")?.endsWith(nu)) && !el.complete, NEW).catch(() => false);
      const mid = await shrink(await box.screenshot());
      // An empty box is one flat colour. The old picture, kept on screen under the new step's crop, is not (about 8).
      const toFlat = meanDiff(mid, flat(mid));
      check(w.name, "while the new picture loads, its box is empty, not the previous step's picture", pending && toFlat < FLAT_BELOW, `new picture pending=${pending}, mean difference from a flat box ${toFlat.toFixed(1)} (empty below ${FLAT_BELOW})`);

      await page.waitForFunction(
        (nu) => [...document.querySelectorAll("[data-tour-picture]")].some((el) => el.currentSrc.endsWith(nu) && el.complete && el.naturalWidth > 0),
        NEW,
        { timeout: 30_000 },
      ).then(() => true, () => false).then((ok) => check(w.name, "the new step's picture arrives and draws", ok));
    } catch (error) {
      check(w.name, "the run reached its checks", false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures > 0 || passes === 0 ? 1 : 0);
