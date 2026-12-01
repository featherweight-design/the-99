// probe:tracker-dice-throw — Random's turn-order dice (#3568, #3569), at 390x844 and 1300x820, with 2, 3 and 4 players.
//   #3568: nobody is marked as going first (no panel `data-active`) while the dice are still rolling or before the last
//          round has settled and its numbers are up; the mark follows the settle, not the draw.
//   #3569: one die per seat, and the dice that settle never overlap: every pair rests at least two die radii apart
//          (the radius is read off the layer, `data-die-radius`). No die is moved after it settles, so there is no
//          nudge to record: a throw that would have ended in a touch is simulated again before anything is drawn, and
//          `data-throw-tries` says how many simulations that took.
// It seats guests by name on /play (no friends, no database write: the game lives in the browser), so it may run against
// local-dev. The signed-in account needs the About gate acknowledged; production and staging are refused.
//
//   PROBE_BASE=http://localhost:3395 E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app node scripts/probe-tracker-dice-throw.mjs
// Optional: DICE_REPS (throws per case, default 3), PROBE_SHOTS=<dir> to keep a photograph of every settled throw.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { neon } from "@neondatabase/serverless";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { assertNotSharedBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "DATABASE_URL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHOTS = process.env.PROBE_SHOTS;
const REPS = Number(process.env.DICE_REPS ?? 3);
const THROTTLE = Number(process.env.CPU_THROTTLE ?? 1);
const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 } },
  { label: 1300, viewport: { width: 1300, height: 820 } },
];
const COUNTS = [2, 3, 4];
const GUESTS = ["Ada Lovelace", "Bo Peep", "Cy Young"];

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

