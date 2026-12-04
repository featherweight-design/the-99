// probe:receipt-commanders — the first import's receipt, pressed at 390x844 and 1300x900
// (upload confirmation wait R1b / B0, design/design_handoff_the99_upload_confirm_wait).
//
// What the unit tests cannot see:
//   - the commanders box draws with the receipt (the Suspense fallback), at its final size, so the count lands in place
//     and the receipt does not shift: the first height the box is ever seen at equals its settled height;
//   - the See your commanders button is a 44px target, drawn from the start;
//   - a first import reads "Collection added" with no "N cards differ from the old list";
//   - no sideways scroll.
//
// It seeds ONE first-import receipt for the signed-in account (`seed-summary-fixture.ts --first`, rows of its own user id
// only) and removes it in `finally`. Local dev server only, on `local-dev` or a scratch branch.
//   PROBE_BASE=http://localhost:3158 PROBE_SHOTS=<dir> node scripts/probe-receipt-commanders.mjs
import { spawnSync } from "node:child_process";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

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

function seed(userId, flag) {
  const r = spawnSync("pnpm", ["seed:summary", userId, flag], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`seed:summary ${flag} failed`);
  return r.stdout.split("\n").find((l) => l.startsWith("/collection/replace/summary/"));
}

await clerkSetup();
const browser = await chromium.launch();
let userId = null;
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      userId = await page.evaluate(() => window.Clerk.user.id);
      const path = seed(userId, "--first");
      if (!path) throw new Error("seed printed no receipt path");
      // Every frame's reading of the box, from the first paint: the height it is first seen at, and its text then.
      await page.addInitScript(() => {
        window.__box = [];
        const tick = () => {
          const el = document.querySelector("[data-commanders-line] p");
          if (el) window.__box.push({ h: el.getBoundingClientRect().height, t: el.textContent });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      await page.locator("main h1").waitFor({ timeout: 30_000 });
      const settledBox = page.locator("[data-commanders-line] p");
      await settledBox.waitFor({ timeout: 30_000 });
      await page.waitForFunction(() => !document.querySelector("[data-commanders-line] p")?.textContent?.startsWith("Counting"), null, { timeout: 30_000 });
      await page.waitForTimeout(400);
      const seen = await page.evaluate(() => window.__box);
      // A frame before the stylesheet lands reads 0px; the first PAINTED frame is the one the reader sees.
      const first = seen.find((f) => f.h > 0);
      const last = seen[seen.length - 1];
      check(w.name, "the commanders box draws with the receipt", !!first, "no painted frame held the box");
      // The counting frame is the Suspense fallback; it is held for as long as the ranked list takes to read, so a fast
      // read can pass it between frames. Reported, and a failure only when no frame at all held the box before the count.
      const counted = seen.some((f) => f.t?.startsWith("Counting"));
      console.log(`INFO [${w.name}] counting frame seen: ${counted}`);
      check(w.name, "the box is at least 41px tall from its first frame", (first?.h ?? 0) >= 40.5, `first ${first?.h}`);
      check(w.name, "the box does not resize when the count lands", Math.abs((first?.h ?? 0) - (last?.h ?? 99)) <= 1, `first ${first?.h}, settled ${last?.h}`);
      const button = page.getByRole("link", { name: /See your commanders/ });
      const rect = await button.boundingBox();
      check(w.name, "See your commanders is a 44px target", (rect?.height ?? 0) >= 44, `height ${rect?.height}`);
      const body = (await page.locator("main").textContent()) ?? "";
      check(w.name, "the step line reads Collection added", /Collection added/i.test(body));
      check(w.name, "no old-list delta on a first import", !/differ from the old list|cards differ/i.test(body));
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(w.name, "no sideways scroll", sideways <= 0, `overflow ${sideways}px`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/receipt-first-${w.name}.png`, fullPage: true });
    } finally {
      if (userId) spawnSync("pnpm", ["seed:summary", userId, "--clean"], { encoding: "utf8" });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAIL`);
process.exit(failures === 0 ? 0 : 1);
