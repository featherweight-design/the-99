// probe:upload-reading — the step after a file is picked, pressed at 390x844 and 1300x900
// (upload confirmation wait B1-B3, design/design_handoff_the99_upload_confirm_wait).
//
// What the unit tests cannot see:
//   - on a pick the next step draws at once, while the server's answer is held: the status line reads, Cancel is live,
//     Continue is held, and a 2px progress edge runs;
//   - a file the browser can tell is unreadable (UTF-16) fails in place on that step with the shipped reason, with no
//     server call, and Choose another file / Paste a list are live;
//   - an upload that fails on the wire fails in place with Try again;
//   - no sideways scroll on any of those frames.
//
// Writes nothing: the server action is delayed or aborted at the network, and the signed-in account's data is untouched.
// Local dev server only.
//   PROBE_BASE=http://localhost:3158 PROBE_SHOTS=<dir> node scripts/probe-upload-reading.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { nativeDisabled } from "./lib/native-disabled.mjs";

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
const SHOTS = process.env.PROBE_SHOTS;

const WIDTHS = [
  { name: "390", width: 390, height: 844 },
  { name: "1300", width: 1300, height: 900 },
];

let failures = 0;
function check(width, label, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${!ok && detail ? ` (${detail})` : ""}`);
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
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      const file = (name, text) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text, "utf16le") });
      const good = { name: "cards.csv", mimeType: "text/csv", buffer: Buffer.from("Name,Quantity\nSol Ring,1\nCommand Tower,1\n") };
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const open = async () => {
        await page.goto(`${BASE}/collection/replace`, { waitUntil: "domcontentloaded" });
        await page.getByLabel(/upload/i).first().waitFor({ state: "attached", timeout: 30_000 });
        // A pick before React has hydrated is lost: let the page settle first.
        await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
        await page.waitForTimeout(1_500);
      };
      const pass = (route) => route.continue().catch(() => {});

      // 1. The reading frame, with the server's answer held.
      let release;
      const held = new Promise((r) => (release = r));
      await page.route("**/collection/replace", async (route) => {
        if (route.request().method() === "POST") await held;
        await pass(route);
      });
      await open();
      await page.locator('input[type="file"]').first().setInputFiles(good);
      const status = page.getByRole("status").filter({ hasText: /Reading your file|Comparing with your collection/ });
      await status.first().waitFor({ timeout: 5_000 }).catch(() => {});
      check(w.name, "the step draws while the server's answer is held (status line)", (await status.count()) > 0);
      check(w.name, "Cancel is live", await page.getByRole("button", { name: "Cancel" }).first().isEnabled().catch(() => false));
      check(w.name, "Continue is held", await nativeDisabled(page.getByRole("button", { name: /Continue|Review the/ }).last()).catch(() => false));
      check(w.name, "a progress edge runs", (await page.locator(".anim-search-progress").count()) > 0);
      check(w.name, "no sideways scroll while reading", (await sideways()) <= 0, `overflow ${await sideways()}px`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/upload-reading-${w.name}.png`, fullPage: true });
      release();
      await page.unroute("**/collection/replace");

      // 2. A UTF-16 file fails in place, with no server call.
      let posts = 0;
      await page.route("**/collection/replace", async (route) => {
        // Count only a POST that carries this file: a pick left over from the frame above may still be in flight.
        if (route.request().method() === "POST" && (route.request().postData() ?? "").includes("wide.csv")) posts++;
        await pass(route);
      });
      await open();
      await page.locator('input[type="file"]').first().setInputFiles(file("wide.csv", "Name,Quantity\nSol Ring,1\n"));
      const alert = page.getByRole("alert").filter({ hasText: /UTF-8/ });
      await alert.first().waitFor({ timeout: 10_000 }).catch(() => {});
      check(w.name, "a UTF-16 file fails in place with its reason", (await alert.count()) > 0);
      check(w.name, "...and sends nothing to the server", posts === 0, `${posts} posts`);
      check(w.name, "Choose another file is live", await page.getByRole("button", { name: "Choose another file" }).first().isEnabled().catch(() => false));
      check(w.name, "Paste a list is live", await page.getByRole("button", { name: "Paste a list" }).first().isEnabled().catch(() => false));
      check(w.name, "no sideways scroll on the failure", (await sideways()) <= 0, `overflow ${await sideways()}px`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/upload-failed-${w.name}.png`, fullPage: true });
      await page.unroute("**/collection/replace");

      // 3. An upload that fails on the wire fails in place with Try again.
      await page.route("**/collection/replace", async (route) => {
        if (route.request().method() === "POST") await route.abort().catch(() => {});
        else await pass(route);
      });
      await open();
      await page.locator('input[type="file"]').first().setInputFiles(good);
      const retry = page.getByRole("button", { name: "Try again" });
      await retry.first().waitFor({ timeout: 10_000 }).catch(() => {});
      check(w.name, "a failed upload offers Try again in place", (await retry.count()) > 0);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/upload-wire-failed-${w.name}.png`, fullPage: true });
      await page.unroute("**/collection/replace");
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAIL`);
process.exit(failures === 0 ? 0 : 1);
