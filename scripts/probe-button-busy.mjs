// probe:button-busy — a button that is waiting draws the busy edge along its bottom, never the diamond, at 390 and 1300.
//
// Hugh (2026-11-30): every button's busy state uses the bottom-border loader (`BusyEdge`, src/components/ui/pending-mark.tsx),
// the strip an in-page link draws while its navigation is out. Before this, three button families drew a diamond: the crown
// (`PendingMark`, through `PendingLabel`) on the commanders rack's Order trigger, the stand-ins Take button and the Retry
// buttons, and a 4px pip on a busy `SegmentedSwitch` segment (the deck list's Stats tab). This presses each one a reader can
// reach, with the request it starts held open, and reads the pressed control while it waits:
//  - the busy edge (`[data-busy-edge]`) is inside the control, fully opaque after its 120ms beat, and its strip sits on the
//    control's bottom edge (within 1.5px), spans its width and is at most 3px tall;
//  - no crown (`[data-pending-mark]`) and no pip (`.anim-pending-pip`) is drawn inside it;
//  - the label is still drawn (the control's text is unchanged and not transparent).
//
// Surfaces, each at 390 and 1300:
//   1. /decks, the `Stats` tab (SegmentedSwitch busy): its server action is held 4s.
//   2. /commanders/discover, the Order trigger: picking `Something new` from `Best fit` navigates; the RSC fetch is held 4s.
//   3. A deck's stand-ins sheet, `Take` (PendingLabel), opened from the ⇄ on an over-limit Shopping row: the Take server
//      action is held and then ABORTED, so nothing is written. Opportunistic: the first deck (of up to DECKS) with an
//      over-limit row; a run with none reports a SKIP.
// The Retry buttons render only on a degraded commanders banner, which the dev data does not produce; they draw through
// the same `PendingLabel` as Take, and retry-submit.test.tsx pins them.
//
// Read-only: the one write it could start (Take) is aborted in the browser before it leaves. Signs in as SWEEP_EMAIL
// (default the local-dev audit user). Point it at a dev server on local-dev.
//
//   PROBE_BASE=http://localhost:3352 pnpm probe:button-busy
//   PROBE_SHOTS=<dir> also photographs each control mid-wait.
//
// MUTATION: make `BusyEdge` draw `<PendingMark />` instead of its strip; every surface fails "edge on the bottom" and
// "no diamond".
import { join } from "node:path";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";
import { onPageRole } from "./lib/surface.mjs";

requireEnv(["CLERK_SECRET_KEY"]);
const EMAIL = process.env.SWEEP_EMAIL ?? "alpha-test+clerk_test@the99.app";
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHOTS = process.env.PROBE_SHOTS;
const DECKS = Number(process.env.DECKS ?? 8);
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`refusing PROBE_BASE ${BASE}: local dev only`);
if (!EMAIL.includes("+clerk_test")) throw new Error("SWEEP_EMAIL must be a +clerk_test address.");

const HOLD_MS = 4000;
const VIEWPORTS = [
  { tag: "390", width: 390, height: 844, isMobile: true, hasTouch: true },
  { tag: "1300", width: 1300, height: 900 },
];

