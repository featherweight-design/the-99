// "Precons I own" (/decks/precons?pick=own) must not overflow horizontally, and its column keeps a 16px gutter on the
// right wherever the 900px column fills the page (below 1024px). At 768 the column drew edge to edge, so the last colour pip's
// 3px touch target poked past the viewport and the page scrolled sideways, with the list and the Add boxes button flush against
// the edge. Signs in as the audit user and measures the page's overflow and the right gap of the pips, the list and the foot
// button at 360, 390, 768 and 1300. On main the 768 overflow check (3px) and all three gutter checks at 768 fail, and this
// exits 1. `PROBE_BASE=http://localhost:3238 node scripts/probe-precons-pick-overflow.mjs` (read-only). PROBE_SHOTS=<dir>
// keeps each screen as a PNG. Needs a browser and the audit user (`E2E_AUDIT_USER_*`, `CLERK_SECRET_KEY`); never production.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, E2E_AUDIT_USER_PASSWORD: PASSWORD } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "E2E_AUDIT_USER_PASSWORD",
  "CLERK_SECRET_KEY",
]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3002";
const WIDTHS = [320, 360, 390, 768, 1300];

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_client_trust") {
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


// Runs in the page: the overflow and the right edge of the blocks that must keep a gutter.
function read() {
  const right = (el) => (el ? Math.round(el.getBoundingClientRect().right * 10) / 10 : null);
  const group = document.querySelector("main [role=group]");
  const list = document.querySelector("main ul");
  const add = [...document.querySelectorAll("main button")].find((b) => /^Add/.test(b.textContent ?? ""));
  return {
    vw: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    pips: right(group?.lastElementChild),
    list: right(list),
    add: right(add),
  };
}

await clerkSetup();
const browser = await chromium.launch();
let failed = 0;
try {
  for (const width of WIDTHS) {
    const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
    await signIn(page);
    await page.goto(`${BASE}/decks/precons?pick=own`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.waitForSelector("main [role=group] button[role=switch]", { timeout: 180_000 });
    await page.waitForSelector("main ul > li", { timeout: 180_000 });
    await page.waitForTimeout(1500);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/pick-${width}.png` });
    const m = await page.evaluate(read);
    const checks = [["no horizontal overflow", m.overflow <= 0, `${m.overflow}px`]];
    // From 1024 the 900px column is centred with room to spare; below it the column fills the page and needs its own gutter.
    if (width < 1024) {
      for (const [name, edge] of [["pips", m.pips], ["list", m.list], ["Add boxes button", m.add]]) {
        checks.push([`${name} end 16px or more from the right edge`, edge !== null && m.vw - edge >= 15.5, `${edge === null ? "none" : m.vw - edge}`]);
      }
    }
    for (const [label, ok, detail] of checks) {
      if (!ok) failed++;
      console.log(`${ok ? "ok  " : "FAIL"} ${width}: ${label} (${detail})`);
    }
    await page.context().close();
  }
} finally {
  await browser.close();
}
if (failed) {
  console.error(`probe-precons-pick-overflow: ${failed} check(s) failed`);
  process.exit(1);
}
console.log("probe-precons-pick-overflow: ok");
