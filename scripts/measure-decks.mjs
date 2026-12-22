// Times every deck of the timing account on a DEPLOYED app, production included (Hugh, 2026-12-22): when the card list is
// drawn and when the server has sent the whole page. Run by `.github/workflows/measure-decks.yml` alone, because the sign-in
// needs the identity token GitHub signs for that workflow (`src/lib/measure/`). docs/agents/measure.md, "Timing production".
//
// It opens `/decks` and the decks linked from it, and presses nothing. What a visit writes for any reader it writes for this
// account. PostHog and Sentry never hear from the browser, so a run is in no visitor count.
//
// THE LOG IS PUBLIC, as the repository is: decks are numbered, never named, and no id, ticket or cookie is printed. The
// request id beside each load finds its `[perf]` line in Vercel's logs (PERF_TIMING=1 there), which says which read was slow.
import { appendFileSync } from "node:fs";
import { mark, median, table } from "./lib/measure-decks-lib.mjs";
import { BASE, ROUNDS, TIMEOUT, launch, requestId, signIn } from "./lib/measure-session.mjs";

const browser = await launch();
let failed = 0;
try {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const home = await signIn(context);

  await home.goto(`${BASE}/decks`, { waitUntil: "load", timeout: TIMEOUT });
  const decks = await home.evaluate(() => [...new Set(
    [...document.querySelectorAll('a[href^="/decks/"]')]
      .map((a) => new URL(a.href).pathname)
      .filter((p) => /^\/decks\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(p)),
  )].sort());
  if (decks.length === 0) throw new Error("The timing account has no decks to open.");

  await context.addInitScript(mark);
  const loads = decks.map(() => []);
  // Round by round, so one slow minute touches every deck once rather than one deck every time.
  for (let round = 0; round < ROUNDS; round += 1) {
    for (const [i, path] of decks.entries()) {
      const page = await context.newPage();
      try {
        const response = await page.goto(`${BASE}${path}`, { waitUntil: "commit", timeout: TIMEOUT });
        if (response?.status() !== 200) throw new Error(`answered ${response?.status()}`);
        const at = await page.waitForFunction(() => {
          const nav = performance.getEntriesByType("navigation")[0];
          return window.__listAt && nav?.responseEnd ? { first: nav.responseStart, list: window.__listAt, full: nav.responseEnd } : null;
        }, null, { timeout: TIMEOUT, polling: 50 }).then((h) => h.jsonValue());
        const id = await requestId(response);
        loads[i].push(at);
        console.log(`round ${round + 1} deck ${i + 1}: first byte ${Math.round(at.first)} list ${Math.round(at.list)} full ${Math.round(at.full)} request ${id}${response.request().redirectedFrom() ? " redirected" : ""}`);
      } catch (error) {
        failed += 1;
        // The message can quote the address, which holds the deck's id.
        console.log(`round ${round + 1} deck ${i + 1}: FAILED ${String(error.message).split("\n")[0].replaceAll(path, "/decks/[id]")}`);
      } finally {
        await page.close();
      }
    }
  }
  const count = loads.flat().length;
  const later = loads.flatMap((l) => l.slice(1));
  const summary = `### Decks on ${BASE}\n\n${decks.length} decks, ${count} loads, ${failed} failed. After each deck's first load: median card list ${median(later.map((l) => l.list)) ?? "-"} ms, `
    + `median full page ${median(later.map((l) => l.full)) ?? "-"} ms.\n\n${table(loads)}\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
} finally {
  await browser.close();
}
if (failed > 0) process.exitCode = 1;
