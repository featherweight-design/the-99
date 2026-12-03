// Proves Who's playing offers the viewer's pods as "Play as a pod" chips (game start handoff, PR 4, board W1). On /play at
// 390 (touch) and 1300 it checks: the fixture's Sunday league pod ("Rule 0 check") draws a chip inside the pod row; pressing
// it sets aria-pressed, shows the note naming the pod, swaps the footer's Next to "Next: the table" and seats the pod's
// friends on the tiles; pressing it again clears all three. It stops before Next, so it writes nothing and reruns on the
// same seed. Fails on main, where the sheet draws no pod row.
//
//   PROBE_BASE=http://localhost:3391 node scripts/probe-play-pods.mjs
// Optional: PROBE_SHOTS=<dir>.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(BASE)) throw new Error("PROBE_BASE must be a local dev server");
const SHOTS = process.env.PROBE_SHOTS;
const POD = "Rule 0 check";
const WIDTHS = [
  { label: "phone", width: 390, height: 844, touch: true },
  { label: "desktop", width: 1300, height: 900, touch: false },
];

let failed = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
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
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

await clerkSetup();
const browser = await chromium.launch();
for (const w of WIDTHS) {
  const tag = `${w.label} ${w.width}x${w.height}`;
  const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.touch, isMobile: w.touch, deviceScaleFactor: 2 });
  const page = await context.newPage();
  try {
    await signIn(page);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/play?from=home`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    const chip = page.getByTestId("who-pods").getByRole("button", { name: new RegExp(POD) });
    await chip.waitFor({ timeout: 20_000 });
    check(`${tag}: the pod draws a chip`, true);
    check(`${tag}: the chip starts unpressed`, (await chip.getAttribute("aria-pressed")) === "false");
    const tilesBefore = await page.getByRole("checkbox", { checked: true }).count();
    await chip.click();
    check(`${tag}: pressing sets aria-pressed`, (await chip.getAttribute("aria-pressed")) === "true");
    check(`${tag}: the note names the pod`, ((await page.getByTestId("who-pod-note").textContent()) ?? "").includes(POD));
    check(`${tag}: Next becomes the table`, (await page.getByTestId("who-pod-next").count()) === 1 && (await page.getByTestId("who-next").count()) === 0);
    const tilesAfter = await page.getByRole("checkbox", { checked: true }).count();
    check(`${tag}: the pod's friends are seated on the tiles`, tilesAfter > tilesBefore, `${tilesBefore} -> ${tilesAfter}`);
    const box = await chip.boundingBox();
    check(`${tag}: the chip is at least 44px tall`, !!box && box.height >= 44, `${box?.height}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-pods-${w.label}.png` });
    await chip.click();
    check(`${tag}: pressing again clears the pod`, (await chip.getAttribute("aria-pressed")) === "false" && (await page.getByTestId("who-pod-note").count()) === 0 && (await page.getByTestId("who-next").count()) === 1);
  } catch (e) {
    check(`${tag}: ran`, false, String(e).slice(0, 200));
  }
  await context.close();
}
await browser.close();
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
