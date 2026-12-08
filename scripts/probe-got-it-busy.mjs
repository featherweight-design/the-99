// probe:got-it-busy: I got it is a Waits press. The pressed Add button draws the busy edge within a frame and keeps its
// label; nothing dims or locks; Cancel, Escape, the backdrop and the X stay live; a second press sends nothing; a refusal
// shows as the banner right above the buttons with no toast; and once the confirm is closed the tag keeps its wash and busy
// edge at full opacity (no dim, no `adding…`), takes no second press, and a refusal arrives as a line under the row (error
// placement W1 and W3, got-it pending, press-registry.md).
// The door ("Bought this card?" in card details) waits the same way while the card's Add is out: aria-busy + aria-disabled,
// never the native attribute, the busy edge under its words, ink and underline at full opacity (pending pattern K1, K4).
//
// Signs in as E2E_AUDIT_USER_EMAIL (a +clerk_test address; it also clears the About gate in user_prefs), opens a fixture deck it builds (unowned one-printing cards) and I got it from its Shopping tab, holds the
// markBought server action 2s with page.route, and reads the page while it waits. No collection write ever lands (the fixture deck and its rows are the probe's own, dropped after): the failed
// answer is the request aborted in the browser, and the stale answer is the request sent with an `expected` count the
// server does not hold, so it answers stale and writes nothing. Run at 390 and 1300. Local dev only.
//
//   PROBE_BASE=http://localhost:3352 pnpm probe:got-it-busy
//   PROBE_SHOTS=<dir> photographs the confirm mid-wait.
//
// MUTATION (run one at a time, each restored after): dropping `<BusyEdge busy={pending} />` from Add fails the aria-busy,
// busy-edge and second-press checks; dropping the `!mounted.current` stale branch in `got-it-confirm.tsx`, or the `refused`
// render under the row, fails "stale after close: the line sits under the row"; restoring the row's 0.6 opacity or
// `WASH.open` for pending fails the no-dim and wash checks; restoring the native `disabled` or an opacity on the door link fails the door checks; putting `disabled={pending}` back on Cancel fails the live-controls checks.
import { join } from "node:path";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { clearAboutSheet } from "./lib/about-clear.mjs";

requireEnv(["CLERK_SECRET_KEY", "DATABASE_URL"]);
const EMAIL = process.env.E2E_AUDIT_USER_EMAIL ?? process.env.SWEEP_EMAIL ?? "";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
if (!EMAIL.includes("+clerk_test")) throw new Error("SWEEP_EMAIL must be a +clerk_test address.");

const HOLD_MS = 2000;
const VIEWPORTS = [
  { tag: "390", width: 390, height: 844, isMobile: true, hasTouch: true },
  { tag: "1300", width: 1300, height: 900 },
];
const TAG = /^Bought .+\? Add it to your collection$/;
const STALE_TITLE = "This changed while it was open.";
const STALE_LINE = "This changed while it was open. Nothing was added.";
const FAILED_LINE = "We couldn\u2019t confirm that was added. Check your collection before you try again.";
const FAILED_TITLE = "We couldn\u2019t confirm that was added.";

let failures = 0;
let checks = 0;
function report(label, ok, saw) {
  checks += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}: ${saw}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        if (!factor?.emailAddressId) return "no email_code first factor";
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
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
  // proxy.ts sends a reader below ABOUT_VERSION to /about, so clear the gate (what the app's own dismiss writes).
  const { version } = JSON.parse(readFileSync(new URL("../src/lib/copy/about.version.json", import.meta.url), "utf8"));
  const uid = await page.evaluate(() => window.Clerk.user.id);
  await neon(process.env.DATABASE_URL)`insert into user_prefs (user_id, about_version_seen) values (${uid}, ${version})
    on conflict (user_id) do update set about_version_seen = greatest(user_prefs.about_version_seen, ${version})`;
  await clearAboutSheet(page, uid);
}

const sqlDb = neon(process.env.DATABASE_URL);
const FIXTURE_NAME = "Got-it-busy probe fixture";

