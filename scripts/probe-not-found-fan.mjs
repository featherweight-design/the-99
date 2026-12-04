// 12.7 404 fan (walkthrough follow-ups, handoff #3603).
// The not-found page draws Maze of Ith, Totally Lost and Lost in the Woods fanned behind the numeral. Each is a fact about
// laid-out geometry, measured at the phone and desktop widths:
//   - three fan cards are drawn, each with its card art as a background;
//   - the fan's feet sit under the numeral: the fan's bottom edge falls inside the numeral's box;
//   - the numeral is the top layer where the fan's feet meet it (the fan never covers it);
//   - the fan and the page stay inside the viewport (no sideways scroll).
// The app's own 404 sits behind sign-in, so the probe signs in as the audit account (the +clerk_test pattern).
// It WRITES only the account's About row. Point it at local-dev, NEVER production.
//
//   PROBE_BASE=http://localhost:3000 PROBE_SHOTS=<dir> pnpm probe:not-found-fan
import { mkdirSync } from "node:fs";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { clearAboutSheet } from "./lib/about-clear.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");

const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS ?? null;
const WIDTHS = [390, 1300];

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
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
  const userId = await page.evaluate(() => window.Clerk.user.id);
  await clearAboutSheet(page, userId);
  return userId;
}

let failures = 0;
function report(label, ok, detail) {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label} — ${detail}`);
  if (!ok) failures += 1;
}

await clerkSetup();
const browser = await chromium.launch();
try {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await signIn(page);
    await page.goto(`${BASE}/no-such-page-12-7`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-not-found-fan]", { state: "attached", timeout: 15000 }).catch(() => {});
    const m = await page.evaluate(async () => {
      const fan = document.querySelector("[data-not-found-fan]");
      if (!fan) return null;
      const numeral = [...document.querySelectorAll("span")].find((s) => s.textContent?.trim() === "404");
      const cards = [...fan.querySelectorAll("[data-fan-card]")];
      const f = fan.getBoundingClientRect();
      const n = numeral.getBoundingClientRect();
      // The art must have landed, not just be named: load each background's URL as an image.
      const loaded = await Promise.all(
        cards.map((c) => {
          const url = /url\("?([^")]+)"?\)/.exec(getComputedStyle(c).backgroundImage)?.[1];
          return new Promise((res) => {
            if (!url) return res(false);
            const img = new Image();
            img.onload = () => res(img.naturalWidth > 0);
            img.onerror = () => res(false);
            img.src = url;
          });
        }),
      );
      // The fan is pointer-events-none, which elementFromPoint skips: let it be hit for the measurement, so a fan raised
      // above the numeral would be found there.
      fan.style.pointerEvents = "auto";
      const top = document.elementFromPoint(n.left + n.width / 2, f.bottom - 4);
      const cardRects = cards.map((c) => c.getBoundingClientRect());
      return {
        cards: cards.length,
        art: loaded.filter(Boolean).length,
        fanBottom: Math.round(f.bottom),
        numTop: Math.round(n.top),
        numBottom: Math.round(n.bottom),
        numeralOnTop: top === numeral,
        minLeft: Math.round(Math.min(...cardRects.map((r) => r.left))),
        maxRight: Math.round(Math.max(...cardRects.map((r) => r.right))),
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      };
    });
    if (!m) {
      report(`${width}px · the fan`, false, "not drawn: measured nothing");
      await page.close();
      continue;
    }
    report(`${width}px · three fan cards carry art that loads`, m.cards === 3 && m.art === 3, `${m.cards} card(s), ${m.art} with art that loaded`);
    report(`${width}px · the fan's feet sit under the numeral`, m.fanBottom > m.numTop && m.fanBottom < m.numBottom, `fan bottom ${m.fanBottom}, numeral ${m.numTop}-${m.numBottom}`);
    report(`${width}px · the numeral is the top layer over the fan's feet`, m.numeralOnTop, String(m.numeralOnTop));
    report(`${width}px · the fan stays inside the viewport`, m.minLeft >= 0 && m.maxRight <= m.clientW, `${m.minLeft}..${m.maxRight} of ${m.clientW}`);
    report(`${width}px · the page does not scroll sideways`, m.scrollW <= m.clientW, `${m.scrollW}/${m.clientW}`);
    await page.waitForTimeout(800);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/not-found-${width}.png` });
    await page.close();
  }
} finally {
  await browser.close();
}
if (failures) {
  console.log(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nall checks passed");
