// probe:collection-refresh-p2 — collection refresh part 2 (design/design_handoff_the99_collection_refresh, boards
// P2-Notices, P2-Credits, P2-DeckImport), measured in a real browser at 390x844 and 1300x900.
//
// What the unit tests cannot see: the computed sizes the boards draw.
//   - /offline and /unsubscribe: the 404's centered notice. Diamond rule over the kicker, title 21 (24 from md), body
//     13.5 (15 from md), the kicker in the accent at 0.06em, the button 24px under the body, a 16px gutter.
//   - /credits: title 22 (28 from md); Get more credits and Your plan take Home's ◆ head; Purchase history is a deck
//     box named by its own band, with the refunds line inside it, rows inset 16 from md.
//   - /decks/import: title 22 (28 from md), 16px phone gutter, footnote labels at 0.06em.
// Rule 0's table titles and the error notice's diamond are pinned by unit tests: neither surface is reachable from a
// fixture without a live table or a thrown render.
//
// READ-ONLY: it signs in and loads pages. /unsubscribe is loaded without a token, which reads as a broken link and
// deletes nothing.
//
//   PROBE_BASE=http://localhost:3158 pnpm probe:collection-refresh-p2
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}
const CLERK_KEY = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
if (!CLERK_KEY.startsWith("pk_test_")) throw new Error("refusing: not a Clerk development instance");

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];

let failures = 0;
let passes = 0;
function check(width, label, ok, detail = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
}
const near = (a, b) => Math.abs(a - b) < 0.6;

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
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor?.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [EMAIL, PASSWORD],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

/** The notice pages: the <main> that holds the h1, measured as drawn. */
async function notice(page, w, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  const h1 = page.locator("main:has(> h1) > h1").first();
  await h1.waitFor({ timeout: 30_000 });
  const m = await h1.evaluate((h) => {
    const main = h.parentElement;
    const cs = (n) => getComputedStyle(n);
    const kicker = h.previousElementSibling;
    const rule = kicker?.previousElementSibling;
    const body = h.nextElementSibling;
    const action = body?.nextElementSibling;
    const accent = (() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--accent-text)";
      main.appendChild(probe);
      const c = cs(probe).color;
      probe.remove();
      return c;
    })();
    return {
      title: parseFloat(cs(h).fontSize),
      body: parseFloat(cs(body).fontSize),
      align: cs(main).textAlign,
      gutter: parseFloat(cs(main).paddingLeft),
      ruleDiamonds: rule ? rule.querySelectorAll(":scope > span").length : 0,
      ruleHidden: rule?.getAttribute("aria-hidden") === "true",
      kickerTracking: parseFloat(cs(kicker).letterSpacing) / parseFloat(cs(kicker).fontSize),
      kickerAccent: cs(kicker).color === accent,
      actionGap: action.getBoundingClientRect().top - body.getBoundingClientRect().bottom,
    };
  });
  const tag = path.split("?")[0];
  check(w.name, `${tag}: diamond rule over the kicker`, m.ruleDiamonds === 3 && m.ruleHidden, `diamonds ${m.ruleDiamonds}`);
  check(w.name, `${tag}: centered`, m.align === "center", m.align);
  check(w.name, `${tag}: title ${w.phone ? 21 : 24}px`, near(m.title, w.phone ? 21 : 24), `${m.title}`);
  check(w.name, `${tag}: body ${w.phone ? 13.5 : 15}px`, near(m.body, w.phone ? 13.5 : 15), `${m.body}`);
  check(w.name, `${tag}: kicker at 0.06em in the accent`, Math.abs(m.kickerTracking - 0.06) < 0.005 && m.kickerAccent, `${m.kickerTracking.toFixed(3)}em`);
  check(w.name, `${tag}: button 24px under the body`, near(m.actionGap, 24), `${m.actionGap}`);
  check(w.name, `${tag}: 16px gutter`, near(m.gutter, 16), `${m.gutter}`);
}