/** A deck of cards the account does not own, so its Shopping list has buy tags. Only this probe's own rows. */
async function makeFixture(uid) {
  await dropFixture(uid);
  // One printing each: with two or more the confirm opens on "Choose a printing" and Add is not ready to press.
  const cards = await sqlDb`select p.oracle_id from printings p
    where not exists (select 1 from collection_items c where c.user_id = ${uid} and c.oracle_id = p.oracle_id)
      and not exists (select 1 from decks d where d.commander_oracle_id = p.oracle_id)
    group by p.oracle_id having count(*) = 1 and bool_and(p.finishes @> array['nonfoil']) order by p.oracle_id limit 7`;
  if (cards.length < 7) throw new Error("not enough unowned cards for the fixture deck");
  const [deck] = await sqlDb`insert into decks (user_id, name, commander_oracle_id) values (${uid}, ${FIXTURE_NAME}, ${cards[0].oracle_id}) returning id`;
  for (const c of cards.slice(1)) await sqlDb`insert into deck_cards (deck_id, oracle_id, quantity, auto) values (${deck.id}, ${c.oracle_id}, 1, false)`;
  return deck.id;
}
async function dropFixture(uid) {
  const old = await sqlDb`select id from decks where user_id = ${uid} and name = ${FIXTURE_NAME}`;
  for (const d of old) {
    await sqlDb`delete from deck_cards where deck_id = ${d.id}`;
    await sqlDb`delete from decks where id = ${d.id}`;
  }
}
let fixtureHref = null;

const isAction = (req) => req.method() === "POST" && !!req.headers()["next-action"];

/**
 * Routes every server action: counts them, holds each HOLD_MS, then answers per `mode`.
 * "stale" sends it with an `expected` the server does not hold; "fail" aborts it in the browser.
 */
async function route(page, mode) {
  const seen = { sent: 0 };
  const handler = async (r) => {
    const req = r.request();
    if (!isAction(req)) return r.fallback();
    seen.sent += 1;
    await new Promise((res) => setTimeout(res, HOLD_MS));
    if (mode === "fail") return r.abort().catch(() => {});
    const body = req.postData() ?? "";
    if (mode === "stale" && /"expected":\d+/.test(body)) {
      return r.continue({ postData: body.replace(/"expected":\d+/, '"expected":90') }).catch(() => {});
    }
    return r.fallback().catch(() => {});
  };
  await page.route("**/*", handler);
  return { seen, off: () => page.unroute("**/*", handler) };
}

const dialog = (page) => page.locator('[role="dialog"][aria-modal="true"]').filter({ hasText: "Bought this card?" });
const addButton = (page) => dialog(page).getByRole("button", { name: /^Add \d|^Add (one|two|three|\w+) cop/i }).first();

/** Opens the first buy tag among the first DECKS decks; returns the dialog's Add button or null. */
async function openConfirm(page) {
  // No hold from an earlier scenario may catch this one's printings load.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  const hrefs = [fixtureHref];
  for (const href of hrefs) {
    await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1200);
    let tag = page.getByRole("button", { name: TAG }).first();
    if (!(await tag.count())) {
      const filter = page.locator("[data-shopping-filter]");
      if (!(await filter.count())) continue;
      await filter.first().click();
      await page.waitForTimeout(600);
      tag = page.getByRole("button", { name: TAG }).first();
    }
    if (!(await tag.waitFor({ timeout: 3000 }).then(() => true, () => false))) continue;
    await tag.scrollIntoViewIfNeeded();
    await tag.click();
    if (!(await dialog(page).waitFor({ timeout: 8000 }).then(() => true, () => false))) continue;
    return { href, tagLabel: await tag.getAttribute("aria-label") };
  }
  return null;
}

async function waitAdd(page) {
  const add = addButton(page);
  await add.waitFor({ timeout: 20_000 }).catch(async (e) => {
    const text = await dialog(page).first().innerText().catch(() => "(no dialog)");
    throw new Error(`Add never drew: ${text.replace(/\s+/g, " ").slice(0, 200)}`);
  });
  return add;
}

