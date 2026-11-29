// The card modal's close ✕ must stay on top of the printings grid at every scroll position of the sheet body.
//
// The bug (Hugh, desktop): in card details > "Pick the printing", the print tiles scrolled up over the ✕ in the top
// right. The ✕ is absolutely positioned in the sheet, ahead of the scrolling body in the DOM, with no z-index; the
// tiles' art boxes are `relative`, later in the DOM, so they paint over a positioned sibling that is earlier and
// z-index auto. A screenshot at rest cannot show it, and neither can a check that the ✕ exists: what proves it is the
// element a press lands on at the ✕'s centre, read after the body has scrolled so a tile sits beneath it.
//
// For each width the probe opens a card the account owns in more than one printing on /collection, opens the picker
// (the trigger named "N printings owned."), scrolls the sheet body in steps and, at every step, asks
// `elementFromPoint` at the ✕'s centre and requires it to be the ✕. It also requires that at least one step put a tile
// under the ✕'s box, so a run whose grid never reached the corner proves nothing and FAILS as a fixture.
// 1300 and 768 draw the desktop ✕; 390 (the phone) draws no ✕ in the sheet, it is the art side's pill, so there the
// probe only checks the pill is still what a press lands on and the sheet did not change.
//
// READ-ONLY: it opens, scrolls and closes; it writes nothing. Point it at `local-dev` or staging's read replica, never
// production.
//   node scripts/probe-printing-x-over-tiles.mjs        (PROBE_BASE picks the server; PROBE_SHOTS=<dir> keeps PNGs)
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPage } from "./lib/surface.mjs";

const { E2E_AUDIT_USER_EMAIL, CLERK_SECRET_KEY } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY"]);
// A user that owns some card in two printings (the audit user may own none); PROBE_USER_EMAIL picks another.
const EMAIL = process.env.PROBE_USER_EMAIL ?? E2E_AUDIT_USER_EMAIL;
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;

