// probe:press-group-f — group F of the optimistic presses, in a real browser at 1300 and 390 wide.
//
// WHAT IT PROVES, per width, on a throwaway deck of the signed-in account:
//  - FITS ADD: pressing Add on a Find a deck row draws the row's Added stamp within two frames, with the Server Action held
//    2s on the wire and the deck still empty; a second row's Add is not disabled by the first. A refused add (the answer
//    lost) stamps, then rolls back to its Add button and says "We couldn't add that."
//  - OVERFLOW TICKS: the deck tile's Hidden from friends press leaves the box ticked on reopen within two frames while the
//    write is held (the deck row is untouched), and a refused press puts the box back and shows the toast. Skipped with a
//    loud FAIL when the friend switch is off for the account (the row is not drawn).
//
// The fixture is one deck row owned by the account (cascade-deleted in a `finally`) and one owned colorless card.
// Refuses staging and production by `neon.branch_id`. Point it at `local-dev`.
//
//   pnpm dev -p 3641      PROBE_BASE=http://localhost:3641 pnpm probe:press-group-f
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const sql = neon(process.env.PROBE_DATABASE_URL ?? DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (!branch || branch === PRODUCTION || branch === STAGING) throw new Error(`refusing branch ${branch ?? "(unknown)"}`);

const WIDTHS = [{ width: 1300, height: 900 }, { width: 390, height: 844 }];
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
  return page.evaluate(() => window.Clerk.user?.id ?? null);
}
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));

let deckIds = [];
let cardName = null;
let cardOracle = null;
const held = async (oracle) => (await sql`select 1 from deck_cards where deck_id = any(${deckIds}) and oracle_id = ${oracle}`).length;

async function hold(page, state) {
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) {
      if (state.hold) await new Promise((r) => setTimeout(r, state.hold));
      if (state.refuse) return route.abort();
    }
    return route.continue();
  });
}

async function openPicker(page) {
  await page.goto(`${BASE}/collection?view=grid&q=${encodeURIComponent(cardName)}`, { waitUntil: "networkidle" });
  const tile = page.locator('button:has(div[style*="aspect-ratio"]):visible').first();
  await tile.click();
  const door = page.getByRole("button", { name: `Find a deck for ${cardName}` }).first();
  // On a phone the sheet opens at its teaser: "All details" expands it to the door.
  if (!(await door.isVisible().catch(() => false))) await page.getByRole("button", { name: /^all details/i }).first().click({ timeout: 10_000 }).catch(() => {});
  await door.waitFor({ state: "visible", timeout: 15_000 });
  await door.click();
  await page.getByTestId("fits-row").first().waitFor({ timeout: 15_000 });
}

