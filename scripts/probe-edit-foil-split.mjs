// Edit copies, the foil split and the rebuilt foot (edit-finish S1-S7). On a line of two or more copies the unlit Foil chip is the
// `◆ Foil ▾` count dropdown: choosing 1 splits one copy onto a foil line directly under its source (the band above the foot reads
// `+1 · -1`, Save is on); choosing 1 again joins the foil line already there (the foil line reads x2, no new line); pressing the lit
// Foil chip on the foil line rejoins the source (one line fewer, no band, Save off). The foot keeps Remove from collection and Save
// side by side at both widths, both 46 tall on a phone and 40 on desktop, with the band above and nothing wrapping or overflowing.
// It FAILS on main: there the chip is a plain toggle (no dropdown), the foot's note sits between the buttons and wraps at 390.
//
// Read-only: the staged lines are discarded with the context, nothing is saved. PROBE_OWNED_QUERY names a card the account owns whose
// printing has a foil finish (default Sol Ring). PROBE_BASE=<dev url>, PROBE_SHOTS=<dir> keeps the frames.
// PROBE_TOKEN=<name> runs the same steps on a token the account owns instead (token foil, PR B): it opens the token from
// /collection?quick=token, and its catalog printing must list a foil finish. Still read-only.
//   PROBE_BASE=http://localhost:3721 node scripts/probe-edit-foil-split.mjs
import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const QUERY = process.env.PROBE_OWNED_QUERY ?? "Sol Ring";
const TOKEN = process.env.PROBE_TOKEN;
const SHOTS = process.env.PROBE_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (width, label, ok, saw) => {
  if (!ok) failed++;
  console.log(`${ok ? "  ok  " : " FAIL "} [${width}] ${label}: ${saw}`);
};

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const s = window.Clerk.client.signIn;
      let a = await s.create({ identifier: email });
      const f = a.supportedFirstFactors?.find((x) => x.strategy === "email_code");
      await s.prepareFirstFactor({ strategy: "email_code", emailAddressId: f?.emailAddressId });
      a = await s.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (a.status !== "complete") return `sign-in status: ${a.status}`;
      await window.Clerk.setActive({ session: a.createdSessionId });
      return null;
    } catch (e) { return e?.errors?.[0]?.longMessage ?? String(e); }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

const SIZES = { phone: { width: 390, height: 844, touch: true }, desktop: { width: 1300, height: 900, touch: false } };
const sheet = (page) => page.getByRole("dialog", { name: "Search all cards" });
const card = (page) => page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: new RegExp(TOKEN ?? QUERY, "i") }) });

// The popover animates in, so a press waits for it to settle (Playwright's "stable" never lands on it), then lands for real.
async function pickOne(page) {
  const one = page.getByRole("option", { name: "1 foil", exact: true });
  await one.waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  await one.click({ force: true });
}