let failures = 0;
let checks = 0;
function report(label, ok, saw) {
  checks += 1;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}: ${saw}`);
  if (!ok) failures += 1;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
        const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
        if (!factor?.emailAddressId) return "no email_code first factor";
        await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
        attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      }
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
}

/** Holds every request `match` accepts for HOLD_MS, then lets it through (or aborts it, when `abort`). */
async function hold(page, match, { abort = false } = {}) {
  const handler = async (route) => {
    if (!match(route.request())) return route.fallback();
    await new Promise((r) => setTimeout(r, HOLD_MS));
    if (abort) return route.abort().catch(() => {});
    return route.fallback().catch(() => {});
  };
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}
const isAction = (req) => req.method() === "POST" && !!req.headers()["next-action"];
const isRsc = (req) => req.method() === "GET" && req.headers()["rsc"] === "1";

/**
 * Reads the control mid-wait, polling in the page until the edge has finished its beat (or 2.5s pass), and reports what
 * it found. `selector` names the control; it must be unique on the page.
 */
async function readBusy(page, selector) {
  return page.evaluate(async (sel) => {
    const until = performance.now() + 2500;
    let last = null;
    while (performance.now() < until) {
      const el = document.querySelector(sel);
      if (el) {
        const edge = el.querySelector("[data-busy-edge]");
        const strip = edge?.querySelector(".pending-track")?.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        last = {
          busy: el.getAttribute("aria-busy"),
          edge: !!edge,
          opacity: edge ? Number(getComputedStyle(edge).opacity) : null,
          strip: strip ? { h: +strip.height.toFixed(2), w: +strip.width.toFixed(1), bottom: +strip.bottom.toFixed(1) } : null,
          box: { w: +box.width.toFixed(1), bottom: +box.bottom.toFixed(1) },
          crown: !!el.querySelector("[data-pending-mark]"),
          pip: !!el.querySelector(".anim-pending-pip"),
          text: el.textContent.trim(),
          icon: [...el.querySelectorAll("svg")].some((n) => n.getBoundingClientRect().width > 0 && Number(getComputedStyle(n).opacity) > 0),
          textHidden: [...el.querySelectorAll("*")].some(
            (n) => n.textContent.trim() !== "" && n.children.length === 0 && Number(getComputedStyle(n).opacity) === 0,
          ),
        };
        if (last.edge && last.opacity >= 0.99) return last;
        if (last.crown || last.pip) {
          await new Promise((r) => setTimeout(r, 200));
          return last;
        }
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return last;
  }, selector);
}

function judge(tag, name, s, idleText) {
  if (!s) return report(`${tag} ${name}: the control is on the page while it waits`, false, "control not found");
  report(`${tag} ${name}: says it is busy`, s.busy === "true", `aria-busy=${s.busy}`);
  const onEdge = s.edge && s.opacity >= 0.99 && s.strip && s.strip.h > 0 && s.strip.h <= 3
    && Math.abs(s.strip.bottom - s.box.bottom) <= 1.5 && s.strip.w >= s.box.w - 3;
  report(`${tag} ${name}: draws the busy edge on its bottom edge`, onEdge,
    `edge=${s.edge} opacity=${s.opacity} strip=${JSON.stringify(s.strip)} box=${JSON.stringify(s.box)}`);
  report(`${tag} ${name}: draws no diamond`, !s.crown && !s.pip, `crown=${s.crown} pip=${s.pip}`);
  if (idleText === "") report(`${tag} ${name}: keeps its icon drawn`, s.icon, `icon=${s.icon}`);
  else report(`${tag} ${name}: keeps its label drawn`, s.text.includes(idleText) && !s.textHidden,
    `text="${s.text}" hiddenText=${s.textHidden}`);
}

async function shot(page, selector, name) {
  if (!SHOTS) return;
  await page.locator(selector).first().screenshot({ path: join(SHOTS, `${name}.png`) }).catch(() => {});
}

async function statsTab(page, tag) {
  await page.goto(`${BASE}/decks`, { waitUntil: "networkidle" });
  const tab = onPageRole(page, "tab", "Stats").first();
  await tab.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  const release = await hold(page, isAction);
  await tab.click();
  const s = await readBusy(page, '[data-decks-view="stats"]');
  await shot(page, '[data-decks-view="stats"]', `stats-${tag}`);
  judge(tag, "Stats tab", s, "Stats");
  await release();
}

async function orderTrigger(page, tag) {
  await page.goto(`${BASE}/commanders/discover`, { waitUntil: "networkidle" });
  const trigger = page.getByRole("button", { name: /^Order · / }).first();
  await trigger.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  const name = await trigger.getAttribute("aria-label") ?? (await trigger.textContent());
  const idle = (await trigger.textContent()).trim();
  if (!/Best fit/.test(name)) {
    report(`${tag} Order trigger: starts on Best fit`, false, `trigger reads "${name}"`);
    return;
  }
  await trigger.evaluate((el) => el.setAttribute("data-probe-trigger", ""));
  await trigger.click();
  const release = await hold(page, isRsc);
  await page.getByRole("menuitemradio", { name: /^Something new/ }).first().click();
  const s = await readBusy(page, "[data-probe-trigger]");
  await shot(page, "[data-probe-trigger]", `order-${tag}`);
  // At phone width the trigger is an icon (no text); from md: it reads `Order · <order> ▾`.
  judge(tag, "Order trigger", s, idle.replace(/Best fit/, "Something new").replace(/[▾▴]/g, "").trim());
  await release();
}

async function takeButton(page, tag) {
  await page.goto(`${BASE}/decks`, { waitUntil: "networkidle" });
  const hrefs = await page.evaluate(() =>
    [...new Set([...document.querySelectorAll('main a[href^="/decks/"]')].map((a) => a.getAttribute("href"))
      .filter((h) => /^\/decks\/[0-9a-f-]{36}$/.test(h)))]);
  for (const href of hrefs.slice(0, DECKS)) {
    await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
    const shopping = onPageRole(page, "tab", /^Shopping/).first();
    if (!(await shopping.count())) continue;
    await shopping.click();
    // The ⇄ on an over-limit Shopping row opens that card's stand-ins.
    const door = page.locator('[data-testid="other-ways"]:has([data-testid="standin-glyph"]):visible').first();
    if (!(await door.waitFor({ timeout: 8000 }).then(() => true, () => false))) continue;
    await door.click();
    const sheet = page.getByTestId("stand-ins-sheet");
    const take = sheet.locator(':is([data-testid="stand-in-pick"], [data-testid="stand-in-row"]) button[aria-label]:visible', { hasText: /^Take$/ }).first();
    if (!(await take.waitFor({ timeout: 15_000 }).then(() => true, () => false))) continue;
    await take.evaluate((el) => el.setAttribute("data-probe-take", ""));
    const release = await hold(page, isAction, { abort: true });
    await take.click();
    const s = await readBusy(page, "[data-probe-take]");
    await shot(page, "[data-probe-take]", `take-${tag}`);
    judge(tag, "stand-ins Take", s, "Take");
    await release();
    return;
  }
  console.log(` SKIP  ${tag} stand-ins Take: no deck among the first ${DECKS} has an over-limit Shopping row`);
}

const browser = await chromium.launch();
try {
  await clerkSetup();
  for (const vp of VIEWPORTS) {
    const { tag, ...size } = vp;
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: !!size.isMobile, hasTouch: !!size.hasTouch, serviceWorkers: "block" });
    const page = await context.newPage();
    try {
      await signIn(page);
      for (const surface of [statsTab, orderTrigger, takeButton]) {
        try {
          await surface(page, `@${tag}`);
        } catch (error) {
          report(`@${tag} ${surface.name}`, false, String(error).split("\n")[0]);
        }
      }
    } finally {
      await context.close();
    }
  }
} catch (error) {
  console.error(String(error).split("\n")[0]);
  failures += 1;
} finally {
  await browser.close();
}
if (checks === 0) failures += 1;
console.log(failures === 0 ? `\nAll ${checks} checks passed.` : `\n${failures} check(s) failed of ${checks}.`);
process.exitCode = failures === 0 ? 0 : 1;
