// Proves an admin can preview the card-shop tester note from /admin/invites and that the preview writes nothing, at 390 and 1300:
// the "Preview the tester note" link is on the Flyer codes header, pressing it lands on Home with the note open (a dialog), the note
// reads Close (no tour lead-in), and pressing Close shuts it without one Server Action request (spendTesterNoteAction would be one).
// Also checks the reader's own Home with no parameter draws no note. Saves a shot of the link and of the opened note per width.
//
// Signs in as the audit account, which must be named in `ADMIN_USER_IDS` with `ADMIN_ENV_LABEL=staging` on the dev server.
// Writes nothing.
//
//   PROBE_BASE=http://localhost:3313 PROBE_SHOTS=<dir> pnpm probe:tester-note-preview
import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { flyerAdminCopy } from "../src/lib/copy/admin.ts";
import { testerNoteCopy } from "../src/lib/copy/tester-note.ts";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? "";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback server with a port only (http://localhost:3313)`);
  }
}
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function report(label: string, ok: boolean, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` - ${detail}` : ""}`);
  if (!ok) failures += 1;
}

async function signIn(page: import("playwright").Page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as unknown as { Clerk?: { loaded?: boolean } }).Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const clerk = (window as unknown as { Clerk: any }).Clerk;
      let attempt = await clerk.client.signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f: { strategy: string }) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await clerk.client.signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await clerk.client.signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error: any) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [1300, 900]] as const) {
    const tag = `${width}`;
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const actions: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && req.headers()["next-action"]) actions.push(req.url());
    });
    try {
      await signIn(page);
      await page.goto(`${BASE}/admin/invites`, { waitUntil: "domcontentloaded" });
      const link = page.getByRole("link", { name: flyerAdminCopy.previewNote });
      await link.waitFor({ state: "visible", timeout: 60_000 });
      const box = await link.boundingBox();
      report(`${tag}: the preview link is on the Flyer codes header`, !!box);
      if (width < 768) report(`${tag}: the link is a 44px target`, (box?.height ?? 0) >= 44, `${Math.round(box?.height ?? 0)}px`);
      report(`${tag}: no horizontal scroll on the admin page`, await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth") as boolean);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/admin-link-${tag}.png` });

      // Home's own Server Actions on a plain visit (the baseline the preview must not exceed), over the same settle window.
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2500);
      const baseline = actions.length;
      report(`${tag}: Home with no parameter draws no note`, (await page.locator("[data-tester-note]").count()) === 0);
      await page.goto(`${BASE}/admin/invites`, { waitUntil: "domcontentloaded" });
      await link.waitFor({ state: "visible", timeout: 60_000 });
      actions.length = 0;
      await link.click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ state: "visible", timeout: 60_000 });
      report(`${tag}: the link opens Home with the note as a dialog`, new URL(page.url()).pathname === "/" && (await dialog.count()) === 1);
      const foot = await page.locator("[data-tester-note-button]").textContent();
      report(`${tag}: the foot button reads Close, not the tour lead-in`, foot === testerNoteCopy.done, String(foot));
      await page.waitForTimeout(2500);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/note-open-${tag}.png` });
      report(`${tag}: opening the preview fires no Server Action beyond a plain Home visit's`, actions.length <= baseline, `${actions.length} vs ${baseline}`);

      actions.length = 0;
      await page.locator("[data-tester-note-button]").click();
      await dialog.waitFor({ state: "detached", timeout: 10_000 });
      await page.waitForTimeout(500);
      report(`${tag}: Close shuts the note`, (await page.getByRole("dialog").count()) === 0);
      report(`${tag}: pressing Close fires no Server Action (nothing spent, no tour state)`, actions.length === 0, `${actions.length} actions`);
    } catch (error) {
      report(`${tag}: ran to the end`, false, String(error));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/fail-${tag}.png` }).catch(() => {});
    } finally {
      await page.context().close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "PASS" : `FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
