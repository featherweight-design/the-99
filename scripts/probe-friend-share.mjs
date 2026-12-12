// probe:friend-share — Share my spares with a friend (Social R3 addendum, PR B) does what it says, at 390 (touch) and
// 1300 wide (handoff `design_handoff_the99_social_r3/addendum-friend-share`, T1 to T3 and E2 to E4).
//
// WHAT IT PROVES, each press a real tap or click at the control's centre:
//  - a friend who shares nothing (E2): Ask {name} to share turns the box face down and asked (E3) with the press held,
//    writes one open ask, and a reload draws the held press again from the server's date.
//  - a friend already asked (E3): the press is held and disabled, and the friend's own ask reads in the box (T3).
//  - the box (T1, T2): pressing Share my spares writes the share, redraws the box checked with its line, and a reload
//    keeps it; pressing again removes the row and redraws it unchecked. It is under the head on every tab.
//  - shared with nothing spare (E4): the open fan, and no Ask press.
//  - nothing wider than the page.
// PR C (the switch gone, Home's rows, the push tap):
//  - Gus's Spares tab line names each road and never reads "Shared with ." with no name: direct only, pods only, both.
//  - Home's open spares ask (Eli asked the reader): a card back, Share my spares and the corner ✕; pressing it writes
//    the share and turns the row into its receipt in place (no press, no ✕, the link), and a reload draws the receipt.
//  - Home's asker-told row (Fern granted): the Spares kicker, the count line and See Fern's spares, with no ✕.
//  - the ask's push tap, /friends/{id}#share-spares, washes the share box.
// Reverting C (the empty-state fallback, the row's press, the receipt or the wash) fails the matching leg.
// PR D (Settings › Spares › Who sees them): Eli's open ask, Fern direct and Gus through a pod, each a row linking to the
// friend's page under its band, the count line naming the split, no checkbox; pressing a row opens the page; and with
// nothing shared and nothing asked, the Nobody box. Its writes: a pod of the reader and Gus named PROBE_POD_D shared by
// the reader; for Nobody, the reader's direct shares removed and open asks to the reader closed, restored after.
//
// WRITES (each width): the reader's own ask to DANA and share with DANA, deleted before and after each width.
// FIXTURE: a SCRATCH branch with the reader friends with DANA (shares nothing, never asked), ELI (shares nothing; the
// reader asked 3 days ago, and ELI asked the reader) and FERN (shares, nothing spare):
//   FRIEND_SHARE_PROBE_BRANCH=br-... PROBE_BASE=http://localhost:3058 E2E_AUDIT_USER_EMAIL=...+clerk_test@... \
//     DANA_PUBLIC_ID=... ELI_PUBLIC_ID=... FERN_PUBLIC_ID=... GUS_PUBLIC_ID=... node scripts/probe-friend-share.mjs
// and GUS (shares directly with the reader). PR C's legs also write, and remove after: a pod of the reader and Gus
// named PROBE_POD, Gus's share to it, two spare-share Home rows of the reader's, and the reader's share with Eli (with
// Eli's ask reopened and Eli's granted row deleted).
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { nativeDisabled } from "./lib/native-disabled.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DANA_PUBLIC_ID: DANA, ELI_PUBLIC_ID: ELI, FERN_PUBLIC_ID: FERN, GUS_PUBLIC_ID: GUS } =
  requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DANA_PUBLIC_ID", "ELI_PUBLIC_ID", "FERN_PUBLIC_ID", "GUS_PUBLIC_ID"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const TARGET = process.env.DATABASE_URL;
