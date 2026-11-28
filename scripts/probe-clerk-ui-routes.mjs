// Clerk's prebuilt UI is fetched only by the documents that draw Clerk's challenge for suspicious sign-ups (Hugh, 2026-11-28).
//
// The claims, measured at 1300x900 and 390x844 from a network trace of each document load:
// - Signed out, `/` and `/sign-in` request none of Clerk's UI bundle (`/npm/@clerk/ui@…`) and carry no preload for it.
// - Signed in, `/`, `/decks` and `/collection` request none of it either, and Clerk still loads with the session: the reader is
//   signed in on each, and still signed in after a reload.
// - `/sign-up` and `/sso-callback` fetch it, Clerk's UI constructor is in place, and a Clerk UI component mounts there: the bundle
//   that draws the challenge is loaded and works. (A real challenge cannot be forced on the development instance; Clerk shows it
//   only to sign-ups its scoring finds suspicious.)
//
// Read-only: it signs the audit account in (a Clerk session, no app write) and loads pages. A local dev server only.
//
//   PROBE_BASE=http://localhost:3471 node scripts/probe-clerk-ui-routes.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
// A `+clerk_test` address signs in by code; any other needs its password.
const { E2E_AUDIT_USER_PASSWORD: PASSWORD } = EMAIL.includes("+clerk_test") ? {} : requireEnv(["E2E_AUDIT_USER_PASSWORD"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`probe:clerk-ui-routes refuses ${BASE}: a local dev server only.`);
const WIDTHS = [{ width: 1300, height: 900, mobile: false }, { width: 390, height: 844, mobile: true }];
const UI_REQUEST = /\/npm\/@clerk\/ui@/;

let failures = 0;
const report = (label, ok, saw = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${saw ? ` (${saw})` : ""}`);
};

/** Loads `path` as a fresh document and returns what it asked for of Clerk's UI, once Clerk has loaded and the network is quiet. */
async function load(page, path, { reload = false } = {}) {
  const asked = [];
  const onRequest = (r) => { if (UI_REQUEST.test(r.url())) asked.push(r.url()); };
  page.on("request", onRequest);
  try {
    if (reload) await page.reload({ waitUntil: "domcontentloaded" });
    else await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    const state = await page.evaluate(() => ({
      preloads: document.querySelectorAll('link[href*="/npm/@clerk/ui@"]').length,
      scripts: document.querySelectorAll("script[data-clerk-ui-script]").length,
      ctor: typeof window.__internal_ClerkUICtor === "function",
      signedIn: !!window.Clerk?.user,
      at: location.pathname,
    }));
    return { ...state, requests: asked.length };
  } finally {
    page.off("request", onRequest);
  }
}

const noUI = (s) => s.requests === 0 && s.preloads === 0 && s.scripts === 0 && !s.ctor;
const sawUI = (s) => `requests=${s.requests} preloads=${s.preloads} scripts=${s.scripts} ctor=${s.ctor} at=${s.at}`;

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const err = await page.evaluate(async ([email, password]) => {
    try {
      const si = window.Clerk.client.signIn;
      let a = email.includes("+clerk_test") ? await si.create({ identifier: email }) : await si.create({ identifier: email, password });
      if (a.status === "needs_first_factor" || a.status === "needs_client_trust") {
        const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
        await si.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
        a = await si.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (a.status !== "complete") return a.status;
      await window.Clerk.setActive({ session: a.createdSessionId });
      return null;
    } catch (e) { return e?.errors?.[0]?.longMessage ?? String(e); }
  }, [EMAIL, PASSWORD]);
  if (err) throw new Error(`sign-in failed: ${err}`);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const { width, height, mobile } of WIDTHS) {
    const w = `@${width}`;
    const opts = { viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" };

    // Signed out.
    const out = await browser.newContext(opts);
    const op = await out.newPage();
    await setupClerkTestingToken({ page: op });
    for (const path of ["/", "/sign-in"]) {
      const s = await load(op, path);
      report(`${w} signed out ${path}: none of Clerk's UI`, noUI(s), sawUI(s));
    }
    for (const path of ["/sign-up", "/sso-callback"]) {
      const s = await load(op, path);
      report(`${w} signed out ${path}: Clerk's UI fetched and its constructor in place`, s.requests > 0 && s.ctor, sawUI(s));
    }
    // A Clerk UI component mounts on the sign-up's document: what draws the challenge works there. It must draw its card and
    // title (`.cl-cardBox .cl-headerTitle`), so an error or an empty host does not count.
    await load(op, "/sign-up");
    const mounted = await op.evaluate(async () => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      window.Clerk.mountWaitlist(host);
      for (let i = 0; i < 100 && !host.querySelector(".cl-cardBox .cl-headerTitle"); i++) await new Promise((r) => setTimeout(r, 100));
      const ok = !!host.querySelector(".cl-cardBox .cl-headerTitle");
      window.Clerk.unmountWaitlist(host);
      host.remove();
      return ok;
    }).catch((e) => `threw: ${String(e).slice(0, 120)}`);
    report(`${w} signed out /sign-up: a Clerk UI component mounts`, mounted === true, String(mounted));
    await out.close();

    // Signed in: the session holds on every route with no UI, and across a reload.
    const inn = await browser.newContext(opts);
    const ip = await inn.newPage();
    await signIn(ip);
    for (const path of ["/", "/decks", "/collection"]) {
      const s = await load(ip, path);
      report(`${w} signed in ${path}: none of Clerk's UI, still signed in`, noUI(s) && s.signedIn && s.at === path, sawUI(s) + ` signedIn=${s.signedIn}`);
    }
    await load(ip, "/decks");
    const r = await load(ip, "/decks", { reload: true });
    report(`${w} signed in /decks reloaded: still signed in, none of Clerk's UI`, noUI(r) && r.signedIn && r.at === "/decks", sawUI(r) + ` signedIn=${r.signedIn}`);
    await inn.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `${failures} check(s) failed` : "all checks passed");
process.exit(failures ? 1 : 0);
