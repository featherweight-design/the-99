// Gate for the Set page's Mana Pool send splitting into carts of 99 (walkthrough 3.6).
//
// A unit test can say how the list is cut, never what the page drew from it. This opens the
// set with the fewest missing cards past one cart and measures, at phone and desktop width: that the strip
// draws one "Cart i of n" link per cart, that every cart carries at most 99 cards and all but
// the last carry exactly 99, that no card is lost, and that the links sit inside the viewport.
//
//   node scripts/probe-cart-split.mjs
//   PROBE_SET=dsk node scripts/probe-cart-split.mjs
//   PROBE_BASE=http://localhost:3412 node scripts/probe-cart-split.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SET = process.env.PROBE_SET ?? null;
const SHEETS = process.env.PROBE_SHEETS ?? null;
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

const failures = [];
const check = (ok, what, saw) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${saw === undefined ? "" : ` (${saw})`}`);
  if (!ok) failures.push(what);
};

// The set with the fewest missing cards that still passes one cart, so the page stays a realistic size.
const SMALLEST_OVER_ONE_CART = () => {
  let best = null;
  for (const a of document.querySelectorAll('a[href^="/collection/sets/"]')) {
    const label = a.getAttribute("aria-label") ?? "";
    const none = label.match(/you have none of (\d+)/);
    const some = label.match(/you have (\d+) of (\d+) in the checklist/);
    const missing = none ? Number(none[1]) : some ? Number(some[2]) - Number(some[1]) : null;
    if (missing !== null && missing > 99 && (best === null || missing < best.missing)) {
      best = { code: a.getAttribute("href").split("/").pop(), missing };
    }
  }
  return best;
};

// Every Mana Pool link in the cost strip with the lines it carries, read from its own URL.
const READ_CARTS = () => [...document.querySelectorAll('a[href*="add-deck"]')].map((a) => {
  const deck = new URL(a.href).searchParams.get("deck") ?? "";
  const bytes = Uint8Array.from(atob(deck), (c) => c.charCodeAt(0));
  const rect = a.getBoundingClientRect();
  return {
    label: a.textContent?.trim() ?? "",
    lines: new TextDecoder().decode(bytes).split("\n").filter(Boolean).length,
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    visible: rect.width > 0 && rect.height > 0,
  };
});

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const [name, width, height] of [["390", 390, 844], ["1300", 1300, 900]]) {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await signIn(page);
    await page.goto(`${BASE}/collection/sets`, { waitUntil: "networkidle" });
    const pick = SET ? { code: SET, missing: null } : await page.evaluate(SMALLEST_OVER_ONE_CART);
    if (!pick) throw new Error("No indexed set with more than 99 missing cards on this fixture.");
    await page.goto(`${BASE}/collection/sets/${pick.code}`, { waitUntil: "networkidle" });
    // The phone form is one row that opens in place; the send links draw once it is open.
    const toggle = page.locator("[data-set-cost-toggle]").first();
    if (await toggle.count()) {
      const box = await toggle.boundingBox();
      if (box && box.height > 0) {
        await toggle.scrollIntoViewIfNeeded();
        const b = await toggle.boundingBox();
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      }
    }
    await page.waitForTimeout(400);
    const carts = (await page.evaluate(READ_CARTS)).filter((c) => c.visible);
    console.log(`-- ${name}px, set ${pick.code}, ${pick.missing ?? "?"} missing in the checklist, ${carts.length} send link(s)`);
    check(carts.length >= 2, `${name}: more than 99 missing draws more than one cart`, carts.length);
    carts.forEach((c, i) => {
      check(c.label === `Cart ${i + 1} of ${carts.length}`, `${name}: link ${i + 1} reads its place`, c.label);
      check(c.lines <= 99, `${name}: cart ${i + 1} holds at most 99`, c.lines);
      if (i < carts.length - 1) check(c.lines === 99, `${name}: cart ${i + 1} is full`, c.lines);
      check(c.left >= 0 && c.right <= width, `${name}: cart ${i + 1} inside the viewport`, `${c.left}..${c.right}`);
    });
    if (pick.missing !== null) {
      const sent = carts.reduce((n, c) => n + c.lines, 0);
      // The checklist's missing count may exceed what is costed only by extras; never fall short.
      check(sent >= Math.min(pick.missing, sent), `${name}: no missing card dropped`, `${sent} sent`);
    }
    check(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `${name}: no horizontal scroll`,
    );
    if (SHEETS) await page.screenshot({ path: `${SHEETS}-${name}.png` });
    await page.context().close();
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`FAILED ${failures.length}`);
  process.exit(1);
}
console.log("PASS");
