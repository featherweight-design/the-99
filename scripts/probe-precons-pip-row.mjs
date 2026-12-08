// The precon colour row draws what the Filters sheets draw below 768px: 44px pips at 10px gaps (40 at 8 under 390), never
// wrapping, with the sort trigger staying on the row's line; 768 and up keeps the wide 22px pips at 10px gaps. Signs in as the audit user,
// opens the list (/decks/precons) and the pick view (/decks/precons?pick=own) at 360, 390, 768 and 1300, and measures the pips,
// the gaps, the sort trigger and horizontal overflow. On main the phone row draws 22px pips in 44px slots, so the size checks
// miss and this exits 1. `PROBE_BASE=http://localhost:3231 node scripts/probe-precons-pip-row.mjs` (read-only; webpack dev:
// `pnpm dev --webpack`). PROBE_SHOTS=<dir> keeps each screen as a PNG.
// Needs a browser and the audit user (`E2E_AUDIT_USER_*`, `CLERK_SECRET_KEY`); never production. Exits 1 on any miss.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, E2E_AUDIT_USER_PASSWORD: PASSWORD } = requireEnv([
  "E2E_AUDIT_USER_EMAIL",
  "E2E_AUDIT_USER_PASSWORD",
  "CLERK_SECRET_KEY",
]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3002";
const WIDTHS = [360, 390, 768, 1300];
const ROUTES = [{ name: "list", path: "/decks/precons" }, { name: "pick", path: "/decks/precons?pick=own" }];

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_client_trust") {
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

// Runs in the page: the pips' boxes, the sort trigger and the overflow.
function read() {
  const group = document.querySelector("main [role=group]");
  const pips = [...(group?.querySelectorAll("button[role=switch]") ?? [])].map((b) => {
    const r = b.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, w: r.width, h: r.height };
  });
  const sortEl = [...document.querySelectorAll("main button")].find((b) => /^Sort/.test(b.getAttribute("aria-label") ?? b.textContent ?? ""));
  const s = sortEl?.getBoundingClientRect();
  const search = document.querySelector("main input[type=search], main input[type=text]")?.getBoundingClientRect();
  const g = group?.getBoundingClientRect();
  return {
    pips,
    group: g ? { left: g.left, right: g.right, top: g.top, bottom: g.bottom } : null,
    sort: s ? { left: s.left, right: s.right, top: s.top, bottom: s.bottom } : null,
    searchBottom: search ? search.bottom : null,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
}

function check(route, width, m) {
  const out = [];
  const add = (label, ok, detail) => out.push({ label: `${route.name} ${width}: ${label}`, ok, detail });
  add("five pips", m.pips.length === 5, `${m.pips.length}`);
  const phone = width < 768;
  // Only the list's row shares its line with the sort trigger, so only it takes the narrow step; the pick view's pips have their own line.
  const narrow = route.name === "list" && width < 390;
  const size = !phone ? 22 : narrow ? 40 : 44;
  const gap = !phone ? 10 : narrow ? 8 : 10;
  const round = (n) => Math.round(n * 10) / 10;
  add(`pips are ${size}px`, m.pips.length > 0 && m.pips.every((p) => Math.abs(p.w - size) < 0.6 && Math.abs(p.h - size) < 0.6), m.pips.map((p) => `${round(p.w)}x${round(p.h)}`).join(" "));
  const gaps = m.pips.slice(1).map((p, i) => round(p.left - m.pips[i].right));
  add(`gaps are ${gap}px`, gaps.length > 0 && gaps.every((g) => Math.abs(g - gap) < 0.6), gaps.join(" "));
  add("no horizontal overflow", m.overflow <= 0, `${m.overflow}px`);
  if (phone && m.group) {
    add("pips start inside the 16px gutter", m.group.left >= 15.5, `${round(m.group.left)}`);
    if (route.name === "list") {
      const sameLine = m.sort && Math.abs((m.sort.top + m.sort.bottom) / 2 - (m.group.top + m.group.bottom) / 2) < 6;
      add("sort trigger stays on the pips' line", Boolean(sameLine), JSON.stringify(m.sort));
      add("sort trigger clears the right gutter", Boolean(m.sort) && m.sort.right <= width - 16 + 1, m.sort ? `${round(m.sort.right)}` : "none");
      add("pips clear the sort trigger", Boolean(m.sort) && m.group.right <= m.sort.left, `${round(m.group.right)} vs ${m.sort ? round(m.sort.left) : "none"}`);
    } else {
      add("pips sit on their own line under the search", m.searchBottom !== null && m.group.top >= m.searchBottom, `${m.searchBottom === null ? "none" : round(m.searchBottom)} vs ${round(m.group.top)}`);
    }
  }
  return out;
}

// Presses the first pip (a client filter plus the address bar, nothing written), reads what lit looks like, and presses it off.
async function pressFirstPip(page) {
  const pip = page.locator("main [role=group] button[role=switch]").first();
  if ((await pip.getAttribute("aria-checked")) !== "false") throw new Error("first pip is not unlit before the press; the probe needs a clean URL");
  await pip.click();
  const lit = await pip.evaluate((b) => {
    const ring = getComputedStyle(b, "::before");
    const tick = b.querySelector("span[aria-hidden]");
    const pipBox = b.getBoundingClientRect();
    const tickBox = tick?.getBoundingClientRect();
    return {
      checked: b.getAttribute("aria-checked"),
      ringWidth: ring.borderTopWidth,
      ringInset: ring.top,
      tick: tick?.textContent ?? null,
      tickRightOfCentre: tickBox ? tickBox.left + tickBox.width / 2 > pipBox.left + pipBox.width / 2 : false,
      tickBelowCentre: tickBox ? tickBox.top + tickBox.height / 2 > pipBox.top + pipBox.height / 2 : false,
    };
  });
  await pip.click();
  return lit;
}

function checkLit(route, width, lit) {
  const out = [];
  const add = (label, ok, detail) => out.push({ label: `${route.name} ${width}: ${label}`, ok, detail });
  add("a lit pip is checked", lit.checked === "true", lit.checked);
  add("lit ring is 2px, held 4px outside the pip box", lit.ringWidth === "2px" && lit.ringInset === "-4px", `${lit.ringWidth} at ${lit.ringInset}`);
  add("lit pip carries the tick at four-thirty", lit.tick === "✓" && lit.tickRightOfCentre && lit.tickBelowCentre, JSON.stringify(lit));
  return out;
}

await clerkSetup();
const browser = await chromium.launch();
let failed = 0;
try {
  for (const width of WIDTHS) {
    const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
    await signIn(page);
    for (const route of ROUTES) {
      await page.goto(`${BASE}${route.path}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.waitForSelector("main [role=group] button[role=switch]", { timeout: 180_000 });
      // The width hook corrects after hydration; let it settle before measuring.
      await page.waitForTimeout(1500);
      if (process.env.PROBE_SHOTS) await page.screenshot({ path: `${process.env.PROBE_SHOTS}/${route.name}-${width}.png` });
      const lit = await pressFirstPip(page);
      for (const r of [...check(route, width, await page.evaluate(read)), ...checkLit(route, width, lit)]) {
        if (!r.ok) failed++;
        console.log(`${r.ok ? "ok  " : "FAIL"} ${r.label} (${r.detail})`);
      }
    }
    await page.context().close();
  }
} finally {
  await browser.close();
}
if (failed) {
  console.error(`probe-precons-pip-row: ${failed} check(s) failed`);
  process.exit(1);
}
console.log("probe-precons-pip-row: ok");