async function readAdd(page) {
  return page.evaluate(async () => {
    const until = performance.now() + 2500;
    let last = null;
    while (performance.now() < until) {
      const d = [...document.querySelectorAll('[role="dialog"]')].find((n) => n.textContent.includes("Bought this card?"));
      const btn = d && [...d.querySelectorAll("button")].find((b) => /^Add /.test(b.textContent.trim()));
      if (btn) {
        const edge = btn.querySelector("[data-busy-edge]");
        last = {
          busy: btn.getAttribute("aria-busy"), edge: !!edge, opacity: edge ? Number(getComputedStyle(edge).opacity) : null,
          text: btn.textContent.trim(), disabled: btn.disabled, dim: Number(getComputedStyle(btn).opacity),
        };
        if (last.edge && last.opacity >= 0.99) return last;
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return last;
  });
}

async function pressAdd(page, mode) {
  const add = await waitAdd(page);
  const label = (await add.textContent()).trim();
  const held = await route(page, mode);
  await add.click();
  return { add, label, held };
}

const bannerAboveButtons = (page, title) => page.evaluate((t) => {
  const d = [...document.querySelectorAll('[role="dialog"]')].find((n) => n.textContent.includes("Bought this card?"));
  if (!d) return { gone: true };
  const banner = [...d.querySelectorAll('[role="alert"],[role="status"]')].find((n) => n.textContent.includes(t));
  const cancel = [...d.querySelectorAll("button")].find((b) => b.textContent.trim() === "Cancel");
  if (!banner || !cancel) return { banner: !!banner };
  const b = banner.getBoundingClientRect(), c = cancel.getBoundingClientRect();
  return { banner: true, above: b.bottom <= c.top + 1, gap: Math.round(c.top - b.bottom) };
}, title);

const toast = (page, title) => page.getByRole("alert").filter({ hasText: title }).filter({ hasNot: page.locator('[role="dialog"]') });

async function busyAndLive(page, tag) {
  const { add, label, held } = await pressAdd(page, "fail");
  const s = await readAdd(page);
  if (SHOTS) await dialog(page).screenshot({ path: join(SHOTS, `busy-${tag}.png`) }).catch(() => {});
  report(`${tag} Add: says it is busy`, s?.busy === "true", `aria-busy=${s?.busy}`);
  report(`${tag} Add: draws the busy edge`, !!s?.edge && s.opacity >= 0.99, `edge=${s?.edge} opacity=${s?.opacity}`);
  report(`${tag} Add: keeps its label`, s?.text === label, `"${s?.text}" vs "${label}"`);
  report(`${tag} Add: is not disabled or dimmed`, s && !s.disabled && s.dim >= 0.99, `disabled=${s?.disabled} opacity=${s?.dim}`);
  await add.click({ force: true });
  await add.click({ force: true });
  report(`${tag} second press sends nothing`, held.seen.sent === 1, `${held.seen.sent} action(s) sent`);
  const cancel = dialog(page).getByRole("button", { name: "Cancel" });
  report(`${tag} Cancel is live`, await cancel.isEnabled(), "enabled");
  await held.off();
  return held;
}

async function closeWays(page, tag) {
  const ways = [
    ["Cancel", async () => dialog(page).getByRole("button", { name: "Cancel" }).click()],
    ["Escape", async () => page.keyboard.press("Escape")],
    ["backdrop", async () => page.mouse.click(5, 5)],
  ];
  if (page.viewportSize().width >= 768) ways.push(["X", async () => dialog(page).getByRole("button", { name: "Close" }).click()]);
  for (const [name, close] of ways) {
    const open = await openConfirm(page);
    if (!open) return console.log(` SKIP  ${tag} close by ${name}: no buy tag`);
    const add = await waitAdd(page);
    const held = await route(page, "fail");
    await add.click();
    await page.waitForTimeout(150);
    await close();
    const gone = await dialog(page).waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
    report(`${tag} ${name} closes it while the write is out`, gone, gone ? "closed" : "still open");
    const failed = await page.getByRole("alert").filter({ hasText: FAILED_LINE }).first()
      .waitFor({ timeout: HOLD_MS + 6000 }).then(() => true, () => false);
    report(`${tag} ${name}: the answer arrives as a line under the row`, failed, failed ? "line shown" : "no line");
    await held.off();
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded" });
  }
}

async function banners(page, tag, mode, title) {
  const open = await openConfirm(page);
  if (!open) return console.log(` SKIP  ${tag} ${mode} banner: no buy tag`);
  const { held } = await pressAdd(page, mode);
  const found = await page.getByRole(mode === "fail" ? "alert" : "status").filter({ hasText: title }).first()
    .waitFor({ timeout: HOLD_MS + 8000 }).then(() => true, () => false);
  report(`${tag} ${mode}: the banner shows in the modal`, found, found ? "shown" : "none");
  const pos = await bannerAboveButtons(page, title);
  report(`${tag} ${mode}: the banner sits right above the buttons`, !!pos.above && pos.gap <= 40, JSON.stringify(pos));
  const outside = await page.getByRole("alert").filter({ hasText: title }).count();
  report(`${tag} ${mode}: no toast beside the banner`, mode === "fail" ? outside === 1 : (await toast(page, title).count()) === 0, `${outside} alert(s)`);
  await held.off();
  await dialog(page).getByRole("button", { name: "Cancel" }).click().catch(() => {});
}

// Samples the PLATE (the tag's first child), never the edge: the edge fades 0 to 1 after the 120 ms beat.
const readTag = (page, label) => page.evaluate((l) => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === l);
  if (!btn) return null;
  const plate = btn.firstElementChild;
  const row = btn.closest("[data-decklist-row]") ?? btn.parentElement;
  return {
    edge: !!btn.querySelector("[data-busy-edge]"), busy: btn.getAttribute("aria-busy"), disabled: btn.getAttribute("aria-disabled"),
    wash: /var\(--warning\)_24%/.test(plate?.className ?? ""), plate: Number(getComputedStyle(plate).opacity),
    btn: Number(getComputedStyle(btn).opacity), row: Number(getComputedStyle(row).opacity), text: btn.textContent.trim(),
  };
}, label);

