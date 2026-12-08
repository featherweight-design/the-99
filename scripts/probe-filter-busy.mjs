// probe:filter-busy: a Collection filter value pressed while its rows are still arriving waits at full ink (pending pattern K1,
// handoff undim_chassis_tracker F5). With the withheld-fields reply (`/api/collection-fields`) held, the pressed colour pip is lit,
// carries `aria-busy` and draws `[data-busy-edge]` under it in the press's own render, at computed opacity 1; the list keeps `aria-busy`
// and its drawn rows; every other pip stays idle. When the rows land the edge and `aria-busy` leave. Both widths: the wide
// form at 1300, the filter sheet's pips at 390.
//
// Signs in as E2E_AUDIT_USER_EMAIL (a +clerk_test address; its only write is the About gate in user_prefs, as the other
// probes do) and presses; nothing else is written. The account needs a collection larger than the first window (the audit
// account holds 4.5k cards). Local dev only (PROBE_BASE must be localhost).
//
//   PROBE_BASE=http://localhost:3187 pnpm probe:filter-busy [--expect-fail]
//   PROBE_SHOTS=<dir> photographs the pip mid-wait.
//
// --expect-fail inverts the exit code. MUTATION (restored after): dropping the `data-busy-edge` span in `ui/colour-pips.tsx`
// fails the edge checks; not passing `busy` from `collection/browser.tsx` fails all of them.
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



async function run(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, serviceWorkers: "block" });
  const page = await context.newPage();
  try {
    await signIn(page);
    // The withheld-fields reply is held until the probe lets it go, so the press has rows still arriving to wait on.
    let held = 0;
    let release;
    const gate = new Promise((r) => (release = r));
    await page.route("**/api/collection-fields", async (route) => {
      held += 1;
      await gate;
      await route.continue().catch(() => {});
    });
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: /^Cards/ }).first().waitFor({ timeout: 30_000 }).catch(() => {});
    if (vp.width < 768) {
      await page.getByRole("button", { name: /^Filter/ }).first().click();
      await page.getByText(/^Filter cards$/i).first().waitFor();
    }
    const pip = page.getByRole("group", { name: /colou?r/i }).getByRole("switch").first();
    await pip.waitFor({ timeout: 15_000 }).catch(async (e) => {
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `filter-busy-${vp.tag}-nopip.png`) });
      throw e;
    });
    const name = (await pip.getAttribute("aria-label")) ?? "first pip";
    // Stamp the press and the first frame the edge draws, in the page's own clock.
    await pip.evaluate((el) => {
      window.__t = { press: 0, edge: 0 };
      el.addEventListener("click", () => {
        window.__t.press = performance.now();
        const tick = () => {
          if (el.querySelector("[data-busy-edge]") || el.parentElement?.querySelector("[data-busy-edge]")) window.__t.edge = performance.now();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, { capture: true });
    });
    await pip.click();
    await page.waitForTimeout(400);
    const during = await pip.evaluate((el) => {
      const host = el.closest("[role=group]") ?? el.parentElement;
      return {
        pressed: el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-pressed") === "true",
        busy: el.getAttribute("aria-busy"),
        edges: host.querySelectorAll("[data-busy-edge]").length,
        opacity: getComputedStyle(el).opacity,
        stamps: window.__t,
        busyNodes: [...document.querySelectorAll('[aria-busy=true]')].map((n) => n.tagName + ':' + (n.getAttribute('aria-label') ?? n.getAttribute('data-testid') ?? '')).slice(0, 5),
      };
    });
    report(`${vp.tag}: a request for the withheld rows is held`, held >= 1, `held=${held}`);
    report(`${vp.tag}: ${name} is lit at the press`, during.pressed, JSON.stringify(during));
    report(`${vp.tag}: the pressed pip carries aria-busy`, during.busy === "true", `aria-busy=${during.busy}`);
    report(`${vp.tag}: one busy edge under it`, during.edges === 1, `edges=${during.edges}`);
    report(`${vp.tag}: the edge draws in the press's own render (under 300 ms on the dev server)`, during.stamps.edge > 0 && during.stamps.edge - during.stamps.press < 300, `ms=${(during.stamps.edge - during.stamps.press).toFixed(1)}`);
    report(`${vp.tag}: nothing dims while it waits`, Number(during.opacity) === 1, `opacity=${during.opacity}`);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `filter-busy-${vp.tag}.png`) });
    release();
    await page.waitForFunction(() => !document.querySelector("[data-busy-edge]"), null, { timeout: 30_000 });
    const after = await pip.evaluate((el) => el.getAttribute("aria-busy"));
    report(`${vp.tag}: the edge and aria-busy leave when the rows land`, after === null, `aria-busy=${after}`);
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) await run(browser, vp);
} finally {
  await browser.close();
}
console.log(failures === 0 ? `All ${checks} checks passed.` : `${failures} of ${checks} checks failed.`);
process.exit(EXPECT_FAIL ? (failures > 0 ? 0 : 1) : failures > 0 ? 1 : 0);
