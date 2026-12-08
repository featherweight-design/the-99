// probe:export-busy: Download CSV in the Export collection dialog is a Waits press (press registry, "Export collection").
// With the export reply held 2 s the pressed button draws the busy edge within two frames and keeps its label; nothing dims
// (computed opacity 1 at rest and busy) and nothing is natively disabled; a second press sends no second request; past 2 s
// "A big collection takes a few seconds." shows, then the saved line. A refusal (a 401 JSON, a 200 text/html sign-in page,
// an aborted body) draws the one MutationError line under the press, no toast, no file; the next press clears it. Closing the
// dialog while it waits aborts the request and draws nothing. The door is the head's Export at 1300 and the Cards toolbar's
// ⋯ then Export collection at 390.
//
// READ-ONLY: signs in as E2E_AUDIT_USER_EMAIL (a +clerk_test address; clears the About gate in user_prefs, as the other probes do)
// and presses; the export route only reads. The account needs a collection. Local dev only (PROBE_BASE must be localhost).
//
//   PROBE_BASE=http://localhost:3187 pnpm probe:export-busy [--expect-fail]
//   PROBE_SHOTS=<dir> photographs the dialog mid-wait.
//
// --expect-fail inverts the exit code: 0 only when at least one check failed, so a mutation run proves the probe measures
// something. MUTATION (one at a time, restored after): dropping `<BusyEdge busy={busy} />` and adding native `disabled={busy}`
// to Download CSV in `collection-export-dialog.tsx` fails the busy-edge and not-native-disabled checks; removing the
// `if (busy) return` guard fails the second-press check; aborting nothing on close fails the close check.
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

const HOLD_MS = 3500; // past the dialog's 2 s slow line, so that line has a window to show in
const VIEWPORTS = [
  { tag: "390", width: 390, height: 844, isMobile: true, hasTouch: true },
  { tag: "1300", width: 1300, height: 900 },
];
const SLOW = "A big collection takes a few seconds.";
const REFUSED = "We couldn\u2019t make your file. Try again.";
const SAVED = /Saved the-99-collection-\d{4}-\d{2}-\d{2}\.csv to your downloads\./;
const DOWNLOAD = "[data-testid^=collection-export-download]:visible";
const EXPORT = "**/api/collection/export";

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


const dialog = (page) => page.getByTestId("collection-export-dialog");

async function openDialog(page, phone) {
  // The saved file's anchor click can still be settling when the next goto starts: one retry on ERR_ABORTED.
  await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" }).catch(async (error) => {
    if (!/ERR_ABORTED/.test(String(error))) throw error;
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
  });
  if (phone) {
    await page.getByTestId("collection-cards-menu").waitFor({ timeout: 30_000 }).catch(async (error) => {
      if (SHOTS) await page.screenshot({ path: join(SHOTS, "door-missing.png") }).catch(() => {});
      const seen = await page.evaluate(() => ({ url: location.pathname, ids: [...document.querySelectorAll("[data-testid]")].map((n) => n.getAttribute("data-testid")).slice(0, 40), h1: document.querySelector("h1")?.textContent }));
      throw new Error(`no Cards menu: ${JSON.stringify(seen)}`, { cause: error });
    });
    await page.getByTestId("collection-cards-menu").click();
    await page.getByTestId("collection-export-phone").click();
  } else {
    await page.getByTestId("collection-export").waitFor({ timeout: 30_000 });
    await page.getByTestId("collection-export").click();
  }
  await dialog(page).waitFor({ timeout: 8000 });
  await page.locator(DOWNLOAD).waitFor({ timeout: 8000 });
}

const readButton = (page) =>
  page.locator(DOWNLOAD).evaluate((el) => ({
    busy: el.getAttribute("aria-busy"),
    aria: el.getAttribute("aria-disabled"),
    native: el.disabled,
    edge: !!el.querySelector("[data-busy-edge]"),
    opacity: Number(getComputedStyle(el).opacity),
    text: el.textContent.trim(),
  }));

