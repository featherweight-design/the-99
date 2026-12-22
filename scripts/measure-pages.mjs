// Times the pages of a DEPLOYED app, production included, as the timing account (Hugh, 2026-12-22: "measure the entire
// application so we have benchmarks"): each page opened by its address, then presses between the main ones. The deck half is
// `measure-decks.mjs`; both run from `.github/workflows/measure-decks.yml` alone. docs/agents/measure.md, "Timing production".
//
// It presses links and nothing else. What a visit writes for any reader it writes for this account.
//
// Not timed: what the timing account has none of (a friend's pages, a table, a trade, an upload's receipt, Admin), one-off pages
// (a deck's version changes and import, a set's release page, a shared deck link, a lore story), and the legal pages.
//
// THE LOG IS PUBLIC: a page is named by what it is, a deck, set or commander by its number, and no address found on a page,
// id, ticket or cookie is printed. The request id beside each load finds its `[perf]` lines in Vercel's logs.
import { appendFileSync } from "node:fs";
import { LINKED, PAGES, PRESSES, table, watch } from "./lib/measure-pages-lib.mjs";
import { BASE, ROUNDS, TIMEOUT, launch, requestId, signIn } from "./lib/measure-session.mjs";

const PHONE = process.env.MEASURE_WIDTH === "phone";
/** What a list page does once drawn (prefetches, art) is let settle before a press, as it would be under a reader's eyes. */
const SETTLE = 1500;
const CLOSED = "not open to this account";

const browser = await launch();
let failed = 0;
try {
  const context = await browser.newContext(PHONE
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1300, height: 900 } });
  const home = await signIn(context);
  await context.addInitScript(watch);

  const open = async (page, path) => {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "commit", timeout: TIMEOUT });
    // A page switched off for this account. A streamed page has already answered 200 by then, so the drawn view is asked too.
    if (response?.status() === 404) throw new Error(CLOSED);
    if (response?.status() !== 200) throw new Error(`answered ${response?.status()}`);
    const at = await page.waitForFunction(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return window.__drawnAt && nav?.responseEnd ? { first: nav.responseStart, drawn: window.__drawnAt, full: nav.responseEnd } : null;
    }, null, { timeout: TIMEOUT, polling: 50 }).then((h) => h.jsonValue());
    const { lost, landed } = await page.evaluate(() => ({ lost: document.querySelector("[data-not-found-fan]") !== null, landed: location.pathname }));
    if (lost) throw new Error(CLOSED);
    return { ...at, request: await requestId(response), moved: landed !== new URL(path, BASE).pathname };
  };

  const pages = PAGES.map(([label, path]) => ({ label, path, loads: [] }));
  for (const { label, from, like, take } of LINKED) {
    await open(home, from);
    // The list can stream in after the page's own content counts as drawn, so wait for a link to it before reading them.
    await home.waitForFunction((pattern) => [...document.querySelectorAll("main a[href]")]
      .some((a) => new URL(a.href).origin === location.origin && new RegExp(pattern).test(new URL(a.href).pathname)), like, { timeout: 10_000 }).catch(() => {});
    const found = await home.evaluate((pattern) => [...new Set([...document.querySelectorAll("main a[href]")]
      .map((a) => new URL(a.href)).filter((u) => u.origin === location.origin && new RegExp(pattern).test(u.pathname))
      .map((u) => u.pathname))].sort(), like);
    if (found.length === 0) {
      failed += 1;
      console.log(`${label}: FAILED no link found`);
    }
    pages.push(...found.slice(0, take).map((path, i) => ({ label: `${label} ${i + 1}`, path, loads: [] })));
  }
  const presses = PRESSES.map((p) => ({ ...p, loads: [] }));

  const attempt = async (entry, name, run) => {
    const page = await context.newPage();
    try {
      await run(page);
    } catch (error) {
      if (error.message === CLOSED) {
        entry.closed = true;
        console.log(`${name}: ${CLOSED}`);
        return;
      }
      failed += 1;
      // The message can quote an address, which can hold an id.
      console.log(`${name}: FAILED ${String(error.message).split("\n")[0].replace(/(https:\/\/[a-z0-9.-]+)?\/[a-z][^\s"']*/gi, "<address>")}`);
    } finally {
      await page.close();
    }
  };

  // Round by round, so one slow minute touches every page once rather than one page every time.
  for (let round = 1; round <= ROUNDS; round += 1) {
    for (const entry of pages.filter((e) => !e.closed)) {
      await attempt(entry, `round ${round} ${entry.label}`, async (page) => {
        const at = await open(page, entry.path);
        entry.loads.push(at);
        console.log(`round ${round} ${entry.label}: first byte ${Math.round(at.first)} drawn ${Math.round(at.drawn)} full ${Math.round(at.full)} request ${at.request}${at.moved ? " redirected" : ""}`);
      });
    }
    for (const entry of presses) {
      await attempt(entry, `round ${round} press ${entry.label}`, async (page) => {
        await open(page, entry.from);
        await page.waitForLoadState("load", { timeout: TIMEOUT });
        await page.waitForTimeout(SETTLE);
        const like = entry.to ? `^${entry.to}$` : LINKED.find((l) => l.label === entry.linked).like;
        // The first such link a reader can see; a rail link is hidden on a phone and a tab-bar link on a desktop.
        const link = await page.evaluateHandle((pattern) => [...document.querySelectorAll("a[href]")].find((a) =>
          new URL(a.href).origin === location.origin && new RegExp(pattern).test(new URL(a.href).pathname)
          && !a.hasAttribute("data-notice-link") && a.checkVisibility({ visibilityProperty: true }) && a.getClientRects().length > 0), like);
        const target = link.asElement();
        if (!target) throw new Error("no link to press");
        await page.evaluate((path) => window.__arm(path), await target.evaluate((a) => new URL(a.href).pathname));
        await target.click({ timeout: 5_000 });
        const at = await page.waitForFunction(() => (window.__press?.drew ? window.__press : null), null, { timeout: TIMEOUT, polling: 50 })
          .then((h) => h.jsonValue());
        const load = { lit: at.lit - at.at, drawn: at.drew - at.at };
        entry.loads.push(load);
        console.log(`round ${round} press ${entry.label}: answered ${Math.round(load.lit)} drawn ${Math.round(load.drawn)}`);
      });
    }
  }

  const count = [...pages, ...presses].reduce((n, e) => n + e.loads.length, 0);
  const closed = pages.filter((e) => e.closed).map((e) => e.label).join(", ");
  const summary = `### ${BASE}, ${PHONE ? "phone" : "desktop"}: ${count} timings, ${failed} failed (ms)\n\nOpened by address\n\n`
    + `${table(pages.filter((e) => !e.closed), ["first", "full", "drawn"], ["first byte", "full page", "drawn"])}\n\n${closed ? `Not open to this account: ${closed}\n\n` : ""}Pressed from another page\n\n`
    + `${table(presses, ["lit", "drawn"], ["answered", "drawn"])}\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
} finally {
  await browser.close();
}
if (failed > 0) process.exitCode = 1;
