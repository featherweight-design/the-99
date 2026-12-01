// probe:history-rows — the collection History tab's day boxes, pressed in a real browser at 390x844 and 1300x900
// (collection refresh R1, design/design_handoff_the99_collection_refresh, board P1-History).
//
// What jsdom cannot see, and the unit tests therefore do not prove:
//   - Each day is a deck box: a section named by its own ◆ band heading (aria-labelledby), entries on hairlines inside.
//   - PHONE: Revert sits at the end of the figures line (a 44px hit around a 30px button), clear of the title and
//     the figures text, and outside the entry's disclosure button. DESKTOP: the 32px button at the row's end.
//   - The 90-day line (and Show older changes, when there is a next page) close the LAST day's box, in its foot band.
//   - No sideways scroll.
//
// READ-ONLY: it signs in and loads /collection/history; it opens nothing and never presses Revert. It needs an account
// with at least one revertible entry (any add or removal of the last 90 days that has not been reverted).
//
//   PROBE_BASE=http://localhost:3158 pnpm probe:history-rows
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


await clerkSetup();
const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({ viewport: { width: w.width, height: w.height }, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      await page.goto(`${BASE}/collection/history`, { waitUntil: "domcontentloaded" });
      await page.locator("main h1").waitFor({ timeout: 30_000 });
      await page.locator("main [aria-expanded]").first().waitFor({ timeout: 30_000 });

      // Every day box is a section whose aria-labelledby names a heading inside it.
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll("main section[aria-labelledby]")].map((s) => {
          const h = document.getElementById(s.getAttribute("aria-labelledby") ?? "");
          return { named: !!h && s.contains(h) && /^H2$/.test(h.tagName), rows: s.querySelectorAll(":scope > ul > li").length };
        }),
      );
      check(w.name, "the entries sit in day boxes", boxes.length > 0, `boxes ${boxes.length}`);
      check(w.name, "each day box is named by its own h2 band", boxes.every((b) => b.named));
      check(w.name, "each day box holds its entries as list rows", boxes.every((b) => b.rows > 0), JSON.stringify(boxes.map((b) => b.rows)));

      // The first revertible entry: Revert's geometry against its row's title and figures line.
      const revert = page.locator("main li button[aria-label^='Revert ']").first();
      if ((await revert.count()) === 0) throw new Error("no revertible entry: the account needs an add or removal that has not been reverted");
      const g = await revert.evaluate((el) => {
        const li = el.closest("li");
        const disclosure = li.querySelector("button[aria-expanded]");
        const lines = disclosure.querySelector(":scope > span:last-child");
        const title = lines.children[0];
        const figures = lines.children[1];
        const r = (n) => n.getBoundingClientRect();
        const face = el.querySelector("span");
        // The figures text's own extent, not its block's (the block reaches the row's end under the button).
        const range = document.createRange();
        range.selectNodeContents(figures);
        const text = range.getBoundingClientRect();
        range.selectNodeContents(title);
        const titleText = range.getBoundingClientRect();
        return {
          inDisclosure: disclosure.contains(el),
          hit: r(el), face: r(face), title: r(title), titleText, figures: r(figures), text, row: r(li),
        };
      });
      // Every revertible entry, long titles included: Revert's face never covers its title's text.
      const covered = await page.locator("main li button[aria-label^='Revert ']").evaluateAll((els) =>
        els.flatMap((el) => {
          const title = el.closest("li").querySelector("button[aria-expanded] > span:last-child").children[0];
          const range = document.createRange();
          range.selectNodeContents(title);
          const r = range.getBoundingClientRect();
          // The text as drawn: a long title's range runs past its truncating box, so clip it to the box.
          const t = { left: r.left, top: r.top, bottom: r.bottom, right: Math.min(r.right, title.getBoundingClientRect().right) };
          const f = el.querySelector("span").getBoundingClientRect();
          const hit = t.left < f.right && f.left < t.right && t.top < f.bottom && f.top < t.bottom;
          return hit ? [`${title.textContent?.slice(0, 30)}: title bottom ${Math.round(t.bottom)} face top ${Math.round(f.top)}`] : [];
        }),
      );
      check(w.name, "no Revert covers any entry's title text", covered.length === 0, covered.slice(0, 2).join("; "));
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      check(w.name, "Revert sits outside the entry's disclosure button", !g.inDisclosure);
      check(w.name, "Revert stays inside its row", g.hit.right <= g.row.right + 0.5 && g.hit.left >= g.row.left);
      check(w.name, "Revert clears the title text", !overlaps(g.face, g.titleText), `title ${JSON.stringify([g.titleText.right, g.titleText.bottom].map(Math.round))} face ${JSON.stringify([g.face.left, g.face.top].map(Math.round))}`);
      check(w.name, "Revert clears the figures text", !overlaps(g.face, g.text), `text ${g.text.right.toFixed(1)} face ${g.face.left.toFixed(1)}`);
      if (w.phone) {
        check(w.name, "Revert's hit area is at least 44px tall", g.hit.height >= 44, `hit ${g.hit.height}`);
        check(w.name, "Revert's button is 30px tall", Math.round(g.face.height) === 30, `face ${g.face.height}`);
        const mid = g.face.top + g.face.height / 2;
        check(w.name, "Revert sits on the figures line", mid >= g.figures.top - 8 && mid <= g.figures.bottom + 8, `mid ${mid.toFixed(1)} figures ${g.figures.top.toFixed(1)}-${g.figures.bottom.toFixed(1)}`);
        // Holds for any title length: the title's truncating box ends before the face, so a long title's ellipsis does too.
        check(w.name, "the title's box stops short of Revert's face", g.title.right <= g.face.left + 0.5, `title ${g.title.right.toFixed(1)} face ${g.face.left.toFixed(1)}`);
      } else {
        check(w.name, "Revert's button is 32px tall", Math.round(g.face.height) === 32, `face ${g.face.height}`);
        check(w.name, "Revert sits right of the title column", g.face.left >= g.title.right);
      }

      // The 90-day line closes the LAST day box, in its foot band.
      const foot = await page.evaluate(() => {
        const p = [...document.querySelectorAll("main p")].find((n) => /History keeps 90 days/.test(n.textContent ?? ""));
        const boxes = [...document.querySelectorAll("main section[aria-labelledby]")];
        const last = boxes.at(-1);
        const band = p?.parentElement;
        return {
          inLast: !!p && !!last?.contains(p),
          inOther: boxes.slice(0, -1).some((b) => b.contains(p)),
          bandIsLastChild: !!band && band.parentElement === last && last.lastElementChild === band,
          hairline: band ? getComputedStyle(band).borderTopWidth : "",
        };
      });
      check(w.name, "the 90-day line closes the last day box", foot.inLast && !foot.inOther);
      check(w.name, "it sits in the box's foot band under a hairline", foot.bandIsLastChild && foot.hairline === "1px", `border-top ${foot.hairline}`);

      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(w.name, "no sideways scroll", sideways <= 0, `overflow ${sideways}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
