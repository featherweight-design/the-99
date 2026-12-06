// probe:notes-pending — Add note and Edit note are Waits presses: the pressed button draws the busy edge within one frame
// and keeps its label, the field stays editable, and a refusal draws one line right under the field (Hugh, 2026-12-05:
// the app must always respond to a press).
//
// WHAT IT PROVES, per width (1300x900 and 390x844), on a deck of the probe's own, with every Server Action POST HELD:
//  - ADD, held 2 s: within two animation frames of the press `[data-busy-edge]` is inside the Add button, the button reads
//    `aria-busy=true`, is not disabled, keeps its label `Add`, and no ancestor or the button dims below opacity 1; the field
//    is still enabled and editable; a second press and Enter send nothing (one held POST); released, the field clears.
//  - ADD, typed while waiting: words added while the reply was out stay in the field when it lands (clear only if unchanged).
//  - ADD, refused (the POST aborted, so the action throws): the Add button stops its edge, the words stay, ONE `role=alert`
//    line reads the refusal copy, sits under the field (below its bottom edge, inside the field's column), and no toast draws.
//  - EDIT, held 2 s: the same busy-edge reads on Save, the edit field is editable and Cancel stays enabled; a word typed while
//    waiting keeps the field open on the answer; with nothing typed the field closes on the answer.
//  - EDIT, refused: the line draws under the edit field, the words stay and the field stays open.
//
// WRITES: its own deck (three catalog cards) and its notes, all deleted in a `finally`, plus the account's About-seen columns
// (captured and restored). Refuses staging, production and an unknown branch by `neon.branch_id`. Run it against a scratch
// branch, never a shared database.
//
//   PROBE_BASE=http://localhost:<port> pnpm probe:notes-pending      PROBE_SHOTS=<dir> photographs each wait.
//
// MUTATION: restore `disabled={pending}` on the textarea and the Pending label, or drop `<BusyEdge busy={pending} />` from
// note-field.tsx: every busy-edge and editable check fails.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { captureAboutSeen, markEveryEntrySeen, restoreAboutSeen } from "./lib/about-clear.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
const sql = neon(DATABASE_URL);
const PRODUCTION = "br-noisy-violet-a6vw4ess";
const STAGING = "br-polished-pond-a6e63y0b";
const REFUSED_ADD = "We couldn’t add that note. Try again.";
const REFUSED_EDIT = "We couldn’t save that. Your note is unchanged.";