const WIDTHS = [
  // Short on purpose: the account's best card owns 3 printings, whose picker fits a tall window and would never scroll.
  { label: 1300, width: 1300, height: 400 },
  { label: 768, width: 768, height: 400 },
  { label: 390, width: 390, height: 844 },
];

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : detail ? `  (${detail})` : ""}`);
};

// Ticket path: a one-use sign-in token from the Clerk Backend API (CLERK_SECRET_KEY) for the audit user, so no
// password or email code is needed and a wrong credential can never lock the account.
async function signIn(page) {
  const headers = { Authorization: `Bearer ${CLERK_SECRET_KEY}`, "Content-Type": "application/json" };
  const found = await (await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(EMAIL)}`, { headers })).json();
  if (!found[0]?.id) throw new Error("Clerk: no user for E2E_AUDIT_USER_EMAIL.");
  const made = await (
    await fetch("https://api.clerk.com/v1/sign_in_tokens", {
      method: "POST",
      headers,
      body: JSON.stringify({ user_id: found[0].id, expires_in_seconds: 120 }),
    })
  ).json();
  if (!made.token) throw new Error("Clerk: could not mint a sign-in token.");
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(async (ticket) => {
    try {
      const attempt = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, made.token);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

let bestTile = null; // the tile whose card has the most owned printings, found once and reused at every width

/** Opens the card with the most owned printings (a long grid is what scrolls under the ✕). */
async function openCard(page) {
  const tiles = onPage(page, 'button:has(div[style*="aspect-ratio"])');
  const total = Math.min(await tiles.count(), 40);
  if (bestTile === null) {
    let bestCount = 0;
    for (let i = 0; i < total; i++) {
      await tiles.nth(i).click();
      await page.waitForTimeout(1_000);
      const trigger = page.getByRole("button", { name: /\d+ printings owned\./ }).first();
      if ((await trigger.count()) > 0) {
        const n = Number(((await trigger.getAttribute("aria-label")) ?? (await trigger.innerText())).match(/(\d+) printings owned/)?.[1] ?? 0);
        if (n > bestCount) {
          bestCount = n;
          bestTile = i;
        }
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
    }
    console.log(`most owned printings: ${bestCount} (tile ${bestTile})`);
  }
  if (bestTile === null) return -1;
  await tiles.nth(bestTile).click();
  await page.waitForTimeout(1_200);
  return bestTile;
}

async function openTrigger(page) {
  await page.getByRole("button", { name: /\d+ printings owned\./ }).first().click();
  await page.waitForTimeout(800);
}

const QUERY = process.env.PROBE_QUERY ?? "Black Lotus";

/** Opens a card from the global search (the surface that draws the printings strip), as probe-search-printings does. */
async function openFromSearch(page) {
  const sheet = page.getByRole("dialog", { name: "Search all cards" });
  for (let i = 0; i < 8 && !(await sheet.isVisible()); i++) {
    await page.getByRole("button", { name: "Search all cards", exact: true }).locator("visible=true").first().click();
    await sheet.waitFor({ timeout: 3_000 }).catch(() => {});
  }
  const field = sheet.getByRole("combobox");
  await field.waitFor({ timeout: 60_000 });
  await field.fill(QUERY, { timeout: 60_000 });
  const option = sheet.getByRole("option").first();
  await option.waitFor({ timeout: 30_000 });
  await option.click();
  await page.getByTestId("printing-strip").locator("visible=true").first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
}

/**
 * The printings strip ("N PRINTINGS · YOU OWN M"): the selected thumbnail's ring is a 4px box-shadow, so its box is the
 * thumbnail's own grown by 4px on every side. That box must sit inside the scroller's visible (padding) box, or the
 * strip's overflow clips the ring at its edges. Measured with the first thumbnail selected and the row at its start and with the last selected
 * and the row at its end; the Search tile leads the row, so the left edge is reported but not asserted.
 */
const ringCheck = (page) =>
  page.evaluate(async () => {
    const strip = [...document.querySelectorAll('[data-testid="printing-strip"]')].find((e) => e.getBoundingClientRect().width > 0);
    if (!strip) return { error: "no visible printing strip" };
    const row = [...strip.querySelectorAll("div")].find((d) => getComputedStyle(d).overflowX === "auto");
    const thumbs = [...strip.querySelectorAll("button[aria-pressed]")];
    if (!row || thumbs.length < 2) return { error: `row=${Boolean(row)} thumbs=${thumbs.length}` };
    const out = {};
    for (const [name, idx, left] of [["first", 0, 0], ["last", thumbs.length - 1, 1e6]]) {
      thumbs[idx].click();
      await new Promise((r) => setTimeout(r, 150));
      // The click's own reveal eases the row for a moment; wait it out, then pin the row to the end under test.
      await new Promise((r) => setTimeout(r, 700));
      row.scrollLeft = left;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const art = thumbs[idx].querySelector("span");
      const a = art.getBoundingClientRect();
      const v = row.getBoundingClientRect();
      out[name] = {
        pressed: thumbs[idx].getAttribute("aria-pressed") === "true",
        // How far the ring pokes past the visible box, per side (> 0 = clipped).
        left: Math.round(v.left - (a.left - 4)),
        right: Math.round(a.right + 4 - v.right),
        top: Math.round(v.top - (a.top - 4)),
      };
    }
    return out;
  });

/**
 * Walks the sheet body's scroll from top to bottom. At each stop: what `elementFromPoint` returns at the ✕'s centre,
 * and whether any printing tile's box covers that point (the tile must be there for the check to mean anything).
 */
const sweep = (page) =>
  page.evaluate(async () => {
    const radios = [...document.querySelectorAll('[role="dialog"] [role="radiogroup"] [role="radio"]')];
    const x = [...document.querySelectorAll("button")].find(
      (b) => /^close/i.test(b.getAttribute("aria-label") ?? "") && b.getBoundingClientRect().width > 0,
    );
    if (!x || radios.length === 0) return { error: `x=${Boolean(x)} radios=${radios.length}` };
    let body = radios[0].parentElement;
    while (body && !(getComputedStyle(body).overflowY.match(/auto|scroll/) && body.scrollHeight > body.clientHeight + 1)) {
      body = body.parentElement;
    }
    if (!body) {
      const chain = [];
      for (let n = radios[0].parentElement; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        chain.push(`${n.tagName}.${cs.overflowY}.${n.scrollHeight}/${n.clientHeight}`);
      }
      return { error: `no scrolling ancestor above the printings: ${chain.join(" < ")}` };
    }
    const r = x.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const stops = [];
    const max = body.scrollHeight - body.clientHeight;
    for (let top = 0; top <= max + 40; top += 40) {
      body.scrollTop = Math.min(top, max);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const hit = document.elementFromPoint(cx, cy);
      const tileUnder = document.elementsFromPoint(cx, cy).some((el) => el !== body && body.contains(el) && el.closest('[role="radio"]') !== null);
      stops.push({ top: body.scrollTop, onX: hit === x || x.contains(hit), tileUnder, hit: hit?.tagName ?? null });
      if (top >= max) break;
    }
    return { stops, max, cx: Math.round(cx), cy: Math.round(cy) };
  });

async function run() {
  await clerkSetup();
  const browser = await chromium.launch();
  try {
    for (const w of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: w.width, height: w.height } });
      const page = await context.newPage();
      await signIn(page);
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      if (w.label !== 390) await openFromSearch(page);
      // The phone draws no strip (a shelf stands in), so there is no ring to measure there.
      const ring = w.label === 390 ? null : await ringCheck(page);
      if (w.label !== 390) {
        if (ring.error) {
          check(`${w.label}: the selected printing's ring sits inside the strip`, false, ring.error);
        } else {
          const bad = Object.entries(ring).flatMap(([n, r]) =>
            ["right", "top"].filter((k) => r[k] > 0).map((k) => `${n}.${k}=${r[k]}px`));
          check(`${w.label}: the selected printing's ring sits inside the strip's visible box`, bad.length === 0, `clipped: ${bad.join(" ")}`);
        }
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/printing-ring-${w.label}.png` });
      } else {
        console.log("390: no printings strip on the phone (unchanged by this fix)");
      }
      await page.goto(`${BASE}/collection?view=grid`, { waitUntil: "networkidle" });
      await page.waitForTimeout(3_000);
      const at = await openCard(page);
      if (at < 0) {
        check(`${w.label}: a card owned in two printings`, false, "none in the first 40 tiles; fixture cannot exercise the picker");
        await context.close();
        continue;
      }
      if (w.label === 390) {
        // The phone draws no strip and its ✕ is the art side's pill, a different element from the desktop ✕; only
        // prove nothing under test moved: the pill (or back pill) is what a press lands on with the card open.
        const ok = await page.evaluate(() => {
          const pill = document.querySelector('[data-testid="card-modal-back-mobile"]')
            ?? [...document.querySelectorAll("button")].find((b) => /^close/i.test(b.getAttribute("aria-label") ?? ""));
          if (!pill) return false;
          const r = pill.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit === pill || pill.contains(hit);
        });
        check("390: the close control is what a press lands on with the card open", ok);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/printing-x-390.png` });
        await context.close();
        continue;
      }
      await openTrigger(page);
      const res = await sweep(page);
      if (res.error) {
        check(`${w.label}: the picker is scrollable with a close ✕`, false, res.error);
      } else {
        const under = res.stops.filter((s) => s.tileUnder);
        check(`${w.label}: scrolled content sits under the ✕ at some scroll position`, under.length > 0, `${res.stops.length} stops, max ${res.max}`);
        const bad = res.stops.filter((s) => !s.onX);
        check(
          `${w.label}: the ✕ is what a press lands on at every scroll position`,
          bad.length === 0,
          `${bad.length}/${res.stops.length} stops hit ${[...new Set(bad.map((s) => s.hit))].join(",")} at (${res.cx},${res.cy}), first scrollTop ${bad[0]?.top}`,
        );
        if (SHOTS) {
          await page.evaluate(() => {
            const radios = [...document.querySelectorAll('[role="dialog"] [role="radiogroup"] [role="radio"]')];
            let body = radios[0].parentElement;
            while (body && !(getComputedStyle(body).overflowY.match(/auto|scroll/) && body.scrollHeight > body.clientHeight + 1)) {
              body = body.parentElement;
            }
            body.scrollTop = 120;
          });
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${SHOTS}/printing-x-${w.label}.png` });
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(failed ? `probe-printing-x-over-tiles: ${failed} check(s) failed` : "probe-printing-x-over-tiles: ok");
  process.exitCode = failed ? 1 : 0;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
