// probe:dice-bounds: every roll keeps its dice on screen (Hugh's walkthrough: the d20 and d6 rolls, and the turn-choosing roll, sometimes
// rolled off it) and the turn-choosing roll draws its die at the d20's size at every width.
//   For each width (phone 390, tablet 820, desktop 1300) it seats two players on /play and lets the turn-choosing roll settle,
//   then presses the strip's dice button for REPS d6 rolls and REPS d20 rolls. Every animation frame the dice layer is shown,
//   the scene's canvas is read back and the frame fails if an opaque die pixel sits on the outermost row or column of the
//   viewport: a die cut by an edge, in the air or at rest. Size: a turn-choosing die's radius equals the d20's at the
//   same width (`data-die-radius`).
// It seats guests by name on /play (the game lives in the browser), so it may run against local-dev. Production and staging are refused.
//
//   PROBE_BASE=http://localhost:3412 node scripts/probe-dice-bounds.mjs
// Optional: DICE_REPS (rolls per kind per width, default 12), PROBE_SHEETS=<dir> to keep a photograph of each width's last roll.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertNotSharedBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHEETS = process.env.PROBE_SHEETS;
const REPS = Number(process.env.DICE_REPS ?? 12);
const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 } },
  { label: 820, viewport: { width: 820, height: 1180 } },
  { label: 1300, viewport: { width: 1300, height: 820 } },
];
// A die with no radius on the layer is the d20 size: 110px across.
const DEFAULT_RADIUS = 55;

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}


/**
 * Every frame the dice layer is shown, reads the scene's canvas back and counts the frames where a die's opaque pixels
 * touch the outermost row or column of the viewport (a die cut off by an edge). It sees dice in the air as well as at rest.
 */
