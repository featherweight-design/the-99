// The buy chip's answer stays in the modal Add was pressed in (walkthrough 8.14, G-G), at 1300x900 and 390x844.
//
// WHY A BROWSER. The property is behaviour over time: after Add lands the answer is a modal dialog with the card's
// art and a Done press, and it is STILL THERE after the toast clock (five seconds) would have ended it. Only a press
// and a wait show that.
//
// IT WRITES: one copy added to the account's collection through the chip's own Add; the probe reads the collection
// before and puts it back after (a dismissed answer offers no Undo).
// Point it at `local-dev`, never production.
//
//   PROBE_BASE=http://localhost:3472 node scripts/probe-buy-chip-modal.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { PAGE } from "./lib/surface.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "CLERK_SECRET_KEY",
  // Read only to clear the About gate. This probe writes nothing else.
  "DATABASE_URL",
]);
const ABOUT_VERSION_FILE = new URL("../src/lib/copy/about.version.json", import.meta.url);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const WIDTHS = [
  { label: 1300, viewport: { width: 1300, height: 900 } },
  { label: 390, viewport: { width: 390, height: 844 } },
];

let failures = 0;
let where = "deck";
function report(label, ok, detail) {
  label = label.replace("px · ", `px ${where} · `);
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
  return ok;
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
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: factor.emailAddressId,
          });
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

  // CLEAR THE ABOUT GATE BEFORE ANY ROUTE IS ASKED FOR. Since #658 `proxy.ts` redirects a reader
  // below the current `ABOUT_VERSION` to `/about?next=…` — so a probe that navigates straight to
  // `/decks` scrapes the About page instead, and its specimen deck links then read as this
  // account's decks. The first run of this file did exactly that: it reported "no Analysis tab"
  // about `/decks/about-resume-edited`, a routing problem wearing a flag problem's clothes.
  //
  // Seeded rather than clicked through: the flag lives in `user_prefs` and this account may have
  // no row at all, so visiting the page does not write one. Left set afterwards on purpose —
  // "this account has seen the About page" is true once this ran.
  //
  // `greatest(...)`, which is what `lib/about/read.ts` itself writes. A bare assignment LOWERS
  // the stored value when this checkout is pinned behind the database's, putting the About page
  // back in front of a real reader on their next navigation.
  const { version } = JSON.parse(readFileSync(ABOUT_VERSION_FILE, "utf8"));
  await neon(DATABASE_URL)`
    insert into user_prefs (user_id, about_version_seen)
    values (${await page.evaluate(() => window.Clerk.user.id)}, ${version})
    on conflict (user_id) do update
      set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, await page.evaluate(() => window.Clerk.user.id));
}

/** Every deck on the account, asked of the page. */
async function deckHrefs(page) {
  await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  return page.evaluate((scope) => {
    const root = document.querySelector(scope);
    return [...new Set([...(root?.querySelectorAll("a[href^='/decks/']") ?? [])]
      .map((a) => a.getAttribute("href"))
      .filter((h) => h && h.split("/").length === 3 && /^[0-9a-f-]{36}$/.test(h.split("/")[2])))];
  }, PAGE);
}


async function press(page, href, label, width) {
  await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${PAGE} [role="tablist"], ${PAGE} h1`, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(800);
  let chip = page.getByRole("button", { name: /^Bought .*\?/ });
  if ((await chip.count()) === 0) {
    const filter = page.locator("[data-shopping-filter]");
    if ((await filter.count()) > 0) { await filter.first().click(); await page.waitForTimeout(600); }
    chip = page.getByRole("button", { name: /^Bought .*\?/ });
  }
  if ((await chip.count()) === 0) return null;
  await chip.first().click();
  const confirm = page.getByRole("dialog");
  await confirm.first().waitFor({ state: "visible", timeout: 8_000 });
  await page.getByRole("button", { name: /^Add \d|^Add /i }).last().click();
  const answer = page.locator('[data-toast="modal"]');
  const drew = await answer.waitFor({ state: "visible", timeout: 15_000 }).then(() => true).catch(() => false);
  report(`${label}px · Add turns the modal into its answer`, drew, drew ? "data-toast=modal drawn" : "no modal answer: it is still a toast or never drew");
  if (!drew) return true;
  await page.waitForTimeout(7_000);
  report(`${label}px · the answer is still up after the toast clock`, (await answer.count()) > 0, (await answer.count()) > 0 ? "standing" : "it left on its own");
  const box = await answer.boundingBox();
  const vp = page.viewportSize();
  report(`${label}px · the answer sits inside the viewport`, !!box && box.x >= 0 && box.x + box.width <= vp.width + 1 && box.y >= 0 && box.y + box.height <= vp.height + 1, box ? `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.x)},${Math.round(box.y)}` : "no box");
  const done = answer.getByRole("button", { name: "Done" });
  report(`${label}px · the answer has a Done press`, (await done.count()) > 0, `${await done.count()} Done`);
  // SHOTS=<dir> keeps the answer as seen, for the contact sheet.
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/answer-${label}.png` });
  // Close-out D3: the answer is a real modal. Focus is inside it and Tab never leaves it, the page behind is out of the
  // accessibility tree, and the body does not scroll under it.
  const inside = () => answer.evaluate((el) => el.contains(document.activeElement));
  let stayed = await inside();
  for (let i = 0; i < 12 && stayed; i++) { await page.keyboard.press("Tab"); stayed = await inside(); }
  report(`${label}px · Tab stays inside the answer`, stayed, stayed ? "12 Tabs, focus never left" : "focus left the dialog");
  await page.keyboard.press("Shift+Tab");
  report(`${label}px · Shift+Tab stays inside the answer`, await inside(), "wraps");
  // Held the way every aria-modal surface is (inert-page.ts marks the siblings on the path up to <body>): a link in the
  // page behind is inert and the dialog is not. The sibling confirm (got-it-confirm) does not lock page scroll either.
  const behind = await page.evaluate(() => {
    const dlg = document.querySelector('[data-toast="modal"]');
    const link = [...document.querySelectorAll("a[href]")].find((a) => !dlg?.contains(a));
    return { linkInert: !!link?.closest("[inert]"), dialogInert: !!dlg?.closest("[inert]") };
  });
  report(`${label}px · the page behind is held`, behind.linkInert && !behind.dialogInert, JSON.stringify(behind));
  // Close-out D14: Escape closes it, and on the phone its grabber drags it away like the sibling sheets.
  if (label === 390) {
    const handle = page.locator('[data-toast="modal"] div[aria-hidden="true"].touch-none:has(> span)');
    report(`${label}px · the answer draws a grabber`, (await handle.count()) === 1, `${await handle.count()} grabber(s)`);
    const hb = await handle.first().boundingBox();
    if (hb) {
      const cx = hb.x + hb.width / 2, cy = hb.y + hb.height / 2;
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(cx, cy + i * 30, { steps: 2 });
      await page.mouse.up();
      await page.waitForTimeout(900);
    }
    report(`${label}px · dragging the grabber dismisses the answer`, (await page.locator('[data-toast="modal"]').count()) === 0, "gone after the drag");
  } else {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    report(`${label}px · Escape closes the answer`, (await page.locator('[data-toast="modal"]').count()) === 0, "gone after Escape");
  }
  // The copy the chip added stays unless something offers its Undo after the dismiss: press it wherever it stands.
  const after = page.getByRole("button", { name: /^Undo/ });
  console.log(`  note  ${label}px · Undo button(s) after dismiss: ${await after.count()}`);
  if ((await after.count()) > 0) { await after.first().click(); await page.waitForTimeout(2500); }
  return true;
}

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const { label, viewport } of WIDTHS) {
      const ctx = await browser.newContext({ viewport });
      const p = await ctx.newPage();
      await signIn(p);
      let ran = false;
      // The dismiss checks leave the chip's added copy standing (a dismissed answer offers no Undo), so the account's
      // collection is read before and put back after: the probe leaves the fixture as it found it.
      const uid = await p.evaluate(() => window.Clerk.user.id);
      const db = neon(DATABASE_URL);
      const before = await db`select oracle_id, set_code, collector_number, finish, quantity from collection_items where user_id = ${uid}`;
      try {
        for (const href of (await deckHrefs(p)).slice(0, 12)) {
          if ((await press(p, href, label, viewport.width)) !== null) { ran = true; break; }
        }
        // D4: the all-decks cart's chip answers in the same modal, from the same component.
        where = "cart";
        const cartRan = (await press(p, "/decks/shopping", label, viewport.width)) !== null;
        report(`${label}px · a cart line with a buy chip`, cartRan, cartRan ? "pressed" : "no line on the cart carries one");
        where = "deck";
      } finally {
        const was = new Map(before.map((r) => [`${r.oracle_id}|${r.set_code}|${r.collector_number}|${r.finish}`, r.quantity]));
        const now = await db`select oracle_id, set_code, collector_number, finish, quantity from collection_items where user_id = ${uid}`;
        for (const r of now) {
          const q = was.get(`${r.oracle_id}|${r.set_code}|${r.collector_number}|${r.finish}`);
          if (q === r.quantity) continue;
          if (q === undefined) await db`delete from collection_items where user_id = ${uid} and oracle_id = ${r.oracle_id} and set_code = ${r.set_code} and collector_number = ${r.collector_number} and finish = ${r.finish}`;
          else await db`update collection_items set quantity = ${q} where user_id = ${uid} and oracle_id = ${r.oracle_id} and set_code = ${r.set_code} and collector_number = ${r.collector_number} and finish = ${r.finish}`;
        }
      }
      report(`${label}px · a deck with a buy chip`, ran, ran ? "pressed" : "none of the first 12 decks has one");
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

await run();
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