async function away(page, tag, mode, line) {
  const open = await openConfirm(page);
  if (!open) return console.log(` SKIP  ${tag} away ${mode}: no buy tag`);
  const { held } = await pressAdd(page, mode);
  await page.waitForTimeout(150);
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "detached", timeout: 3000 }).catch(() => {});
  const label = open.tagLabel;
  if (mode === "fail") {
    await page.waitForTimeout(400);
    const s = await readTag(page, label);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `away-${tag}.png`) }).catch(() => {});
    report(`${tag} closed, write out: the tag draws the busy edge and wash`, !!s?.edge && s.wash && s.busy === "true", JSON.stringify(s));
    report(`${tag} closed, write out: nothing dims (plate, tag, row at 1)`, !!s && s.plate >= 0.99 && s.btn >= 0.99 && s.row >= 0.99, `plate=${s?.plate} tag=${s?.btn} row=${s?.row}`);
    report(`${tag} closed, write out: the figure stays, no \`adding…\``, !!s && !/adding…/i.test(s.text), `"${s?.text}"`);
    const tags = page.getByRole("button", { name: TAG }).filter({ has: page.locator("[data-busy-edge]") });
    await tags.first().click({ force: true }).catch(() => {});
    await tags.first().focus().catch(() => {});
    await page.keyboard.press("Enter");
    const reopened = await dialog(page).waitFor({ timeout: 800 }).then(() => true, () => false);
    report(`${tag} closed, write out: a second press (click, Enter) opens nothing`, !reopened && held.seen.sent === 1, `dialog=${reopened} sent=${held.seen.sent}`);
  }
  const shown = await page.getByRole("alert").filter({ hasText: line }).first()
    .waitFor({ timeout: HOLD_MS + 8000 }).then(() => true, () => false);
  report(`${tag} ${mode} after close: the line sits under the row`, shown, shown ? "shown" : "no line");
  // The refusal line is itself a role=alert holding the title; a toast is any other alert with it.
  const toasted = await page.evaluate(([t, l]) => [...document.querySelectorAll("[role=alert]")].filter((a) => a.textContent.includes(t) && !a.textContent.includes(l) && !a.closest("[role=dialog]")).length, [mode === "stale" ? STALE_TITLE : FAILED_TITLE, line]);
  report(`${tag} ${mode} after close: no toast`, toasted === 0, `${toasted} toast(s)`);
  const s2 = await readTag(page, label);
  report(`${tag} ${mode} after close: the tag is pressable again`, !!s2 && !s2.edge && s2.disabled !== "true", JSON.stringify(s2));
  await held.off();
  // The next press clears the line.
  await page.getByRole("button", { name: TAG }).first().click().catch(() => {});
  await dialog(page).waitFor({ timeout: 8000 }).catch(() => {});
  const cleared = (await page.getByRole("alert").filter({ hasText: line }).count()) === 0;
  report(`${tag} ${mode}: the next press clears the line`, cleared, cleared ? "cleared" : "still shown");
  await page.keyboard.press("Escape");
}