async function credits(page, w) {
  await page.goto(`${BASE}/credits`, { waitUntil: "domcontentloaded" });
  await page.locator("#credits-history").waitFor({ timeout: 30_000 });
  const m = await page.evaluate(() => {
    const cs = (n) => getComputedStyle(n);
    const h1 = document.querySelector("main h1");
    const band = document.getElementById("credits-history");
    const box = document.querySelector("[aria-labelledby='credits-history']");
    const row = box?.querySelector("ul > li");
    const refunds = [...(box?.querySelectorAll("p") ?? [])].find((p) => p.querySelector("a"));
    const heads = ["credits-offers", "credits-plan"].map((id) => document.getElementById(id)).filter(Boolean);
    return {
      title: parseFloat(cs(h1).fontSize),
      boxNamed: !!box && box.contains(band),
      // A deck box draws its own frame; the bare section it replaced drew none.
      boxFramed: !!box && parseFloat(cs(box).borderTopWidth) >= 1,
      rowInset: row ? parseFloat(cs(row).paddingLeft) : null,
      refundsInBox: !!refunds,
      heads: heads.length,
      headsDiamond: heads.every((h) => {
        const d = h.querySelector(":scope > span[aria-hidden='true']");
        return !!d && (cs(d).rotate === "45deg" || cs(d).transform !== "none") && parseFloat(cs(d).width) === 7;
      }),
    };
  });
  check(w.name, `/credits: title ${w.phone ? 22 : 28}px`, near(m.title, w.phone ? 22 : 28), `${m.title}`);
  check(w.name, "/credits: Purchase history is a framed box named by its own band", m.boxNamed && m.boxFramed);
  check(w.name, "/credits: the refunds line sits inside the history box", m.refundsInBox);
  if (!w.phone && m.rowInset !== null) check(w.name, "/credits: history rows inset 16", near(m.rowInset, 16), `${m.rowInset}`);
  check(w.name, "/credits: section heads carry Home's ◆", m.heads > 0 && m.headsDiamond, `heads ${m.heads}`);
}

async function deckImport(page, w) {
  await page.goto(`${BASE}/decks/import`, { waitUntil: "domcontentloaded" });
  const h2 = page.locator("main h2").first();
  await h2.waitFor({ timeout: 30_000 });
  const m = await h2.evaluate((h) => {
    const cs = (n) => getComputedStyle(n);
    let pad = h.parentElement;
    while (pad && parseFloat(cs(pad).paddingLeft) === 0) pad = pad.parentElement;
    const labels = [...document.querySelectorAll("main p")].filter((p) => cs(p).textTransform === "uppercase" && cs(p).fontSize === "10px");
    return {
      title: parseFloat(cs(h).fontSize),
      gutter: pad ? parseFloat(cs(pad).paddingLeft) : null,
      tracking: labels.map((p) => parseFloat(cs(p).letterSpacing) / 10),
    };
  });
  check(w.name, `/decks/import: title ${w.phone ? 22 : 28}px`, near(m.title, w.phone ? 22 : 28), `${m.title}`);
  if (w.phone) check(w.name, "/decks/import: 16px phone gutter", m.gutter !== null && near(m.gutter, 16), `${m.gutter}`);
  else check(w.name, "/decks/import: footnote labels at 0.06em", m.tracking.length > 0 && m.tracking.every((t) => Math.abs(t - 0.06) < 0.005), JSON.stringify(m.tracking));
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      await notice(page, w, "/offline");
      await notice(page, w, "/unsubscribe");
      await credits(page, w);
      await deckImport(page, w);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(w.name, "no sideways scroll", sideways <= 0, `${sideways}px`);
    } catch (e) {
      failures++;
      const where = await page.evaluate(() => `${location.pathname}: ${document.querySelector("main h1, h1")?.textContent ?? "no h1"}`).catch(() => "");
      console.log(`FAIL [${w.name}] ${e.message.split("\n")[0]} (at ${where})`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
