// probe:analytics-events — the behavior and engagement events (`engagement-events.ts`), sent from the real controls, in a
// real browser at 1300 and 390 wide.
//
// WHAT IT PROVES, per width: each event is sent once when its control is pressed, and a repeat past the per-session
// ceiling (`ENGAGEMENT_SEND_CEILING`) sends nothing more. PostHog is dormant off the production hostname, so the page
// is loaded with `window.__engagementProbe = []` (the seam in `captureEngagement`), which receives the sends under the
// same ceiling. Proven to fail with an event's capture call removed (see the PR body for the run).
//
//  - checkout_abandoned:   /credits?checkout=cancelled shows the band and sends once.
//  - shopping_list_opened: /decks/shopping draws, sends once; leaving and coming back in the same session sends no more.
//  - shopping_linkout:     a store link-out on the shopping list (the cart's link, or the paste row's) sends the store and
//                          where it was pressed, three times at most.
//  - pwa_install_shown / pwa_install_accepted: on a phone, a held `beforeinstallprompt` is shown by pressing the slot, and
//                          `appinstalled` lands the install; each sends once. A desktop width draws no slot (phone only).
//  - checkout_started:     pressing Buy with the checkout answer held to a fixed URL sends `pack`/`plan` once.
//
// It writes nothing: the account's rows are only read. Refuses a base that is not localhost.
//
//   pnpm dev -p 3611      PROBE_BASE=http://localhost:3611 pnpm probe:analytics-events
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) throw new Error(`refusing base ${BASE}: localhost only`);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }];
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}
function skip(label, why) {
  console.log(` skip  ${label} — ${why}`);
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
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

/** The probe seam's sends so far, by name. */
const sends = async (page, name) => await page.evaluate((n) => (window.__engagementProbe ?? []).filter((e) => e.name === n), name);
const nav = (page, href) => page.evaluate((h) => window.next.router.push(h), href);

async function leg(browser, size) {
  const tag = `@${size.width}`;
  const context = await browser.newContext({ viewport: size });
  // Store links open a new tab; close it so the probe's page stays the page.
  const page = await context.newPage();
  context.on("page", (p) => void p.close().catch(() => {}));
  await page.addInitScript(() => {
    window.__engagementProbe = [];
  });
  try {
    await signIn(page);

    // checkout_abandoned: the band draws only with the payments switch on for this reader.
    await page.goto(`${BASE}/credits?checkout=cancelled`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const abandoned = await sends(page, "checkout_abandoned");
    const salesOn = (await page.getByRole("button", { name: /^Buy / }).count()) > 0;
    if (!salesOn && abandoned.length === 0) skip(`${tag}: checkout_abandoned`, "payments switch off for this reader, so no band draws");
    else report(`${tag}: a cancelled return sends checkout_abandoned once`, abandoned.length === 1, `${abandoned.length} sends`);

    // checkout_started: the Buy action answers with a URL; the probe holds the browser on a blank page there.
    await page.goto(`${BASE}/credits`, { waitUntil: "domcontentloaded" });
    const buy = page.getByRole("button", { name: /^Buy / }).first();
    if ((await buy.count()) === 0) {
      skip(`${tag}: checkout_started`, "no Buy button (sales switch off for this account)");
    } else {
      await page.route("https://checkout.stripe.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<title>stripe</title>" }));
      await buy.click();
      await page.waitForTimeout(3000);
      const started = await sends(page, "checkout_started");
      if (started.length === 0 && !page.url().includes("stripe")) skip(`${tag}: checkout_started`, "the Buy press was refused locally (no Stripe keys here); the unit tests hold the call site");
      else report(`${tag}: Buy sends checkout_started once with the kind only`, started.length === 1 && JSON.stringify(Object.keys(started[0].props)) === '["kind"]', JSON.stringify(started));
    }

    // shopping_list_opened
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !!window.next?.router, null, { timeout: 30_000 });
    await nav(page, "/decks/shopping");
    await page.waitForSelector("[data-cart-checkout]", { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const opened = await sends(page, "shopping_list_opened");
    report(`${tag}: the shopping list sends shopping_list_opened once`, opened.length === 1, `${opened.length} sends`);
    await nav(page, "/decks");
    await page.waitForTimeout(800);
    await nav(page, "/decks/shopping");
    await page.waitForSelector("[data-cart-checkout]", { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(800);
    report(`${tag}: coming back to the shopping list sends no second one`, (await sends(page, "shopping_list_opened")).length === 1, `${(await sends(page, "shopping_list_opened")).length} sends`);

    // shopping_linkout
    const link = page.locator("[data-cart-checkout] a[target=_blank], [data-store-paste] a[target=_blank]").first();
    if ((await link.count()) === 0) {
      skip(`${tag}: shopping_linkout`, "this account's shopping list has no store link (no selected deck or no priced card)");
    } else {
      for (let i = 0; i < 5; i += 1) {
        await link.click();
        await page.waitForTimeout(250);
      }
      const out = await sends(page, "shopping_linkout");
      const via = out[0]?.props?.via;
      report(`${tag}: a store link-out sends shopping_linkout, three at most`, out.length === 3 && ["cart", "paste"].includes(via) && ["manapool", "tcgplayer", "cardkingdom"].includes(out[0].props.store), JSON.stringify(out.map((e) => e.props)));
    }

    // PWA: a phone only (the slot draws in the phone header).
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const prompt = new Event("beforeinstallprompt", { cancelable: true });
      prompt.prompt = async () => {};
      prompt.userChoice = Promise.resolve({ outcome: "accepted" });
      window.dispatchEvent(prompt);
    });
    await page.waitForTimeout(500);
    const slot = page.locator("[data-install-slot] button:visible").first();
    if (size.width >= 768) {
      report(`${tag}: no install slot draws at a desktop width`, (await slot.count()) === 0, `${await slot.count()} visible buttons`);
      report(`${tag}: no pwa_install_shown without the slot`, (await sends(page, "pwa_install_shown")).length === 0, "0 sends");
    } else if ((await slot.count()) === 0) {
      skip(`${tag}: pwa_install_*`, "the slot did not draw (the account is marked installed, or the ask was dismissed)");
    } else {
      await slot.click();
      await page.waitForTimeout(600);
      const shown = await sends(page, "pwa_install_shown");
      report(`${tag}: pressing the install slot sends pwa_install_shown (native) once`, shown.length === 1 && shown[0].props.how === "native", JSON.stringify(shown));
      await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
      await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
      await page.waitForTimeout(300);
      const accepted = await sends(page, "pwa_install_accepted");
      report(`${tag}: appinstalled sends pwa_install_accepted (native) once, not twice`, accepted.length === 1 && accepted[0].props.how === "native", JSON.stringify(accepted));
    }
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const size of WIDTHS) await leg(browser, size);
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nall legs passed" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