async function run(browser, name, { width, height, touch }) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const shot = (tag) => (SHOTS ? page.screenshot({ path: `${SHOTS}/edit-foil-${name}-${tag}.png` }) : Promise.resolve());
  try {
    await signIn(page);
    if (TOKEN) {
      await page.goto(`${BASE}/collection?quick=token`, { waitUntil: "domcontentloaded" });
      const tile = page.locator("main").getByRole("button", { name: TOKEN }).locator("visible=true").first();
      await tile.waitFor({ timeout: 30_000 });
      await tile.click();
    } else {
      await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded" });
      for (let i = 0; i < 8 && !(await sheet(page).isVisible()); i++) {
        await page.getByRole("button", { name: "Search all cards", exact: true }).locator("visible=true").first().click();
        await sheet(page).waitFor({ timeout: 3_000 }).catch(() => {});
      }
      await sheet(page).getByRole("combobox").fill(QUERY);
      const option = sheet(page).getByRole("option").first();
      await option.waitFor({ timeout: 30_000 });
      await option.click();
    }
    await card(page).first().waitFor({ timeout: 30_000 });
    const more = card(page).first().getByRole("button", { name: /All details/ }).locator("visible=true").first();
    if (await more.count()) await more.click();
    await card(page).getByRole("button", { name: /Edit copies/ }).locator("visible=true").first().click();
    const edit = page.getByRole("dialog", { name: "Edit copies" });
    await edit.waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => !document.body.textContent?.includes("Reading your copies"), null, { timeout: 30_000 });

    const lines = () => edit.getByRole("listitem").filter({ has: page.getByRole("button", { name: "More", exact: true }) });
    const saveBtn = edit.getByRole("button", { name: /^(Save|Remove \d+ cop(y|ies))$/ });
    const trigger = '[aria-label="Foil: How many are foil?"]';
    const start = await lines().count();

    // A line of one copy keeps the toggle. Raise the first unlit-Foil line to three copies (local state, never saved).
    // Tag it first: once it asks how many, its chip is no longer a button named Foil and a lazy locator would slide to another line.
    // A token held as one line of many copies already asks how many: tag the first line whose chip is the unlit dropdown.
    await (TOKEN ? lines().filter({ has: page.locator('[aria-label="Foil: How many are foil?"]') }) : lines().filter({ has: page.getByRole("button", { name: "Foil", exact: true }) })).first().evaluate((el) => el.setAttribute("data-probe-src", ""));
    const src = edit.locator("[data-probe-src]");
    for (let i = 0; i < 2; i++) await src.getByRole("button", { name: "More", exact: true }).click();
    const dd = src.locator(trigger);
    check(name, "on two or more copies the unlit Foil chip is the count dropdown", (await dd.count()) === 1, `${await dd.count()} dropdown(s)`);
    await shot("ask");

    // S1/S2: choose 1 -> a foil line right under its source, the band above the foot, Save on.
    await dd.scrollIntoViewIfNeeded();
    await dd.click();
    await shot("open");
    await pickOne(page);
    const afterSplit = await lines().count();
    check(name, "splitting one copy adds one line", afterSplit === start + 1, `${start} -> ${afterSplit}`);
    const second = lines().nth((await lines().evaluateAll((els) => els.findIndex((e) => e.hasAttribute("data-probe-src")))) + 1);
    const lit = await second.getByRole("button", { name: "Foil", exact: true }).getAttribute("aria-pressed");
    check(name, "the new line sits directly under the source and its Foil chip is lit", lit === "true", `aria-pressed=${lit}`);
    const band = edit.locator("p[aria-live=polite]:not(.sr-only)");
    const bandText = (await band.count()) === 1 ? ((await band.textContent()) ?? "").trim() : "";
    check(name, "the band above the foot says what the save will do", /^[+−-]\d/.test(bandText), JSON.stringify(bandText));
    check(name, "Save is on", await saveBtn.isEnabled(), "enabled");
    await shot("split");

    // The foot: buttons side by side, both 46 tall on a phone and 40 on desktop, nothing wrapping or overflowing.
    const foot = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"][aria-label="Edit copies"], [role="dialog"]:has(h2)');
      const btns = [...document.querySelectorAll('[role="dialog"] button')].filter((b) => /^(Remove from collection|Save)$/.test(b.textContent?.trim() ?? ""));
      const rect = (b) => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, left: r.left, right: r.right }; };
      const dlg = btns[0]?.closest('[role="dialog"]') ?? d;
      return { btns: btns.map(rect), overflow: dlg ? dlg.scrollWidth - dlg.clientWidth : 0, vw: window.innerWidth };
    });
    const [remove, savePos] = foot.btns;
    const want = touch ? 46 : 40;
    check(name, "Remove from collection and Save share one row", !!remove && !!savePos && Math.abs(remove.top - savePos.top) <= 1 && remove.right <= savePos.left, JSON.stringify(foot.btns.map((b) => [Math.round(b.top), Math.round(b.left)])));
    check(name, `both foot buttons are ${want} tall`, !!remove && !!savePos && Math.abs(remove.h - want) <= 1 && Math.abs(savePos.h - want) <= 1, `${remove?.h}, ${savePos?.h}`);
    check(name, "the foot does not overflow sideways", foot.overflow <= 0, `${foot.overflow}px`);
    const bandBox = await band.boundingBox();
    check(name, "the band sits above the buttons", !!bandBox && !!remove && bandBox.y + bandBox.height <= remove.top + 1, `${bandBox ? Math.round(bandBox.y + bandBox.height) : "none"} <= ${Math.round(remove?.top ?? 0)}`);

    // S4: choose 1 again -> joins the foil line already there: no new line, the foil line reads x2.
    await src.locator(trigger).click();
    await pickOne(page);
    const afterJoin = await lines().count();
    check(name, "choosing 1 again joins the foil line already there", afterJoin === afterSplit, `${afterSplit} -> ${afterJoin}`);

    // S5: the lit Foil chip on the foil line rejoins the source, so the sheet reads as it began.
    // (The line holds two copies by now: one press on its lit chip turns the whole line off, as shipped.)
    await src.locator("xpath=following-sibling::*[1]").getByRole("button", { name: "Foil", exact: true }).click();
    const rejoined = await lines().count();
    check(name, "rejoining folds the foil line back into the source", rejoined === start, `${afterJoin} -> ${rejoined}`);
    await shot("rejoin");
  } catch (error) {
    await shot("failed").catch(() => {});
    check(name, "walk completed", false, String(error?.message ?? error).split("\n").slice(0, 8).join(" / "));
  } finally {
    await ctx.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
for (const [name, size] of Object.entries(SIZES)) await run(browser, name, size);
await browser.close();
console.log(failed ? `${failed} FAILED` : "all checks passed");
process.exit(failed ? 1 : 0);
