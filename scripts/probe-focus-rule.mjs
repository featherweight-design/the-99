// The focus rule (docs/agents/focus-rule.md): a held pointer press draws no ring; keyboard focus rings what is DRAWN, never the hit area.
// Surfaces: a quick-filter chip (the pill), a precon tile (the tile edge, not the name), card details' deck-name link (the words),
// the feed's Show all / Clear all text buttons (the words), the feed ✕ (a 32px square on the glyph), the Commanders hide (the glyph's square),
// and, when the audit account has the data, a friend's Spares tile and a Combos sheet row. A surface with no data is reported "skipped", never ok.
// Makes no writes. Run by hand against a dev server serving this worktree:
//   PROBE_BASE=http://localhost:3187 node scripts/probe-focus-rule.mjs
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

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
          if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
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

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

/** Outline of an element: drawn or not, with its width. */
const outlineOf = (loc) =>
  loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    const drawn = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
    const r = el.getBoundingClientRect();
    return { drawn, h: Math.round(r.height), w: Math.round(r.width), text: `${cs.outlineStyle} ${cs.outlineWidth} off ${cs.outlineOffset}` };
  });

async function holdPress(page, target) {
  const box = await target.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
}
async function release(page) {
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await page.waitForTimeout(250);
}
async function keyboardFocus(page, target) {
  await target.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
}

/** surface: { name, open(page) -> target locator|null, ringed(target) -> locator that carries the keyboard ring, hug(max px) } */
async function check(page, tag, s) {
  const target = await s.open(page);
  if (!target && s.optional) return void console.log(` skip  ${tag} · ${s.name}: ${s.optional}`);
  if (!target) return report(`${tag} · ${s.name}: found on the page`, false, "nothing to measure");
  const ringed = s.ringed(target);
  const before = page.url();
  await holdPress(page, target);
  const heldRing = await outlineOf(ringed);
  const heldTarget = await outlineOf(target);
  if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/focus-${s.key}-held-${tag}.png` });
  await release(page);
  if (page.url() !== before) await page.goBack().catch(() => null);
  report(`${tag} · ${s.name}: a held pointer press draws no ring`, !heldRing.drawn && !heldTarget.drawn, `ring host ${heldRing.text}, control ${heldTarget.text}`);
  await s.reset?.(page);
  const t2 = await s.open(page);
  await keyboardFocus(page, t2);
  const kb = await outlineOf(s.ringed(t2));
  if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/focus-${s.key}-keyboard-${tag}.png` });
  const offsetOk = !s.offset || kb.text.endsWith(`off ${s.offset(tag)}`);
  report(`${tag} · ${s.name}: keyboard focus rings what is drawn (${s.drawnWhat})`, kb.drawn && kb.h <= s.maxH && offsetOk, `${kb.text}, ring host ${kb.w}x${kb.h} (max ${s.maxH} tall)`);
}

const SURFACES = {
  chip: {
    key: "chip", name: "quick-filter chip", drawnWhat: "the pill", maxH: 30, route: "/collection?view=rows",
    open: async (page) => {
      const c = page.locator("[data-quick-chip]:visible").first();
      return (await c.count()) > 0 ? c : null;
    },
    // The ring is the pill's (the chip's first child span).
    ringed: (t) => t.locator("span").first(),
  },
  precon: {
    key: "precon", name: "precon tile", drawnWhat: "the tile edge, not the name", maxH: 400, route: "/decks/precons",
    open: async (page) => {
      const a = page.locator("a[data-tile-press]:visible").first();
      return (await a.count()) > 0 ? a : null;
    },
    ringed: (t) => t.locator("xpath=ancestor::li[1]"),
  },
};

const textButton = (selector) => ({
  open: async (page) => {
    const b = page.locator(selector).first();
    return (await b.count()) > 0 && (await b.isVisible()) ? b : null;
  },
  // The ring is the words' span (the button's first child).
  ringed: (t) => t.locator("span").first(),
});

const HOME = {
  feedx: {
    key: "feedx", name: "feed ✕", drawnWhat: "a 32px square on the glyph", maxH: 44, route: "/",
    offset: (tag) => (tag === "390" ? "-6px" : "0px"),
    optional: "no dismissable feed item on the audit account",
    open: async (page) => {
      const b = page.locator("[data-feed-dismiss]:visible").first();
      return (await b.count()) > 0 ? b : null;
    },
    ringed: (t) => t,
  },
  showall: {
    key: "showall", name: "feed Show all", drawnWhat: "the words, not the 44px button", maxH: 24, route: "/",
    optional: "no Show all on the audit account's feed",
    ...textButton("[data-feed-footer] button:has(> span)"),
  },
  clearall: {
    key: "clearall", name: "feed Clear all", drawnWhat: "the words, not the 44px button", maxH: 24, route: "/",
    optional: "no Clear all on the audit account's feed",
    ...textButton("[data-clear-all]"),
  },
};

const COMMANDER_HIDE = {
  key: "hide", name: "Commanders hide", drawnWhat: "a 32px square on the glyph", maxH: 20, route: "/commanders",
  offset: () => "8px",
  optional: "no hideable commander row on the audit account",
  open: async (page) => {
    const b = page.locator("[data-hide-glyph]:visible").first();
    return (await b.count()) > 0 ? b : null;
  },
  // The ring is drawn on the icon (the button's svg), 8px off a 16px glyph.
  ringed: (t) => t.locator("svg").first(),
};