// Card details open from a Shopping row, the door opens the confirm over them, and the confirm's Add is held 2 s: the
// card sits under the confirm, inert, with its door link in the DOM carrying the waiting state.
const DOOR = '[data-testid="got-it-details-link"]';
async function door(page, tag) {
  const open = await openConfirm(page);
  if (!open) return console.log(` SKIP  ${tag} door: no buy tag`);
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "detached", timeout: 3000 }).catch(() => {});
  const filter = page.locator("[data-shopping-filter]");
  if (await filter.count()) {
    await filter.first().click(); // a segment: pressing the one already on changes nothing
    await page.waitForTimeout(600);
  }
  const row = page.locator("[data-decklist-row]").filter({ has: page.getByRole("button", { name: open.tagLabel }) }).first();
  await row.getByRole("button", { name: /^View details for / }).first().click({ force: true });
  // The phone's sheet opens collapsed: the receipt sits under "All details".
  const more = page.getByRole("button", { name: /^All details/ }).first();
  if (await more.waitFor({ timeout: 4000 }).then(() => true, () => false)) await more.click();
  const link = page.locator(`${DOOR}:visible`).first(); // the phone and desktop each draw one; the other is display:none
  if (!(await link.waitFor({ timeout: 6000 }).then(() => true, () => false))) {
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `door-missing-${tag}.png`) }).catch(() => {});
    const seen = await page.evaluate(() => ({ dialogs: [...document.querySelectorAll("[role=dialog]")].map((d) => d.textContent.replace(/\s+/g, " ").trim().slice(0, 160)), links: document.querySelectorAll("[data-testid=got-it-details-link]").length }));
    return report(`${tag} door: card details drew "Bought this card?"`, false, `no door link: ${JSON.stringify(seen)}`);
  }
  await link.click();
  const { held } = await pressAdd(page, "fail");
  await page.waitForTimeout(250);
  const s = await page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((n) => n.getClientRects().length > 0);
    return { busy: el.getAttribute("aria-busy"), aria: el.getAttribute("aria-disabled"), native: el.disabled, edge: !!el.querySelector("[data-busy-edge]"),
      dim: Number(getComputedStyle(el).opacity), underline: getComputedStyle(el).textDecorationLine, text: el.textContent.trim().slice(0, 40) };
  }, DOOR);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `door-${tag}.png`) }).catch(() => {});
  report(`${tag} door, Add out: says it is busy`, s.busy === "true" && s.aria === "true", JSON.stringify(s));
  report(`${tag} door, Add out: draws the busy edge at full opacity, underline kept`, s.edge && s.dim >= 0.99 && /underline/.test(s.underline), JSON.stringify(s));
  report(`${tag} door, Add out: not the native attribute (focus stays)`, s.native === false, `disabled=${s.native}`);
  await page.waitForTimeout(2300);
  await held.off();
  await page.keyboard.press("Escape");
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const vp of VIEWPORTS) {
    const { tag: vtag, ...size } = vp;
    const tag = `@${vtag}`;
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: !!size.isMobile, hasTouch: !!size.hasTouch, serviceWorkers: "block" });
    const page = await context.newPage();
    let uid = "";
    try {
      await signIn(page);
      uid = await page.evaluate(() => window.Clerk.user.id);
      fixtureHref = `/decks/${await makeFixture(uid)}`;
      for (const step of [
        () => door(page, tag),
        async () => { const open = await openConfirm(page); if (!open) return console.log(` SKIP  ${tag} busy: no buy tag`); const held = await busyAndLive(page, tag); await held.off?.(); },
        () => closeWays(page, tag),
        () => banners(page, tag, "fail", FAILED_TITLE),
        () => banners(page, tag, "stale", STALE_TITLE),
        () => away(page, tag, "fail", FAILED_LINE),
        () => away(page, tag, "stale", STALE_LINE),
      ]) {
        try { await step(); } catch (error) {
          // A goto can abort while the last step's refresh is still navigating: once more after it settles.
          if (!/ERR_ABORTED/.test(String(error))) { report(`${tag} step`, false, String(error).split("\n")[0]); continue; }
          await page.waitForLoadState("networkidle").catch(() => {});
          try { await step(); } catch (again) { report(`${tag} step`, false, String(again).split("\n")[0]); }
        }
      }
    } finally {
      await dropFixture(uid).catch(() => {});
      await context.close();
    }
  }
} catch (error) {
  console.error(String(error).split("\n")[0]);
  failures += 1;
} finally {
  await browser.close();
}
if (checks === 0) failures += 1;
console.log(failures === 0 ? `\nAll ${checks} checks passed.` : `\n${failures} check(s) failed of ${checks}.`);
process.exitCode = failures === 0 ? 0 : 1;
