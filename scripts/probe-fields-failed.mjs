// probe:fields-failed: the draw-fields batch a reader is waiting on fails past its last retry (Sentry THE-99-N, "Failed to fetch").
// error-placement.md W3: a failed read stays in its surface. With `/api/collection-fields` (and `/api/discovery-fields`) failing at the
// network, Show more asks for rows whose fields never arrive; after the loop's three pauses (1 s, 3 s, 9 s) one `[data-testid=fields-failed]`
// line draws UNDER the list with a Try again button, the list stays `aria-busy` at full opacity (never dimmed), and no toast draws. With the
// route let through, Try again asks again, the rows land, and the line and `aria-busy` leave. At 390x844 and 1300x900 on /collection and /discover.
//
// Signs in as E2E_AUDIT_USER_EMAIL (a +clerk_test address; its only write is the About gate in user_prefs, as the other probes do). The account
// needs more than the first window of both lists (the audit account holds 4.5k cards). Local dev only (PROBE_BASE must be localhost).
//
//   PROBE_BASE=http://localhost:3187 pnpm probe:fields-failed [--expect-fail]
//   PROBE_SHOTS=<dir> photographs the line at each viewport.
//
// --expect-fail inverts the exit code. MUTATION (restored after): not rendering `FieldsFailed` in `collection/browser.tsx` or
// `commanders/discovery-view.tsx`, or never setting `gaveUp` in `ui/use-withheld-fields.ts`, fails the line checks.
import { join } from "node:path";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clearAboutSheet } from "./lib/about-clear.mjs";

requireEnv(["CLERK_SECRET_KEY", "DATABASE_URL"]);
const EMAIL = process.env.E2E_AUDIT_USER_EMAIL ?? process.env.SWEEP_EMAIL ?? "";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const EXPECT_FAIL = process.argv.includes("--expect-fail");
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
if (!EMAIL.includes("+clerk_test")) throw new Error("SWEEP_EMAIL must be a +clerk_test address.");

const VIEWPORTS = [
  { tag: "390", width: 390, height: 844, isMobile: true, hasTouch: true },
  { tag: "1300", width: 1300, height: 900 },
];
const SURFACES = [
  { name: "/collection", path: "/collection", api: "**/api/collection-fields**" },
  { name: "/discover", path: "/commanders/discover", api: "**/api/discovery-fields**" },
];
// The loop's pauses (1 s + 3 s + 9 s) plus the three failing round trips.
const GIVE_UP_MS = 30_000;

let failures = 0;
let checks = 0;
function report(label, ok, saw) {
  checks += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}: ${saw}`);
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
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        if (!factor?.emailAddressId) return "no email_code first factor";
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  // proxy.ts sends a reader below ABOUT_VERSION to /about, so clear the gate (what the app's own dismiss writes).
  const { version } = JSON.parse(readFileSync(new URL("../src/lib/copy/about.version.json", import.meta.url), "utf8"));
  const uid = await page.evaluate(() => window.Clerk.user.id);
  await neon(process.env.DATABASE_URL)`insert into user_prefs (user_id, about_version_seen) values (${uid}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, uid);
}



async function run(browser, vp, surface) {
  const tag = `${vp.tag} ${surface.name}`;
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, serviceWorkers: "block" });
  const page = await context.newPage();
  try {
    await signIn(page);
    // A transport failure, not an abort of ours: the TypeError "Failed to fetch" Sentry THE-99-N recorded.
    let open = false;
    let asks = 0;
    await page.route(surface.api, (route) => {
      asks += 1;
      return open ? route.continue() : route.abort("failed");
    });
    await page.goto(`${BASE}${surface.path}`, { waitUntil: "domcontentloaded" });
    const more = page.getByRole("button", { name: /^show\b.*\bmore\b/i }).first();
    await more.waitFor({ timeout: 30_000 });
    const line = page.getByTestId("fields-failed");
    report(`${tag}: no line before anyone waits`, (await line.count()) === 0, `lines=${await line.count()}`);
    await more.click();
    await page.waitForTimeout(500);
    const busy = await page.locator('[aria-busy="true"]').first().evaluate((el) => ({ opacity: getComputedStyle(el).opacity, bottom: el.getBoundingClientRect().bottom + scrollY })).catch(() => null);
    report(`${tag}: the list waits aria-busy at full opacity while it retries`, busy !== null && Number(busy.opacity) === 1, JSON.stringify(busy));
    report(`${tag}: no line while a retry is still coming`, (await line.count()) === 0, `lines=${await line.count()}`);
    await line.waitFor({ timeout: GIVE_UP_MS });
    const seen = await line.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const list = document.querySelector('[aria-busy="true"]');
      const listBottom = list ? list.getBoundingClientRect().bottom : null;
      return {
        top: box.top,
        listBottom,
        text: el.textContent,
        alerts: el.querySelectorAll('[role="alert"]').length,
        retry: [...el.querySelectorAll("button")].map((b) => b.textContent),
        listBusy: list?.getAttribute("aria-busy") ?? null,
        listOpacity: list ? getComputedStyle(list).opacity : null,
        toasts: document.querySelectorAll("[data-toast], [role=status] [data-toast]").length,
      };
    });
    report(`${tag}: one warning line names the thing`, seen.alerts === 1 && /couldn.t load/i.test(seen.text ?? ""), JSON.stringify(seen));
    report(`${tag}: the line sits under the list`, seen.listBottom === null || seen.top >= seen.listBottom - 1, `top=${seen.top} listBottom=${seen.listBottom}`);
    report(`${tag}: Try again is beside it`, seen.retry.length === 1 && /try again/i.test(seen.retry[0]), JSON.stringify(seen.retry));
    report(`${tag}: the list keeps full opacity`, seen.listOpacity === null || Number(seen.listOpacity) === 1, `opacity=${seen.listOpacity}`);
    report(`${tag}: no toast`, seen.toasts === 0, `toasts=${seen.toasts}`);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `fields-failed-${vp.tag}-${surface.name.slice(1)}.png`) });
    const before = asks;
    open = true;
    await line.getByRole("button", { name: /try again/i }).click();
    await line.waitFor({ state: "detached", timeout: 15_000 });
    report(`${tag}: Try again asks again and the line leaves`, asks > before, `asks ${before} -> ${asks}`);
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30_000 });
    report(`${tag}: the rows land and aria-busy leaves`, true, "aria-busy gone");
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) for (const surface of SURFACES) await run(browser, vp, surface);
} finally {
  await browser.close();
}
console.log(failures === 0 ? `All ${checks} checks passed.` : `${failures} of ${checks} checks failed.`);
process.exit(EXPECT_FAIL ? (failures > 0 ? 0 : 1) : failures > 0 ? 1 : 0);