async function watchEdges(page) {
  await page.addInitScript(() => {
    window.__edge = { frames: 0, cut: 0, sides: [] };
    const scratch = document.createElement("canvas");
    const ctx = scratch.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      const layer = document.getElementById("tracker-dice");
      const canvas = layer?.querySelector("canvas");
      if (canvas && layer.style.visibility === "visible" && canvas.width > 2 && canvas.height > 2) {
        scratch.width = canvas.width;
        scratch.height = canvas.height;
        ctx.drawImage(canvas, 0, 0);
        const w = canvas.width;
        const h = canvas.height;
        const opaque = (d) => { for (let i = 3; i < d.length; i += 4) if (d[i] > 200) return true; return false; };
        const sides = [["top", ctx.getImageData(0, 0, w, 1)], ["bottom", ctx.getImageData(0, h - 1, w, 1)], ["left", ctx.getImageData(0, 0, 1, h)], ["right", ctx.getImageData(w - 1, 0, 1, h)]].filter(([, img]) => opaque(img.data)).map(([n]) => n);
        window.__edge.frames += 1;
        if (sides.length) {
          window.__edge.cut += 1;
          window.__edge.sides = [...new Set([...(window.__edge.sides ?? []), ...sides])];
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function startGame(page) {
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/play`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
  if (!(await page.getByTestId("who-guest-name").isVisible())) await page.getByTestId("who-guest-open").click();
  await page.getByTestId("who-guest-name").fill("Ada Lovelace");
  await page.getByTestId("who-guest-seat").click();
  await page.getByTestId("who-next").click();
  await page.getByTestId("who-decks").waitFor();
  await page.getByTestId("who-done").click();
  const setup = page.getByTestId("tracker-setup");
  await setup.waitFor({ timeout: 10_000 });
  await page.addStyleTag({ content: "[data-seat-notice-stack]{display:none!important}" });
  if ((await setup.getByRole("button", { name: "Random", exact: true }).getAttribute("aria-pressed")) !== "true") await setup.getByRole("button", { name: "Random", exact: true }).click();
  await page.evaluate(() => {
    window.__snaps = [];
    const tick = () => {
      const layer = document.getElementById("tracker-dice");
      const pts = layer?.getAttribute("data-die-points");
      if (pts && window.__snaps[window.__snaps.length - 1]?.pts !== pts) window.__snaps.push({ pts, radius: layer.getAttribute("data-die-radius") });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await setup.getByRole("button", { name: "Start", exact: true }).click();
}

/** The layer's settled dice as boxes, once a throw has settled; the attribute is cleared first so a stale one is never read. */
async function settled(page) {
  await page.waitForFunction(() => document.getElementById("tracker-dice")?.getAttribute("data-die-points"), null, { timeout: 30_000 });
  return page.evaluate(() => {
    const layer = document.getElementById("tracker-dice");
    return { points: JSON.parse(layer.getAttribute("data-die-points")), radius: Number(layer.getAttribute("data-die-radius")) || null };
  });
}

async function walk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log(`  page error: ${String(e.message).split("\n")[0]}`));
  try {
    await watchEdges(page);
    await signIn(page);
    await startGame(page);
    await page.locator("[data-testid=first-roll][data-done]").waitFor({ state: "attached", timeout: 60_000 });
    const turn = await page.evaluate(() => window.__snaps.map((s) => ({ points: JSON.parse(s.pts), radius: Number(s.radius) || null })));
    // The veil's Play button clears the roll; the dice menu is behind it until then.
    await page.evaluate(() => document.querySelector("[data-testid=first-roll] button[aria-label=Play]")?.click());
    await page.locator("[data-testid=first-roll]").waitFor({ state: "detached", timeout: 30_000 });
    const turnRadius = turn[turn.length - 1]?.radius ?? null;
    report(`${width.label} · the turn-choosing roll settled`, turn.length > 0, `${turn.length} throws`);
    const sizes = {};
    const edgeNow = () => page.evaluate(() => ({ ...window.__edge }));
    const turnEdge = await edgeNow();
    report(`${width.label} · turn-choosing roll never has a die cut by the viewport edge, in the air or at rest`, turnEdge.frames > 20 && turnEdge.cut === 0, `${turnEdge.cut} of ${turnEdge.frames} frames cut (${turnEdge.sides.join(",") || "none"})`);
    for (const kind of ["d6", "d20"]) {
      let radius = null;
      const before = await edgeNow();
      for (let rep = 0; rep < REPS; rep++) {
        await page.evaluate(() => document.getElementById("tracker-dice")?.removeAttribute("data-die-points"));
        if (rep === 0) {
          await page.getByTestId("strip-dice").click();
          await page.getByRole("menuitem", { name: kind === "d6" ? "Roll a six-sided die" : "Roll a twenty-sided die" }).click();
        } else {
          await page.evaluate(() => document.querySelector("[data-testid=dice-again]")?.click());
        }
        const got = await settled(page);
        radius = got.radius ?? DEFAULT_RADIUS;
        // The result readout sits at the middle of the screen, not at one player's edge.
        const readout = await page.evaluate(() => {
          const r = document.querySelector("[data-testid=dice-value]")?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: innerWidth, h: innerHeight } : null;
        });
        report(`${width.label} · ${kind} roll ${rep + 1}: the result readout is centred on the screen`, !!readout && Math.abs(readout.x - readout.w / 2) <= 2 && Math.abs(readout.y - readout.h / 2) <= readout.h * 0.08, readout ? `centre ${Math.round(readout.x)},${Math.round(readout.y)} of ${readout.w}x${readout.h}` : "no readout");
        if (SHEETS && rep === REPS - 1) await page.screenshot({ path: `${SHEETS}/dice-bounds-${width.label}-${kind}.png` });
        await page.waitForTimeout(250);
      }
      sizes[kind] = radius;
      const after = await edgeNow();
      report(`${width.label} · ${kind} never has a die cut by the viewport edge over ${REPS} rolls, in the air or at rest`, after.frames - before.frames > 20 && after.cut === before.cut, `${after.cut - before.cut} of ${after.frames - before.frames} frames cut (edges so far: ${after.sides.join(",") || "none"})`);
      await page.evaluate(() => document.querySelector("[data-testid=dice-roll] button")?.click());
      await page.waitForTimeout(300);
    }
    // The coin is thrown at 38% of the screen; its readout sits below it and below the ring that lands under it (one coin side below the coin's centre).
    await page.getByTestId("strip-dice").click();
    await page.getByRole("menuitem", { name: "Flip a coin" }).click();
    await page.locator("[data-testid=dice-roll][data-landed]").waitFor({ state: "attached", timeout: 10_000 });
    const coinBox = await page.evaluate(() => {
      const c = document.querySelector("[data-testid=dice-coin]")?.getBoundingClientRect();
      const v = document.querySelector("[data-testid=dice-value]")?.getBoundingClientRect();
      return c && v ? { coinBottom: c.top + c.height / 2 + c.width, valueTop: v.top, valueBottom: v.bottom, h: innerHeight } : null;
    });
    report(`${width.label} · coin readout sits below the coin and its landing ring, on screen`, !!coinBox && coinBox.valueTop >= coinBox.coinBottom && coinBox.valueBottom <= coinBox.h, coinBox ? `ring reach ${Math.round(coinBox.coinBottom)}, readout ${Math.round(coinBox.valueTop)}-${Math.round(coinBox.valueBottom)} of ${coinBox.h}` : "no coin or readout");
    if (SHEETS) await page.screenshot({ path: `${SHEETS}/dice-bounds-${width.label}-coin.png` });
    await page.evaluate(() => document.querySelector("[data-testid=dice-roll] button")?.click());
    report(`${width.label} · the turn-choosing die is drawn at the d20's size`, turnRadius !== null && Math.abs(turnRadius - sizes.d20) <= 2, `turn-choosing radius ${turnRadius}px, d20 ${sizes.d20}px`);
  } finally {
    await context.close();
  }
}

const [{ branch } = {}] = await neon(DATABASE_URL)`select current_setting('neon.branch_id', true) as branch`;
assertNotSharedBranch(branch, "probe:dice-bounds");
await clerkSetup();
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    try {
      await walk(browser, width);
    } catch (error) {
      report(`${width.label}: the walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exitCode = failures ? 1 : 0;