const NAMED = process.env.FRIEND_SHARE_PROBE_BRANCH;
if (!TARGET || !NAMED) throw new Error("set FRIEND_SHARE_PROBE_BRANCH (the seeded scratch branch) and DATABASE_URL");
const q = neon(TARGET);
const [{ branch }] = await q`select current_setting('neon.branch_id', true) as branch`;
if (branch !== NAMED) throw new Error(`database reports ${branch}, not ${NAMED}`);
assertScratchBranch(branch, "probe-friend-share");
const [dana] = await q`select user_id from social_profiles where public_id = ${DANA}`;
if (!dana) throw new Error("DANA_PUBLIC_ID names no profile");
const [eli] = await q`select user_id from social_profiles where public_id = ${ELI}`;
const [fern] = await q`select user_id from social_profiles where public_id = ${FERN}`;
const [gus] = await q`select user_id from social_profiles where public_id = ${GUS}`;
if (!eli || !fern || !gus) throw new Error("ELI_PUBLIC_ID, FERN_PUBLIC_ID or GUS_PUBLIC_ID names no profile");
const PROBE_POD = "Thursday pod";
const PROBE_POD_D = "Friday pod";

const WIDTHS = [{ width: 390, height: 844, touch: true }, { width: 1300, height: 900, touch: false }];
const T = (id) => `[data-testid="${id}"]`;
let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test") ? await signIn.create({ identifier: email }) : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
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

/** Waits out the page's finite animations (a sheet sliding in), so a press lands where a person's would; spinners are skipped. */
const calm = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
  .map((a) => a.finished.catch(() => {}))));
/** A navigation the app's own address write cut short (net::ERR_ABORTED) is tried once more. */
async function visit(page, url) {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  } catch (error) {
    if (!String(error.message).includes("ERR_ABORTED")) throw error;
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
}
/**
 * One real tap or click at the element's centre, after it is visible (never `locator.click`, which waits out movement).
 * It waits for React to own the element, then scrolls it to the viewport's middle: at the page's foot the phone's fixed tab bar would take the tap.
 */