/** A friend's Spares tile: the first friend with a spare. Skipped when the audit account has none. */
async function friendSpares(page, tag) {
  await page.goto(`${BASE}/friends`, { waitUntil: "networkidle" });
  const hrefs = await page.locator('a[href^="/friends/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))].slice(0, 6));
  for (const href of hrefs) {
    await page.goto(`${BASE}${href}?tab=spares`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1_200);
    const spareTile = page.locator('[data-testid="spare-tile"] button:visible, [data-testid="spare-tile-press"]:visible').first();
    if ((await spareTile.count()) === 0) continue;
    return check(page, tag, {
      key: "spares", name: "friend Spares tile", drawnWhat: "the tile", maxH: 400,
      open: async () => page.locator('[data-testid="spare-tile"] button:visible, [data-testid="spare-tile-press"]:visible').first(),
      ringed: (t) => t,
    });
  }
  console.log(` skip  ${tag} · friend Spares tile: no friend with spares on the audit account`);
}

/** A Combos sheet row: the first of the account's decks whose page offers the one-piece-away segment. */
async function combosRow(page, tag) {
  await page.goto(`${BASE}/decks`, { waitUntil: "networkidle" });
  const hrefs = await page.locator('a[href^="/decks/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")))].filter((h) => /^\/decks\/[^/?]+$/.test(h)).slice(0, 8));
  for (const href of hrefs) {
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1_500);
    const segment = page.getByRole("button", { name: /one piece away/ }).first();
    if (!(await segment.isVisible().catch(() => false))) continue;
    await segment.click();
    await page.waitForTimeout(900);
    if ((await page.locator("[data-combo-row] [data-combo-press]:visible").count()) === 0) continue;
    return check(page, tag, {
      key: "comborow", name: "Combos sheet row", drawnWhat: "the row", maxH: 200,
      // The held press's release can land on the row and open its detail, which hides the list: open the sheet fresh.
      reset: async () => {
        if ((await page.locator("[data-combo-row] [data-combo-press]:visible").count()) > 0) return;
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        if (!(await segment.isVisible().catch(() => false))) return;
        await segment.click();
        await page.waitForTimeout(900);
      },
      open: async () => page.locator("[data-combo-row] [data-combo-press]:visible").first(),
      ringed: (t) => t.locator("xpath=ancestor::*[@data-combo-row][1]"),
    });
  }
  console.log(` skip  ${tag} · Combos sheet row: no deck with a combo one piece away on the audit account`);
}

async function deckLink(page, tag) {
  const triggers = onPage(page, 'button[aria-label*="cop"]:visible');
  const count = Math.min(await triggers.count(), 60);
  for (let i = 0; i < count; i++) {
    if (!(await triggers.nth(i).click({ timeout: 3_000 }).then(() => true, () => false))) continue;
    await page.waitForTimeout(1_500);
    if ((await page.locator('[data-testid="combo-partners-block"]').count()) === 0) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(700);
      continue;
    }
    const all = page.getByRole("button", { name: "All details" }).first();
    if (await all.isVisible().catch(() => false)) { await all.click(); await page.waitForTimeout(900); }
    const toggle = page.locator('[data-testid="combo-partners-block"] button[aria-expanded]:visible').first();
    if ((await toggle.count()) > 0 && (await toggle.getAttribute("aria-expanded")) === "false") { await toggle.click(); await page.waitForTimeout(600); }
    const link = page.locator('[data-testid="combo-partners-block"] [data-where-line] a[href^="/decks/"]:visible').first();
    if ((await link.count()) > 0) {
      await check(page, tag, {
        key: "decklink", name: "card details deck-name link", drawnWhat: "the words, not the 44px hit", maxH: 24,
        open: async () => page.locator('[data-testid="combo-partners-block"] [data-where-line] a[href^="/decks/"]:visible').first(),
        ringed: (t) => t,
      });
      return;
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
  }
  report(`${tag} · card details deck-name link: a card whose combo partner sits in another deck`, false, "none of the first cards had one");
}

async function run(width, height) {
  const tag = String(width < 768 ? 390 : 1300);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height } });
  const signer = await context.newPage();
  try {
    await signIn(signer);
    const page = await context.newPage();
    await signer.close();
    for (const s of Object.values(SURFACES)) {
      await page.goto(`${BASE}${s.route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(2_000);
      await check(page, tag, s);
    }
    for (const s of [...Object.values(HOME), COMMANDER_HIDE]) {
      await page.goto(`${BASE}${s.route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(2_000);
      await check(page, tag, s);
    }
    await friendSpares(page, tag);
    await combosRow(page, tag);
    await page.goto(`${BASE}/collection?view=rows`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2_500);
    await deckLink(page, tag);
  } finally {
    await browser.close();
  }
}

await clerkSetup();
await run(390, 844);
if (!process.env.PROBE_PHONE_ONLY) await run(1300, 900);
if (failures > 0) {
  console.log(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("\nall ok");