let failures = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? `: ${detail}` : ""}`);
  if (!ok) failures += 1;
};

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
  return page.evaluate(() => window.Clerk.user.id);
}

/** Hold every Server Action POST until `release`, or abort them (a thrown action) on `fail`. Counts what it held. */
async function holdActions(page) {
  const held = [];
  let mode = "hold";
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || !req.headers()["next-action"] || mode === "pass") return route.fallback();
    held.push(route);
  });
  return {
    count: () => held.length,
    /** The press has reached the network and is held (a release or abort before that would let it through). */
    async sent() { for (let i = 0; i < 100 && held.length === 0; i += 1) await page.waitForTimeout(50); },
    async release() { mode = "pass"; for (const r of held.splice(0)) await r.fallback(); await page.unroute("**/*"); },
    async fail() { mode = "pass"; for (const r of held.splice(0)) await r.abort("failed"); await page.unroute("**/*"); },
  };
}

/** Two animation frames: "within one frame of the press", read while the held request is still out. */
const frame = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

/** What the pressed button reads while the answer is out: the edge, aria-busy, enabled, label, and the lowest opacity up its chain. */
const buttonState = (button) => button.evaluate((el) => {
  let lowest = 1;
  for (let n = el; n && n !== document.body; n = n.parentElement) lowest = Math.min(lowest, Number(getComputedStyle(n).opacity));
  return {
    edge: el.querySelector("[data-busy-edge]") !== null,
    busy: el.getAttribute("aria-busy"),
    disabled: el.disabled,
    label: (el.textContent ?? "").trim(),
    lowest,
  };
});

let deckId = null;
let verified = false;
let aboutCapture = null;
let userId = null;

async function leg(browser, size) {
  const tag = String(size.width);
  const context = await browser.newContext({ viewport: size, hasTouch: size.width < 600 });
  const page = await context.newPage();
  const shot = (name) => (process.env.PROBE_SHOTS ? page.screenshot({ path: `${process.env.PROBE_SHOTS}/notes-pending-${tag}-${name}.png` }) : null);
  try {
    await signIn(page);
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    const segment = onPage(page, "button").filter({ hasText: /^Notes/ }).first();
    await segment.waitFor({ timeout: 30_000 });
    await segment.click();
    const panel = onPage(page, 'section[aria-label="Notes"]');
    const field = panel.getByRole("combobox", { name: "Add a note" });
    await field.waitFor();
    const add = panel.getByRole("button", { name: "Add", exact: true });
    const alerts = () => panel.locator("[role=alert]").allTextContents();

    // ADD, held 2 s: the press is answered inside a frame, the field stays live, a second press and Enter send nothing.
    let gate = await holdActions(page);
    await field.fill("probe wait one");
    await add.click();
    await frame(page);
    let s = await buttonState(add);
    check(`${tag} add held: busy edge, aria-busy, enabled, label kept, nothing dimmed within a frame`,
      s.edge && s.busy === "true" && !s.disabled && s.label === "Add" && s.lowest === 1, JSON.stringify(s));
    await shot("add-held");
    check(`${tag} add held: the field is still enabled`, await field.isEnabled());
    await add.click({ force: true });
    await field.press("Enter");
    await page.waitForTimeout(300);
    check(`${tag} add held: a second press and Enter send nothing`, gate.count() === 1, `held POSTs ${gate.count()}`);
    await page.waitForTimeout(1600);
    await gate.release();
    await page.waitForFunction(() => document.querySelector('section[aria-label="Notes"] [role="combobox"]')?.value === "", null, { timeout: 15_000 }).catch(() => {});
    check(`${tag} add held: released, the field clears (nothing typed meanwhile)`, (await field.inputValue()) === "", `value "${await field.inputValue()}"`);
    s = await buttonState(add);
    check(`${tag} add held: released, the edge is gone`, !s.edge && s.busy === null, JSON.stringify(s));

    // ADD, words typed while waiting stay.
    gate = await holdActions(page);
    await field.fill("probe wait two");
    await add.click();
    await frame(page);
    await field.pressSequentially(" and more");
    await gate.sent();
    await gate.release();
    await page.waitForTimeout(2500);
    check(`${tag} add typed meanwhile: the new words stay when the answer lands`, (await field.inputValue()) === "probe wait two and more", `value "${await field.inputValue()}"`);

    // ADD, refused (the action throws): one line under the field, the words kept, no toast.
    gate = await holdActions(page);
    await add.click();
    await frame(page);
    await gate.sent();
    await gate.fail();
    await page.waitForTimeout(1500);
    const lines = await alerts();
    const place = await page.evaluate(() => {
      const input = document.querySelector('section[aria-label="Notes"] [role="combobox"]');
      const line = document.querySelector('section[aria-label="Notes"] [role=alert]');
      if (!input || !line) return null;
      const a = input.getBoundingClientRect();
      const b = line.getBoundingClientRect();
      return { under: b.top >= a.bottom - 1, inside: b.left >= a.left - 1 && b.left < a.right, inPanel: true };
    });
    check(`${tag} add refused: one line, the refusal copy`, lines.length === 1 && lines[0].trim() === REFUSED_ADD, JSON.stringify(lines));
    check(`${tag} add refused: the line sits under the field, in its column`, !!place && place.under && place.inside, JSON.stringify(place));
    check(`${tag} add refused: the words stay`, (await field.inputValue()) === "probe wait two and more", `value "${await field.inputValue()}"`);
    check(`${tag} add refused: the edge stopped`, !(await buttonState(add)).edge);
    await shot("add-refused");

    // EDIT: seed a note of its own, reload so the panel draws it.
    await sql`insert into deck_notes (deck_id, user_id, body) values (${deckId}::uuid, ${userId}, ${"probe note to edit"})`;
    await page.goto(`${BASE}/decks/${deckId}`, { waitUntil: "domcontentloaded" });
    await segment.waitFor({ timeout: 30_000 });
    await segment.click();
    const row = panel.getByRole("listitem").filter({ hasText: "probe note to edit" });
    const open = async () => {
      if (size.width < 1000) {
        await row.getByRole("button", { name: "More for this note" }).click();
        await panel.getByRole("button", { name: "Edit", exact: true }).click();
      } else {
        await row.getByRole("button", { name: "Edit this note" }).click();
      }
      const field = panel.getByRole("combobox", { name: "Edit this note" });
      await field.waitFor();
      return field;
    };
    const edit = await open();
    const save = panel.getByRole("button", { name: "Save", exact: true });
    const cancel = panel.getByRole("button", { name: "Cancel", exact: true });

    gate = await holdActions(page);
    await edit.pressSequentially(" +one");
    await save.click();
    await frame(page);
    s = await buttonState(save);
    check(`${tag} edit held: busy edge, aria-busy, enabled, label kept, nothing dimmed within a frame`,
      s.edge && s.busy === "true" && !s.disabled && s.label === "Save" && s.lowest === 1, JSON.stringify(s));
    check(`${tag} edit held: the field and Cancel stay live`, (await edit.isEnabled()) && (await cancel.isEnabled()));
    await shot("edit-held");
    await edit.pressSequentially(" +two");
    await page.waitForTimeout(1500);
    await gate.release();
    await page.waitForTimeout(2500);
    check(`${tag} edit typed meanwhile: the field stays open with the new words`,
      (await edit.count()) === 1 && (await edit.inputValue()).includes("+one +two"), `count ${await edit.count()} value "${await edit.inputValue().catch(() => "?")}"`);

    gate = await holdActions(page);
    await save.click();
    await frame(page);
    await gate.sent();
    await gate.fail();
    await page.waitForTimeout(1500);
    const editLines = await alerts();
    check(`${tag} edit refused: one line, the refusal copy`, editLines.length === 1 && editLines[0].trim() === REFUSED_EDIT, JSON.stringify(editLines));
    check(`${tag} edit refused: the field stays open with its words`, (await edit.count()) === 1 && (await edit.inputValue()).includes("+one +two"), `value "${await edit.inputValue().catch(() => "?")}"`);
    await shot("edit-refused");

    gate = await holdActions(page);
    await save.click();
    await frame(page);
    await page.waitForTimeout(1800);
    await gate.release();
    await page.waitForTimeout(2500);
    check(`${tag} edit held, nothing typed meanwhile: the field closes on the answer`, (await panel.getByRole("combobox", { name: "Edit this note" }).count()) === 0);
  } finally {
    await context.close();
  }
}

async function main() {
  const branch = (await sql`select current_setting('neon.branch_id', true) as id`)[0].id;
  if (!branch || branch === PRODUCTION || branch === STAGING || process.env.VERCEL_ENV === "production") {
    throw new Error(`refusing to write notes to ${branch ?? "(unknown)"}: point DATABASE_URL at a scratch branch`);
  }
  verified = true;
  console.log(`branch ${branch}`);
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    const probe = await browser.newContext();
    const page = await probe.newPage();
    userId = await signIn(page);
    aboutCapture = await captureAboutSeen(userId);
    await markEveryEntrySeen(userId);
    await probe.close();
    const [lead] = await sql`select oracle_id from cards where type_line ~ 'Legendary Creature' and commander_legal order by oracle_id limit 1`;
    const pool = await sql`select oracle_id from cards where commander_legal and layout = 'normal' and type_line !~ '(Land|Token|Basic)' and oracle_id <> ${lead.oracle_id}::uuid order by oracle_id limit 3`;
    if (pool.length < 3) throw new Error("catalog is too small, seed it first");
    const [made] = await sql`insert into decks (user_id, name, commander_oracle_id) values (${userId}, ${`probe notes pending ${Date.now()}`}, ${lead.oracle_id}::uuid) returning id`;
    deckId = made.id;
    for (const c of pool) await sql`insert into deck_cards (deck_id, oracle_id, quantity) values (${deckId}::uuid, ${c.oracle_id}::uuid, 1)`;
    await leg(browser, { width: 1300, height: 900 });
    await sql`delete from deck_notes where deck_id = ${deckId}::uuid`;
    await leg(browser, { width: 390, height: 844 });
  } finally {
    await browser.close();
  }
}

main()
  .catch((error) => {
    failures += 1;
    console.error(error);
  })
  .finally(async () => {
    try {
      if (verified && deckId) await sql`delete from decks where id = ${deckId}::uuid`;
      if (aboutCapture) await restoreAboutSeen(aboutCapture);
    } catch (error) {
      failures += 1;
      console.error("cleanup failed", error);
    }
    console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