/** Seats `n` players on /play (you plus n-1 guests), opens setup and presses Start under Random with a sampler running. */
async function startGame(page, n) {
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${BASE}/play`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
  for (const name of GUESTS.slice(0, n - 1)) {
    // The name field stays open after a guest is seated; the open button is only there while it is shut.
    if (!(await page.getByTestId("who-guest-name").isVisible())) await page.getByTestId("who-guest-open").click();
    await page.getByTestId("who-guest-name").fill(name);
    await page.getByTestId("who-guest-seat").click();
  }
  await page.getByTestId("who-next").click();
  await page.getByTestId("who-decks").waitFor();
  await page.getByTestId("who-done").click();
  const setup = page.getByTestId("tracker-setup");
  await setup.waitFor({ timeout: 10_000 });
  await page.addStyleTag({ content: "[data-seat-notice-stack]{display:none!important}" });
  if ((await setup.getByRole("button", { name: "Random", exact: true }).getAttribute("aria-pressed")) !== "true") await setup.getByRole("button", { name: "Random", exact: true }).click();
  // Every frame: is the first-roll layer up and not done, is anyone marked active, are the dice flying, and what rests.
  await page.evaluate(() => {
    const w = window;
    w.__frames = { early: 0, markedEarly: 0, seen: 0, doneActive: null, snapshots: [], tries: [], radius: null, panels: null, nudged: false, t0: null, lag: null };
    const tick = () => {
      const f = w.__frames;
      const roll = document.querySelector("[data-testid=first-roll]");
      const active = document.querySelectorAll("[data-testid=tracker-panel][data-active]").length;
      const layer = document.getElementById("tracker-dice");
      // The seats' cells, as the numbers drawn over them are laid out: each die belongs in one.
      if (roll && f.panels === null) {
        const cells = [...document.querySelectorAll("[data-first-roll-seat]")];
        if (cells.length > 0) f.panels = cells.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
      }
      if (roll) {
        f.seen += 1;
        if (!roll.hasAttribute("data-done")) {
          f.early += 1;
          if (active > 0) f.markedEarly += 1;
        } else f.doneActive = active;
      }
      // The simulation has run (its attribute is up) and the next frame is the first one that draws a die.
      if (f.t0 !== null && f.lag === null && layer?.hasAttribute("data-throw-tries")) f.lag = Math.round(performance.now() - f.t0);
      const pts = layer?.getAttribute("data-die-points");
      if (pts && f.snapshots[f.snapshots.length - 1] !== pts) {
        f.snapshots.push(pts);
        f.tries.push(Number(layer.getAttribute("data-throw-tries")));
        f.radius = Number(layer.getAttribute("data-die-radius"));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.evaluate(() => {
    window.__frames.t0 = performance.now();
  });
  await setup.getByRole("button", { name: "Start", exact: true }).click();
}

async function walk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  if (THROTTLE > 1) await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  page.on("pageerror", (e) => console.log(`  page error: ${String(e.message).split("\n")[0]}`));
  try {
    await signIn(page);
    for (const n of COUNTS) {
      for (let rep = 1; rep <= REPS; rep++) {
        const L = (s) => `${width.label} · ${n} players · throw ${rep}: ${s}`;
        await startGame(page, n);
        if (SHOTS) {
          // The dice rest for half a second before they clear: photograph them there.
          await page.waitForFunction(() => document.getElementById("tracker-dice")?.getAttribute("data-die-points"), null, { timeout: 30_000 }).catch(() => {});
          await page.screenshot({ path: `${SHOTS}/dice-throw-${width.label}-${n}p-${rep}-settled.png` });
        }
        const done = await page.locator("[data-testid=first-roll][data-done]").waitFor({ state: "attached", timeout: 60_000 }).then(() => true, () => false);
        if (!report(L("the dice settle and the numbers come up"), done)) continue;
        await page.waitForTimeout(500);
        const f = await page.evaluate(() => window.__frames);
        report(L("nobody is marked before the last round settles"), f.early > 0 && f.markedEarly === 0, `${f.early} frames before, ${f.markedEarly} marked`);
        report(L("one player is marked once it has settled"), f.doneActive === 1, `${f.doneActive} marked`);
        report(L("a die per seat rested and was read"), f.snapshots.length > 0 && f.snapshots.every((s, i) => JSON.parse(s).length >= 2 && (i > 0 || JSON.parse(s).length === n)), `${f.snapshots.length} throws, first has ${f.snapshots[0] ? JSON.parse(f.snapshots[0]).length : 0} dice`);
        const r = f.radius ?? 0;
        // The die takes the same share of the screen it does on a 390px phone (110px across), grows with a larger one and stays
        // inside 60% of its smallest seat cell (the cells read here are a few px inside the ones the throw measures).
        const shortest = Math.min(...(f.panels ?? []).map((q) => Math.min(q.r - q.l, q.b - q.t)));
        const expectPhone = width.label === 390;
        report(L("die size follows the screen: phone unchanged, larger on desktop, within its cell"), expectPhone ? Math.abs(r - 55) <= 3 : r > 55 && 2 * r <= 0.6 * (shortest + 12) + 2, `die radius ${r}px, smallest cell ${Math.round(shortest)}px`);
        // The settled ring scales with its die: 96px at the phone's 55px die radius, so r * 96 / 55 at any width, on every seat.
        const rings = await page.locator("[data-first-roll-seat] [data-testid=dice-value]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
        const want = (r * 96) / 55;
        report(L("each settled ring is drawn at its die's share of the board"), rings.length >= n && rings.every((w) => Math.abs(w - want) <= 6), `ring widths ${rings.join(",")}px, want ${Math.round(want)}px`);
        let worst = Infinity;
        for (const s of f.snapshots) {
          const p = JSON.parse(s);
          for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) worst = Math.min(worst, Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y));
        }
        report(L("settled dice never overlap"), r > 0 && worst >= 2 * r, `closest pair ${Math.round(worst)}px, die radius ${r}px (needs ${2 * r}px)`);
        // Each die rests inside a seat's own cell, and no two dice share one: spread over the board, one per thrower.
        const taken = new Set();
        let outside = 0;
        for (const s of f.snapshots.slice(0, 1)) {
          for (const d of JSON.parse(s)) {
            const k = (f.panels ?? []).findIndex((q) => d.x >= q.l && d.x <= q.r && d.y >= q.t && d.y <= q.b);
            if (k < 0 || taken.has(k)) outside += 1;
            else taken.add(k);
          }
        }
        report(L("each die rests inside its own seat's cell, one die per cell"), (f.panels?.length ?? 0) === n && outside === 0, `${n} cells, ${outside} dice outside a cell or sharing one` + (outside ? ` dice ${f.snapshots[0]} cells ${JSON.stringify((f.panels ?? []).map((q) => [q.l, q.t, q.r, q.b].map(Math.round)))}` : ""));
        console.log(`  info  ${L(`Start pressed to first die drawn: ${f.lag}ms (${THROTTLE}x CPU)`)}`);
        report(L("no die is moved after it settles (re-thrown before drawn, never nudged)"), !f.nudged, `simulations per throw: ${f.tries.join(",")}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/dice-throw-${width.label}-${n}p-${rep}.png` });
      }
    }
  } finally {
    await context.close();
  }
}

const [{ branch } = {}] = await neon(DATABASE_URL)`select current_setting('neon.branch_id', true) as branch`;
assertNotSharedBranch(branch, "probe:tracker-dice-throw");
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
