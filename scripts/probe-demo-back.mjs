// probe:demo-back: the landing's Try it demo, signed out, pressed in a real browser at 390x844 and 1300x900.
//
// The claim: from Step 2, a press on a commander's row leaves for its page, and the browser's Back returns to the
// demo dialog at Step 2 (not Step 1). A second Back then steps the dialog back to Step 1, so the dialog's own entry
// still works after the return.
//
// Why it needs an engine: the bug lived in the order two popstate listeners ran in. The router put the landing back and the
// demo reopened its dialog from `?demo=step-1` inside the same pop, and the dialog's own listener then took that pop as its
// Back (one step back). jsdom has no router and no traversal.
//
// READ-ONLY and signed out. The dev server must draw the landing with commander links: PUBLIC_LANDING_ENABLED and
// PUBLIC_PAGES_ENABLED on (an app-wide `flag_overrides` row on a scratch branch; docs/probes.md).
//
//   PROBE_BASE=http://localhost:3361 pnpm probe:demo-back
import { chromium } from "playwright";

const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}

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

const stepLabel = (page) => page.locator("[data-testid=demo-step]").first().textContent({ timeout: 30_000 });
const demoParam = (page) => new URL(page.url()).searchParams.get("demo");

const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: w.width, height: w.height },
      serviceWorkers: "block",
      isMobile: w.phone,
      hasTouch: w.phone,
    });
    const page = await context.newPage();
    try {
      await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      const startButton = page.locator("[data-testid=demo-start]");
      await startButton.waitFor({ timeout: 120_000 });
      if (w.phone) await startButton.tap();
      else await startButton.click();
      await page.locator("[data-testid=demo-dialog]").waitFor({ timeout: 60_000 });
      await page.locator("[data-testid=demo-next]").click();
      await page.waitForFunction(() => new URL(location.href).searchParams.get("demo") === "step-1", null, { timeout: 30_000 });
      const before = (await stepLabel(page))?.trim();

      const row = page.locator("[data-testid=demo-dialog] a[href^='/commander/']").first();
      await row.waitFor({ timeout: 30_000 });
      if (w.phone) await row.tap();
      else await row.click();
      await page.waitForURL(/\/commander\//, { timeout: 120_000 });

      await page.goBack();
      await page.locator("[data-testid=demo-dialog]").waitFor({ timeout: 60_000 });
      // Let the reopen and any stray step-back settle: the bug moved the dialog a moment after it drew at Step 2.
      await page.waitForTimeout(1500);
      const after = (await stepLabel(page))?.trim();
      check(w.name, "Back from a commander's page returns to Step 2", after === before && demoParam(page) === "step-1", `before="${before}" after="${after}" demo=${demoParam(page)}`);

      await page.goBack();
      await page.waitForFunction(() => new URL(location.href).searchParams.get("demo") === "step-0", null, { timeout: 15_000 }).catch(() => {});
      const second = (await stepLabel(page).catch(() => ""))?.trim();
      const dialogUp = await page.locator("[data-testid=demo-dialog]").count();
      check(w.name, "a second Back steps the dialog to Step 1", dialogUp === 1 && demoParam(page) === "step-0", `step="${second}" demo=${demoParam(page)} dialog=${dialogUp}`);
    } catch (error) {
      check(w.name, "the run reached its checks", false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures > 0 || passes === 0 ? 1 : 0);