/** Holds the export reply HOLD_MS then lets the real one through; counts what is sent. */
async function hold(page) {
  const seen = { sent: 0 };
  const handler = async (r) => {
    seen.sent += 1;
    await new Promise((res) => setTimeout(res, HOLD_MS));
    await r.continue().catch(() => {});
  };
  await page.route(EXPORT, handler);
  return { seen, off: () => page.unroute(EXPORT, handler) };
}

async function busyAndSaved(page, tag, phone) {
  await openDialog(page, phone);
  const rest = await readButton(page);
  report(`${tag} at rest: full opacity, not busy, not disabled`, rest.opacity === 1 && !rest.busy && rest.native === false, JSON.stringify(rest));
  const held = await hold(page);
  // Stamp the frame the press lands in and the frame the edge shows, in the page.
  await page.locator(DOWNLOAD).evaluate((el) => {
    window.__t = { press: 0, edge: 0 };
    el.addEventListener("click", () => {
      window.__t.press = performance.now();
      const tick = () => {
        if (el.querySelector("[data-busy-edge]")) window.__t.edge = performance.now();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { capture: true });
  });
  await page.locator(DOWNLOAD).click();
  await page.waitForTimeout(200);
  const s = await readButton(page);
  const t = await page.evaluate(() => window.__t);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `busy-${tag.slice(1)}.png`) }).catch(() => {});
  report(`${tag} busy: edge and aria-busy within two frames`, s.edge && s.busy === "true" && s.aria === "true" && t.edge - t.press < 40, `${JSON.stringify(s)} edge after ${Math.round(t.edge - t.press)}ms`);
  report(`${tag} busy: label kept`, s.text === "Download CSV", `text=${s.text}`);
  report(`${tag} busy: nothing dims`, s.opacity === 1, `opacity=${s.opacity}`);
  report(`${tag} busy: not natively disabled (focus stays)`, s.native === false, `disabled=${s.native}`);
  await page.locator(DOWNLOAD).click({ force: true }).catch(() => {});
  await page.waitForTimeout(150);
  report(`${tag} busy: a second press sends no second request`, held.seen.sent === 1, `sent=${held.seen.sent}`);
  const slowBefore = await page.getByText(SLOW).locator("visible=true").first().isVisible().catch(() => false);
  report(`${tag} busy: the slow line waits for 2 s`, !slowBefore, `visible early=${slowBefore}`);
  const slow = await page.getByText(SLOW).locator("visible=true").first().waitFor({ timeout: HOLD_MS + 4000 }).then(() => true, () => false);
  const saved = await page.getByText(SAVED).locator("visible=true").first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
  report(`${tag} past 2 s: the slow line shows (or the answer beat it)`, slow || saved, `slow=${slow}`);
  const dtext = saved ? "shown" : await dialog(page).innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 300)).catch(() => "no dialog");
  report(`${tag} answered: the saved line names the file`, saved, dtext);
  const after = await readButton(page);
  report(`${tag} answered: the busy state is gone`, !after.edge && !after.busy, JSON.stringify(after));
  await held.off();
  await page.keyboard.press("Escape");
}

async function refusal(page, tag, phone, name, fulfill) {
  await openDialog(page, phone);
  await page.route(EXPORT, fulfill);
  await page.locator(DOWNLOAD).click();
  const line = await page.getByText(REFUSED).locator("visible=true").first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  report(`${tag} refused (${name}): the line shows under Download`, line, line ? "shown" : "no line");
  const toasts = await page.locator("[role=status], [role=alert]").evaluateAll((els) => els.filter((e) => !e.closest("[role=dialog]") && /couldn.t make your file|Saved the-99/.test(e.textContent)).length);
  report(`${tag} refused (${name}): no toast, no saved line`, toasts === 0 && (await page.getByText(SAVED).locator("visible=true").count()) === 0, `${toasts} outside the dialog`);
  const s = await readButton(page);
  report(`${tag} refused (${name}): the press is ready again`, !s.edge && !s.busy && s.opacity === 1, JSON.stringify(s));
  await page.unroute(EXPORT, fulfill);
  const slowHold = await hold(page);
  await page.locator(DOWNLOAD).click();
  await page.waitForTimeout(250);
  const cleared = (await page.getByText(REFUSED).locator("visible=true").count()) === 0;
  report(`${tag} refused (${name}): the next press clears the line`, cleared, cleared ? "cleared" : "still shown");
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "detached", timeout: 4000 }).catch(() => {});
  await slowHold.off();
}

