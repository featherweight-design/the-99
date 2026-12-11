// The focus rule (docs/agents/focus-rule.md): a held pointer press draws no ring; keyboard focus rings what is DRAWN, never the hit area.
// Surfaces: a quick-filter chip (the pill), a precon tile (the tile edge, not the name), card details' deck-name link (the words).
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
  const t2 = await s.open(page);
  await keyboardFocus(page, t2);
  const kb = await outlineOf(s.ringed(t2));
  if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/focus-${s.key}-keyboard-${tag}.png` });
  report(`${tag} · ${s.name}: keyboard focus rings what is drawn (${s.drawnWhat})`, kb.drawn && kb.h <= s.maxH, `${kb.text}, ring host ${kb.w}x${kb.h} (max ${s.maxH} tall)`);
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
