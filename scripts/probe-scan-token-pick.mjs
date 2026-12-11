// Proves the token scan pick in a real browser, at 390 and 1300, in Auto and Normal (Hugh's ruling 2026-12-11: a token is
// always confirmed by the player, never added by the scanner): a scan whose answer is a token shows "Which token is it?",
// nothing is on the list and nothing says "came off the list" or "couldn't load printings" however long the camera holds
// it, and one tap on the token's tile puts exactly one copy on the list and the panel says Added.
//
// The camera is Chromium's fake one (`lib/fake-camera.mjs`); the match is answered here with a fixed token answer, so no
// scan index is needed. The list is never saved: the script writes nothing.
//
//   PROBE_BASE=http://localhost:3418 pnpm probe:scan-token-pick
//
// Mutation that fails it: let a token guess through the sure effect (drop the `kind === "token"` branch in scanScreen), and
// Auto adds it by itself and the nothing-added check fails.
import path from "node:path";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { fakeCameraArgs, writeFakeClip } from "./lib/fake-camera.mjs";
import { onPageRole } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const WAIT_MS = 4000;

const TOKEN = { oracleId: "f3d2a1b0-5c4e-4a7d-9e8f-0a1b2c3d4e5f", name: "Treasure", scryfallId: "0d4e6f8a-1b2c-4d3e-8f9a-0b1c2d3e4f5a" };
const MATCH = { index: "probe", margin: 0.3, guesses: [{ ...TOKEN, typeLine: "Token Artifact", imageUri: null, score: 0.9, printings: [], kind: "token", owned: 0 }] };

let failed = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async ([email, password]) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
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
  }, [EMAIL, PASSWORD]);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const scene = { w: 720, h: 1280 };
const clip = await writeFakeClip(
  [[scene, 60], [{ ...scene, card: "Sol Ring", share: 0.3, cx: 0.5, cy: 0.45, angle: 4 }, 180]],
  path.resolve("contact-sheets/probe-scan-token-pick"),
  "clip",
);

await clerkSetup();
const browser = await chromium.launch({ args: fakeCameraArgs(clip) });
try {
  for (const [label, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1300, height: 900 }]]) {
    for (const mode of ["fast", "normal"]) {
      console.log(`\n${label} ${viewport.width}, ${mode === "fast" ? "Auto" : "Normal"}`);
      const context = await browser.newContext({ permissions: ["camera"], viewport, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await signIn(page);
      await page.evaluate((m) => localStorage.setItem("the99.scan.mode", m), mode);
      await page.route("**/api/card-scan/match", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(MATCH) }));
      await page.route("**/api/card-scan/timing", (route) => route.fulfill({ status: 204 }));
      await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
      await page.locator("main h1").first().waitFor({ timeout: 60_000 });
      for (let i = 0; !(await page.locator("[role=dialog]").first().isVisible()); i++) {
        if (i === 20) throw new Error("the Add cards sheet never opened");
        await onPageRole(page, "button", /^(\+\s*)?Add( cards)?$/).first().click();
        await page.waitForTimeout(1500);
      }
      await onPageRole(page, "button", /^Scan$/).first().click();
      const scanner = page.locator("[data-testid=scanner]");
      await scanner.waitFor();
      await page.evaluate(() => {
        window.__seen = [];
        const root = document.querySelector("[data-testid=scanner]");
        new MutationObserver(() => window.__seen.push(root.textContent ?? "")).observe(root, { subtree: true, childList: true, characterData: true });
      });
      const panel = scanner.locator("[data-testid=scan-panel]");
      await panel.and(page.locator("[data-state=pickToken]")).waitFor({ timeout: 90_000 });
      check("a token read asks Which token is it?", (await panel.textContent())?.includes("Which token is it?"));
      const rows = () => page.locator("[role=dialog] li").filter({ hasText: TOKEN.name }).count();
      await page.waitForTimeout(WAIT_MS);
      check("nothing is on the list until the tap", (await rows()) === 0, `${await rows()} rows`);
      check("the pick is still asking", (await panel.getAttribute("data-state")) === "pickToken");
      await page.screenshot({ path: path.resolve(`contact-sheets/probe-scan-token-pick/${label}-${mode}-pick.png`) });
      await panel.getByRole("button", { name: new RegExp(TOKEN.name) }).first().click();
      await page.locator("[data-testid=scan-panel][data-state=added]").first().waitFor({ timeout: 10_000 });
      check("one tap puts one copy on the list", (await rows()) === 1, `${await rows()} rows`);
      const seen = await page.evaluate(() => window.__seen.join("\n"));
      check("the scanner never said it came off the list or could not load printings", !/came off the list|couldn.t load/i.test(seen) && !/came off the list|couldn.t load/i.test(await page.locator("body").innerText()));
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failed === 0 ? "\nprobe:scan-token-pick passed" : `\nprobe:scan-token-pick FAILED ${failed}`);
process.exit(failed === 0 ? 0 : 1);
