// probe:no-autofocus — only a search field takes focus on its own (Hugh, 2026-11-30), pressed in a real browser at
// 390x844 and 1300x900.
//
// A dialog or inline field that opens from a press must not put the keyboard in a text field: on a phone that raises
// the keyboard over the sheet the reader just opened. The exception is New folder, whose name is its
// whole job. Three presses, each read with `document.activeElement`:
//   (a) "Start with this precon" opens the start dialog; focus is not on the deck name field (it is on a control).
//   (b) "New folder" on /decks opens the folder dialog; focus IS on the folder name field (Hugh, 2026-12-26).
//   (c) a deck's Games tab, "Log a game", then the date button opens the date field; focus is not on it.
// A fourth press reads the other half (part B): (d) the Add cards sheet's search field still takes focus. The seat "Add a
// name" and stand-in limit fields open on their own press and keep their focus; they sit behind Rule 0 and a friends
// list, which the audit account lacks, so the probe cannot press them.
//
// Read-only: it signs in as the audit account, reads a precon file name and a deck id, presses, and cancels. It writes
// nothing. Local-dev or any dev server with a database holding at least one precon and one deck of the account.
//
//   pnpm dev   (another shell, own port)
//   PROBE_BASE=http://localhost:3312 pnpm probe:no-autofocus
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium, type Page } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "" || u.pathname !== "/") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback server with a port only (http://localhost:3312)`);
  }
}
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(DATABASE_URL);

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];

let failures = 0;
const check = (ok: boolean, label: string, saw: unknown) => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}  (${typeof saw === "string" ? saw : JSON.stringify(saw)})`);
};

async function signIn(page: Page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (window as unknown as { Clerk?: { loaded?: boolean } }).Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const Clerk = (window as any).Clerk;
      try {
        const signIn = Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const factor = attempt.supportedFirstFactors?.find((f: any) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (error as any)?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => (window as any).Clerk.user.id as string);
}

/** What holds focus now: its tag, type and accessible name, and whether it takes typed text. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return { tag: "none", text: false, label: "" };
    const input = el as HTMLInputElement;
    const text =
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      el.isContentEditable ||
      (el instanceof HTMLInputElement && !/^(button|checkbox|radio|submit|reset|image|file|range|color)$/.test(input.type));
    return { tag: el.tagName.toLowerCase(), text, label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "" };
  });

const browser = await chromium.launch();
try {
  await clerkSetup();
  const probeContext = await browser.newContext();
  const userId = await signIn(await probeContext.newPage());
  await probeContext.close();

  const [precon] = await sql`select file_name from precons order by file_name limit 1`;
  if (!precon) throw new Error("no precon in this database: point the server at one that holds the precon catalog");
  const [deck] = await sql`select id from decks where user_id = ${userId} order by created_at limit 1`;
  if (!deck) throw new Error(`${EMAIL} owns no deck: sign in as an account that does`);

  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, hasTouch: w.phone, isMobile: w.phone });
    const page = await context.newPage();
    await signIn(page);

    // (a) Start with this precon.
    await page.goto(`${BASE}/decks/precons/${encodeURIComponent(precon.file_name as string)}`, { waitUntil: "domcontentloaded" });
    const start = page.locator('button:has-text("Start with this precon")').filter({ visible: true }).first();
    await start.waitFor({ timeout: 60_000 });
    await start.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.waitForTimeout(400);
    const a = await focused(page);
    const nameField = await dialog.getByRole("textbox").count();
    check(nameField > 0, `${w.name}: the start dialog draws its name field`, nameField);
    check(!a.text, `${w.name}: (a) start precon leaves focus off the name field`, a);
    check((await dialog.evaluate((d) => d.contains(document.activeElement))), `${w.name}: (a) focus stays inside the dialog`, a);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" }).catch(() => {});
    // Closing a dialog pops its history entry; let that settle before the next navigation.
    await page.waitForTimeout(800);

    // (b) New folder on /decks.
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
    // At 390 the line is a trigger that opens a sheet; "New folder" is the sheet's last row.
    if (w.phone) await page.getByRole("button", { name: /Change folder/ }).filter({ visible: true }).first().click({ timeout: 60_000 });
    const folder = page.getByRole("button", { name: /New folder/ }).filter({ visible: true }).first();
    await folder.waitFor({ timeout: 60_000 });
    await folder.click();
    const folderDialog = page.getByRole("dialog", { name: "New folder" });
    await folderDialog.waitFor();
    await page.waitForTimeout(400);
    const b = await focused(page);
    check((await folderDialog.getByRole("textbox").count()) > 0, `${w.name}: the folder dialog draws its name field`, "drawn");
    check(b.text, `${w.name}: (b) New folder opens with the name field focused`, b);
    await page.keyboard.press("Escape");
    await folderDialog.waitFor({ state: "detached" }).catch(() => {});
    await page.waitForTimeout(800);

    // (c) The game log's date field, opened by its button.
    await page.goto(`${BASE}/decks/${deck.id as string}`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: /^Games/ }).click({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Log (a|your first) game/ }).first().click();
    const form = page.locator("[data-game-log-form]");
    await form.waitFor();
    await form.locator("button[type=button]").first().click();
    await form.locator("input[type=date]").waitFor();
    await page.waitForTimeout(300);
    const c = await focused(page);
    check(!c.text, `${w.name}: (c) the game log's date field is not focused when it opens`, c);

    // (d) A search field still takes focus: the Add cards sheet's search.
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
    const addCards = page.getByRole("button", { name: /^Add cards/ }).filter({ visible: true }).first();
    await addCards.waitFor({ timeout: 60_000 });
    await addCards.click();
    await page.getByRole("dialog").waitFor();
    await page.waitForTimeout(500);
    const e = await focused(page);
    check(e.text, `${w.name}: (d) the Add cards sheet's search field takes focus`, e);

    await context.close();
  }
} finally {
  await browser.close();
}
if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all checks passed");