async function press(page, touch, locator) {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  // Hydrated: a press on server HTML React has not yet claimed does nothing.
  await locator.evaluate((el) => new Promise((done) => {
    const owned = () => Object.keys(el).some((k) => k.startsWith("__reactProps$"));
    const t0 = Date.now();
    (function poll() { if (owned() || Date.now() - t0 > 20_000) done(); else setTimeout(poll, 50); })();
  }));
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await calm(page);
  const box = await locator.boundingBox();
  if (!box) throw new Error("no box to press");
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
const shown = (page, selector, timeout = 15_000) => page.locator(selector).first().waitFor({ state: "visible", timeout }).then(() => true, () => false);
const gone = (page, selector, timeout = 10_000) => page.locator(selector).first().waitFor({ state: "hidden", timeout }).then(() => true, () => false);
const count = (page, selector) => page.locator(selector).count();
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The reader's own rows toward Dana: the ask they made and the share they hold. Each width starts and ends clean. */
async function clean(reader) {
  await q`delete from spare_share_asks where asker_user_id = ${reader} and sharer_user_id = ${dana.user_id}`;
  await q`delete from friend_spare_shares where user_id = ${reader} and friend_user_id = ${dana.user_id}`;
}
/** Polls the reader's share rows toward Dana until they number `want` (the press saves after its optimistic redraw). */
async function shares(reader, want) {
  let n = -1;
  for (let i = 0; i < 40; i += 1) {
    [{ n }] = await q`select count(*)::int as n from friend_spare_shares where user_id = ${reader} and friend_user_id = ${dana.user_id}`;
    if (n === want) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  return n;
}
/** The box's save has settled: its input is no longer busy. */
const settled = (page) => page.locator(`${T("friend-share-box")} input[aria-busy]`).waitFor({ state: "detached", timeout: 15_000 }).then(() => true, () => false);
const readerId = async () => (await q`select user_id from social_profiles sp where exists (
  select 1 from spare_share_asks a where a.asker_user_id = sp.user_id and a.sharer_user_id = (select user_id from social_profiles where public_id = ${ELI}))`)[0]?.user_id;

async function run(page, touch, tag) {
  const reader = await readerId();
  if (!reader) throw new Error("no reader holds an ask to ELI: reseed the fixture");
  await clean(reader);

  // E2: Ask Dana to share.
  await visit(page, `${BASE}/friends/${DANA}/spares`);
  const down = await shown(page, `${T("friend-share-empty")}[data-state=down]`);
  report(`${tag}: Dana shares nothing: the box face down with Ask`, down && (await shown(page, T("friend-share-ask"))), `down ${down}`);
  if (down) {
    await press(page, touch, page.locator(T("friend-share-ask")).first());
    const asked = await shown(page, `${T("friend-share-empty")}[data-state=asked]`);
    const held = await nativeDisabled(page.locator(T("friend-share-asked-press")).first()).catch(() => false);
    const rows = await q`select count(*)::int as n from spare_share_asks where asker_user_id = ${reader} and sharer_user_id = ${dana.user_id} and closed_at is null`;
    report(`${tag}: Ask turns it asked, the press held, one open ask written`, asked && held && rows[0].n === 1, `asked ${asked}, held ${held}, open asks ${rows[0].n}`);
    await visit(page, `${BASE}/friends/${DANA}/spares`);
    const still = await shown(page, `${T("friend-share-empty")}[data-state=asked]`);
    report(`${tag}: a reload draws the held press from the server`, still && (await count(page, T("friend-share-ask"))) === 0, `asked ${still}`);
  }

  // E3 and T3: Eli was asked, and asked back.
  await visit(page, `${BASE}/friends/${ELI}/spares`);
  const eliAsked = await shown(page, `${T("friend-share-empty")}[data-state=asked]`);
  const eliHeld = await nativeDisabled(page.locator(T("friend-share-asked-press")).first()).catch(() => false);
  const theirAsk = await shown(page, T("friend-share-asked"));
  report(`${tag}: Eli: held press, disabled, and Eli's ask in the box`, eliAsked && eliHeld && theirAsk, `asked ${eliAsked}, disabled ${eliHeld}, their ask ${theirAsk}`);

  // E4: Fern shares nothing spare.
  await visit(page, `${BASE}/friends/${FERN}/spares`);
  const open = await shown(page, `${T("friend-share-empty")}[data-state=open]`);
  report(`${tag}: Fern shares, none spare: the open fan, no Ask`, open && (await count(page, T("friend-share-ask"))) === 0, `open ${open}`);

  // T1, T2: the box, pressed on Dana's wishlist tab (it sits under the head on every tab).
  await visit(page, `${BASE}/friends/${DANA}/wishlist`);
  const box = page.locator(`${T("friend-share-box")} input[type=checkbox]`).first();
  const boxUp = await shown(page, T("friend-share-box"));
  report(`${tag}: the box under the head on the wishlist tab, unchecked`, boxUp && !(await box.isChecked().catch(() => true)), `box ${boxUp}`);
  // E1: Dana shares nothing, so Spares is in the strip with no figure, and reachable from this tab.
  const sparesTab = await shown(page, T("friend-tab-spares"));
  const sparesFigure = await count(page, T("friend-tab-spares-count"));
  report(`${tag}: E1, Spares in the strip on the wishlist tab with no figure`, sparesTab && sparesFigure === 0, `tab ${sparesTab}, figures ${sparesFigure}`);
  if (boxUp) {
    await press(page, touch, page.locator(`${T("friend-share-box")} label`).first());
    const line = await shown(page, T("friend-share-line"));
    const n = await shares(reader, 1);
    await settled(page);
    const on = await box.isChecked().catch(() => false);
    report(`${tag}: pressing it shares: checked, the line drawn, one share row`, on && line && n === 1, `checked ${on}, line ${line}, rows ${n}`);
    await visit(page, `${BASE}/friends/${DANA}/wishlist`);
    await shown(page, T("friend-share-box"));
    report(`${tag}: a reload keeps it checked`, await box.isChecked().catch(() => false), "");
    await press(page, touch, page.locator(`${T("friend-share-box")} label`).first());
    const after = await shares(reader, 0);
    await settled(page);
    const lineGone = await gone(page, T("friend-share-line"));
    const off = !(await box.isChecked().catch(() => true));
    report(`${tag}: pressing again stops: unchecked, no line, no row`, off && lineGone && after === 0, `unchecked ${off}, line gone ${lineGone}, rows ${after}`);
  }
  const over = await wide(page);
  report(`${tag}: nothing wider than the page`, over <= 0, `overflow ${over}px`);
  await clean(reader);
}

/** PR C's rows, removed: the probe pod, the two Home rows, the reader's share with Eli, Eli's ask open again. Gus shares directly. */
async function cleanC(reader) {
  await q`delete from pods where owner_user_id = ${reader} and name = ${PROBE_POD}`;
  await q`delete from feed_items where user_id = ${reader} and kind = 'spare-share' and dedupe_key like 'probe-c:%'`;
  await q`delete from friend_spare_shares where user_id = ${reader} and friend_user_id = ${eli.user_id}`;
  await q`update spare_share_asks set closed_at = null where asker_user_id = ${eli.user_id} and sharer_user_id = ${reader}`;
  await q`delete from feed_items where user_id = ${eli.user_id} and kind = 'spare-share' and data->>'event' = 'granted'`;
  await q`insert into friend_spare_shares (user_id, friend_user_id) values (${gus.user_id}, ${reader}) on conflict do nothing`;
}
const lineText = (page) => page.locator(T("friend-spares-line")).first().innerText().catch(() => null);
const mainText = (page) => page.locator("main").first().innerText().catch(() => "");

async function runC(page, touch, tag, reader) {
  await cleanC(reader);
  // The tab line, each road. Gus shares directly (the fixture); then through the pod only; then both.
  const [pod] = await q`insert into pods (owner_user_id, name) values (${reader}, ${PROBE_POD}) returning id`;
  await q`insert into pod_members (pod_id, user_id) values (${pod.id}, ${reader}), (${pod.id}, ${gus.user_id})`;
  const roads = [
    ["direct only", "Shared with you.", async () => {}],
    ["pods only", `Shared with ${PROBE_POD}.`, async () => {
      await q`delete from friend_spare_shares where user_id = ${gus.user_id} and friend_user_id = ${reader}`;
      await q`insert into pod_spare_shares (user_id, pod_id) values (${gus.user_id}, ${pod.id})`;
    }],
    ["both", `Shared with you and ${PROBE_POD}.`, async () => {
      await q`insert into friend_spare_shares (user_id, friend_user_id) values (${gus.user_id}, ${reader})`;
    }],
  ];
  for (const [road, want, set] of roads) {
    await set();
    await visit(page, `${BASE}/friends/${GUS}/spares`);
    await shown(page, T("friend-spares-line"));
    const got = await lineText(page);
    const blank = /Shared with \./.test(await mainText(page));
    report(`${tag}: Gus's Spares line, ${road}`, got?.startsWith(want) === true && !blank, `line ${JSON.stringify(got)}, blank ${blank}`);
  }

  // Home: Eli's open ask, then Fern's granted. Both are backdated: the feed reads only items at or before the server's
  // clock, and the database's clock can run ahead of it, so an item stamped now() can be in the read's future.
  const [ask] = await q`select ask_id from spare_share_asks where asker_user_id = ${eli.user_id} and sharer_user_id = ${reader}`;
  await q`insert into feed_items (user_id, kind, dedupe_key, friend_user_id, data, created_at)
    values (${reader}, 'spare-share', 'probe-c:ask', ${eli.user_id}, ${JSON.stringify({ event: "ask", ask: ask.ask_id })}::jsonb, now() - interval '30 seconds'),
           (${reader}, 'spare-share', 'probe-c:granted', ${fern.user_id}, ${JSON.stringify({ event: "granted", ask: ask.ask_id })}::jsonb, now() - interval '1 minute')`;
  await visit(page, `${BASE}/`);
  const open = await shown(page, `li[data-feed-item=spare-share] [data-feed-share]`);
  const row = page.locator(`li[data-feed-item=spare-share]:has([data-feed-share])`).first();
  const back = open && (await row.locator("[data-feed-card-back]").count()) === 1;
  const x = open && (await row.locator("[data-row-x]").count()) === 1;
  report(`${tag}: Home, Eli's ask: card back, Share my spares, the corner ✕`, open && back && x, `press ${open}, card back ${back}, ✕ ${x}`);
  if (!open && process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/home-${tag.replace(/\W/g, "")}.png`, fullPage: true });
  if (open) {
    await press(page, touch, row.locator("[data-feed-share]"));
    const receipt = await shown(page, `li[data-feed-item=spare-share] [data-feed-receipt-link][href="/friends/${ELI}"]`);
    let n = 0;
    for (let i = 0; i < 40 && n !== 1; i += 1) {
      [{ n }] = await q`select count(*)::int as n from friend_spare_shares where user_id = ${reader} and friend_user_id = ${eli.user_id}`;
      if (n !== 1) await new Promise((r) => setTimeout(r, 250));
    }
    const left = await count(page, `li[data-feed-item=spare-share] [data-feed-share]`);
    report(`${tag}: pressing it shares and draws the receipt in place`, receipt && n === 1 && left === 0, `receipt ${receipt}, share rows ${n}, presses left ${left}`);
    await visit(page, `${BASE}/`);
    const again = await shown(page, `li[data-feed-item=spare-share] [data-feed-receipt-link]`);
    const rx = await count(page, `li[data-feed-item=spare-share]:has([data-feed-receipt-link]) [data-row-x]`);
    report(`${tag}: a reload draws the receipt from the server, with no ✕`, again && rx === 0, `receipt ${again}, ✕ ${rx}`);
  }
  const granted = page.locator(`li[data-feed-item=spare-share]:has(a[href="/friends/${FERN}/spares"])`).first();
  const g = await granted.waitFor({ state: "visible", timeout: 15_000 }).then(() => true, () => false);
  const gText = g ? await granted.innerText() : "";
  const gx = g ? await granted.locator("[data-row-x]").count() : -1;
  report(`${tag}: Home, Fern granted: Spares, the count line, See spares, no ✕`, g && /spares/i.test(gText.split("\n")[0] ?? "") && /Fern has (no spares|\d+ spares?)/.test(gText) && gx === 0, `row ${g}, ✕ ${gx}, text ${JSON.stringify(gText.replace(/\s+/g, " ").slice(0, 120))}`);

  // The ask's push tap.
  await visit(page, `${BASE}/friends/${DANA}#share-spares`);
  const washed = await shown(page, `${T("friend-share-box")}[data-washed]`);
  report(`${tag}: the push tap lands on the share box, washed`, washed, `washed ${washed}`);
  const over = await wide(page);
  report(`${tag}: C, nothing wider than the page`, over <= 0, `overflow ${over}px`);
  await cleanC(reader);
}

/** PR D's rows, removed: the reader's probe pod (shared), and Fern's direct share and Eli's open ask as the fixture holds them. */
async function cleanD(reader) {
  await q`delete from pods where owner_user_id = ${reader} and name = ${PROBE_POD_D}`;
  await q`insert into friend_spare_shares (user_id, friend_user_id) values (${reader}, ${fern.user_id}) on conflict do nothing`;
  await q`update spare_share_asks set closed_at = null where asker_user_id = ${eli.user_id} and sharer_user_id = ${reader}`;
}

async function runD(page, touch, tag, reader) {
  await cleanD(reader);
  // Fern sees directly (the fixture), Gus through the probe pod, and Eli's ask is open.
  const [pod] = await q`insert into pods (owner_user_id, name) values (${reader}, ${PROBE_POD_D}) returning id`;
  await q`insert into pod_members (pod_id, user_id) values (${pod.id}, ${reader}), (${pod.id}, ${gus.user_id})`;
  await q`insert into pod_spare_shares (user_id, pod_id) values (${reader}, ${pod.id})`;
  await visit(page, `${BASE}/settings`);
  const box = await shown(page, "[data-who-sees]");
  const rowAt = (kind, id) => `[data-who-sees-row=${kind}][href="/friends/${id}"]`;
  const ask = await count(page, rowAt("ask", ELI));
  const direct = await count(page, rowAt("direct", FERN));
  const viaPod = await count(page, rowAt("pods", GUS));
  const bands = await page.locator("[data-who-sees-band]").evaluateAll((els) => els.map((e) => e.getAttribute("data-who-sees-band")));
  const countLine = await page.locator("[data-who-sees-count]").first().innerText().catch(() => null);
  const boxes = await count(page, "[data-who-sees] input[type=checkbox]");
  report(`${tag}: Who sees them: Eli asked, Fern directly, Gus through the pod, banded`,
    box && ask === 1 && direct === 1 && viaPod === 1 && bands.join() === "direct,pods" && boxes === 0,
    `box ${box}, ask ${ask}, direct ${direct}, pod ${viaPod}, bands ${bands.join()}, checkboxes ${boxes}`);
  report(`${tag}: the count line names the split`, countLine === `2 friends see your spares: 1 directly, 1 through ${PROBE_POD_D}.`, `line ${JSON.stringify(countLine)}`);
  const podLine = await page.locator(rowAt("pods", GUS)).innerText().catch(() => "");
  report(`${tag}: Gus's row names the pod`, podLine.includes(PROBE_POD_D), `row ${JSON.stringify(podLine.replace(/\s+/g, " "))}`);
  if (direct === 1) {
    await press(page, touch, page.locator(rowAt("direct", FERN)));
    const landed = await page.waitForURL((u) => u.pathname === `/friends/${FERN}`, { timeout: 15_000 }).then(() => true, () => false);
    report(`${tag}: pressing Fern's row opens Fern's page`, landed, `url ${page.url()}`);
  }
  const over = await wide(page);
  report(`${tag}: D, nothing wider than the page`, over <= 0, `overflow ${over}px`);

  // Nobody: no share, no pod, no open ask.
  // What it takes away is snapshotted first and put back exactly after, so the fixture leaves this step as it came.
  await q`delete from pods where owner_user_id = ${reader} and name = ${PROBE_POD_D}`;
  const shares = await q`delete from friend_spare_shares where user_id = ${reader} returning friend_user_id, created_at`;
  const closed = await q`update spare_share_asks set closed_at = now() where sharer_user_id = ${reader} and closed_at is null returning ask_id`;
  try {
    const others = await q`select count(*)::int as n from pod_spare_shares where user_id = ${reader}`;
    await visit(page, `${BASE}/settings`);
    const none = await shown(page, "[data-who-sees-none] a[href='/friends']");
    const rows = await count(page, "[data-who-sees-row]");
    const noCount = await count(page, "[data-who-sees-count]");
    report(`${tag}: Nobody: the empty box with its Friends link, no rows, no count`, none && rows === 0 && noCount === 0,
      `box ${none}, rows ${rows}, count ${noCount}, other pod shares ${others[0].n}`);
  } finally {
    for (const s of shares) {
      await q`insert into friend_spare_shares (user_id, friend_user_id, created_at) values (${reader}, ${s.friend_user_id}, ${s.created_at}) on conflict do nothing`;
    }
    for (const a of closed) await q`update spare_share_asks set closed_at = null where ask_id = ${a.ask_id}`;
  }
  await cleanD(reader);
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const size of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
    const page = await context.newPage();
    const tag = `@${size.width}`;
    try {
      await signIn(page);
      await run(page, size.touch, tag);
      await runC(page, size.touch, tag, await readerId());
      await runD(page, size.touch, tag, await readerId());
    } catch (error) {
      console.error(`${tag}:`, error.message);
      failures += 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