async function closeWhileBusy(page, tag, phone) {
  await openDialog(page, phone);
  let aborted = false;
  const handler = async (r) => {
    await new Promise((res) => setTimeout(res, HOLD_MS));
    await r.continue().catch(() => { aborted = true; });
  };
  await page.route(EXPORT, handler);
  page.on("requestfailed", (req) => { if (req.url().includes("/api/collection/export")) aborted = true; });
  await page.locator(DOWNLOAD).click();
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  const closed = await dialog(page).waitFor({ state: "detached", timeout: 4000 }).then(() => true, () => false);
  await page.waitForTimeout(HOLD_MS + 800);
  const drew = (await page.getByText(REFUSED).locator("visible=true").count()) + (await page.getByText(SAVED).locator("visible=true").count());
  report(`${tag} close while busy: the dialog closes and the request is aborted`, closed && aborted, `closed=${closed} aborted=${aborted}`);
  report(`${tag} close while busy: nothing is drawn (no refusal, no saved line)`, drew === 0, `${drew} line(s)`);
  await page.unroute(EXPORT, handler);
}

// The phone ⋯ opens a sheet named for the collection, with its two rows.
async function menuSheet(page, tag) {
  await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("collection-cards-menu").waitFor({ timeout: 30_000 });
  await page.getByTestId("collection-cards-menu").click();
  await page.getByTestId("collection-export-phone").waitFor({ timeout: 8000 });
  const names = await page.evaluate(() => [...document.querySelectorAll("[role=dialog]")].map((d) => ({ label: d.getAttribute("aria-label"), by: d.getAttribute("aria-labelledby") && document.getElementById(d.getAttribute("aria-labelledby"))?.textContent, text: d.textContent.replace(/\s+/g, " ").slice(0, 120) })));
  console.log(JSON.stringify(names));
  await page.keyboard.press("Escape");
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const vp of VIEWPORTS) {
    const { tag: vtag, ...size } = vp;
    const tag = `@${vtag}`;
    const phone = !!size.isMobile;
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: phone, hasTouch: !!size.hasTouch, serviceWorkers: "block", acceptDownloads: true });
    const page = await context.newPage();
    try {
      await signIn(page);
      for (const step of [
        ...(phone ? [() => menuSheet(page, tag)] : []),
        () => busyAndSaved(page, tag, phone),
        () => refusal(page, tag, phone, "401 JSON", (r) => r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"sign in"}' })),
        () => refusal(page, tag, phone, "200 text/html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<html>Sign in</html>" })),
        () => refusal(page, tag, phone, "aborted body", (r) => r.abort("failed")),
        () => closeWhileBusy(page, tag, phone),
      ]) {
        try { await step(); } catch (error) { report(`${tag} step`, false, String(error).split("\n")[0]); }
      }
    } finally {
      await context.close();
    }
  }
} catch (error) {
  console.error(String(error).split("\n")[0]);
  failures += 1;
} finally {
  await browser.close();
}
if (checks === 0) failures += 1;
console.log(failures === 0 ? `\nAll ${checks} checks passed.` : `\n${failures} check(s) failed of ${checks}.`);
process.exitCode = EXPECT_FAIL ? (failures > 0 ? 0 : 1) : failures === 0 ? 0 : 1;