async function fitsLeg(browser, size) {
  const tag = `@${size.width} fits`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await sql`delete from deck_cards where deck_id = any(${deckIds}) and oracle_id = ${cardOracle}`;
    const state = { hold: 0, refuse: false };
    await openPicker(page);
    await hold(page, state);
    const addOne = () => page.getByRole("button", { name: /^Add .* to the probe · press group f draft/ });
    const addTwo = () => page.getByRole("button", { name: /^Add .* to the probe · press group f two draft/ });
    const stamp = (name) => page.getByTestId("fits-row").filter({ hasText: name }).filter({ hasText: "in the draft" });
    // REFUSED: stamps at once, then rolls back to its Add and says why.
    state.hold = 1500;
    state.refuse = true;
    await addOne().click();
    await frames(page);
    const stampedRefused = await stamp("press group f").count();
    const said = await page.getByText("We couldn’t add that. The deck is unchanged.").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    const back = await addOne().count();
    report(`${tag}: a refused Add stamps at the press, then rolls back and says why`, stampedRefused >= 1 && said && back === 1 && (await held(cardOracle)) === 0, `stamped ${stampedRefused}, said ${said}, adds after ${back}, held ${await held(cardOracle)}`);
    state.refuse = false;
    // OPTIMISTIC: stamped within two frames, nothing in the deck yet, a second Add not disabled.
    state.hold = 2000;
    await addOne().click();
    await frames(page);
    const stamped = await stamp("press group f").count();
    const early = await held(cardOracle);
    const secondEnabled = await addTwo().isEnabled();
    report(`${tag}: the press stamps the row at once, before the server has answered`, stamped >= 1 && early === 0, `stamped ${stamped}, deck rows ${early}`);
    report(`${tag}: a second row's Add is not disabled by the first`, secondEnabled, `enabled ${secondEnabled}`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/press-group-f-fits-${size.width}.png` });
    await page.waitForTimeout(3500);
    state.hold = 0;
    for (let i = 0; i < 20 && (await held(cardOracle)) === 0; i += 1) await page.waitForTimeout(500);
    report(`${tag}: the add lands once the answer comes`, (await held(cardOracle)) >= 1, `held ${await held(cardOracle)}`);
  } finally {
    await context.close();
  }
}

async function tickLeg(browser, size) {
  const tag = `@${size.width} ticks`;
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  try {
    await signIn(page);
    await sql`update decks set hidden_from_friends = false where id = any(${deckIds})`;
    // A draft deck is locked by the default unfinished rule (the row is a why block): a deck that starts hidden shows the box, ticked.
    await sql`update decks set hidden_from_friends = true where id = any(${deckIds})`;
    await page.goto(`${BASE}/decks`, { waitUntil: "networkidle" });
    const state = { hold: 0, refuse: false };
    await hold(page, state);
    const trigger = page.getByRole("button", { name: "Actions for probe · press group f" }).first();
    const row = () => page.getByRole("checkbox", { name: "Hidden from friends" });
    // The menu closes at the press and on Escape: open it only when the row is not already on screen.
    const open = async () => {
      await page.waitForTimeout(400);
      if ((await row().count()) === 0) await trigger.click();
      await row().waitFor({ timeout: 8000 });
    };
    await trigger.click();
    if ((await row().count()) === 0) { report(`${tag}: the Hidden from friends row is drawn`, false, "the deck should start hidden so the box is drawn"); return; }
    // REFUSED
    state.hold = 1500;
    state.refuse = true;
    await row().click();
    await frames(page);
    await trigger.click();
    const tickedRefused = (await row().getAttribute("aria-checked")) === "false";
    await page.keyboard.press("Escape");
    const said = await page.getByText("We couldn’t change that. Your deck is unchanged.").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    await page.waitForTimeout(500);
    if ((await row().count()) === 0) await trigger.click();
    await row().waitFor({ timeout: 5000 }).catch(() => {});
    const rolled = (await row().getAttribute("aria-checked")) === "true";
    report(`${tag}: a refused press ticks at once, then rolls back and says why`, tickedRefused && said && rolled, `ticked ${tickedRefused}, said ${said}, rolled ${rolled}`);
    await page.keyboard.press("Escape");
    state.refuse = false;
    // OPTIMISTIC
    state.hold = 2000;
    await open();
    await row().click();
    await frames(page);
    await open();
    const ticked = (await row().getAttribute("aria-checked")) === "false";
    const [{ hidden }] = await sql`select hidden_from_friends as hidden from decks where id = any(${deckIds}) limit 1`;
    report(`${tag}: the box clears at once, before the server has answered`, ticked && hidden === true, `ticked ${ticked}, stored ${hidden}`);
    if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/press-group-f-ticks-${size.width}.png` });
    await page.waitForTimeout(3500);
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  const setup = await (await browser.newContext()).newPage();
  const userId = await signIn(setup);
  const [owned] = await sql`
    select c.oracle_id, c.name from collection_items ci join cards c on c.oracle_id = ci.oracle_id
     where ci.user_id = ${userId} and c.commander_legal and cardinality(c.color_identity) = 0
       and c.type_line not like '%Land%' and c.name not like '%//%' and c.image_uri is not null
     order by c.name limit 1`;
  if (!owned) throw new Error("the account owns no colorless card to press");
  cardName = owned.name;
  cardOracle = owned.oracle_id;
  const [lead] = await sql`select oracle_id from cards where type_line like 'Legendary Creature%' and image_uri is not null order by oracle_id limit 1`;
  const [one] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${"probe · press group f"}, ${lead.oracle_id}) returning id`;
  const [two] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${"probe · press group f two"}, ${lead.oracle_id}) returning id`;
  deckIds = [one.id, two.id];
  for (const size of WIDTHS) {
    await fitsLeg(browser, size);
    await tickLeg(browser, size);
  }
} catch (error) {
  console.error(error);
  failures += 1;
} finally {
  if (deckIds.length) {
    try { await sql`delete from decks where id = any(${deckIds})`; } catch (error) { report("cleanup: decks", false, String(error?.message ?? error)); }
  }
  await browser.close();
}
console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
