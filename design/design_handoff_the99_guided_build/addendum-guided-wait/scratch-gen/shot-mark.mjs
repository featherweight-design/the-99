import { chromium } from "playwright"; import { readFileSync, existsSync } from "node:fs";
const G = process.cwd(); const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", woff2: "font/woff2" };
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome" });
const clean = async (p) => { await p.evaluate(() => { const c = document.querySelector("[data-proto-controls]"); if (c) c.style.display = "none"; document.activeElement?.blur(); }); await p.mouse.move(1, 1); await p.waitForTimeout(300); };
const show = async (p) => p.evaluate(() => { const c = document.querySelector("[data-proto-controls]"); if (c) c.style.display = ""; });
for (const [w, h] of [[390, 1400], [1300, 1100]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 1000, reducedMotion: "reduce" });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + new URL(r.request().url()).pathname; if (!existsSync(path)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()], body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto("http://app.local/live.html"); await p.waitForTimeout(1500);
  await p.locator("button", { hasText: "4×" }).click(); await p.waitForTimeout(22000); await p.locator("button", { hasText: "1×" }).click(); await clean(p);
  await p.screenshot({ path: `${G}/out/shots/gw-gdone2-${w}.png`, fullPage: true }); await show(p);
  await p.locator("[data-guided-page] button", { hasText: "Open Zimone" }).click(); await p.waitForTimeout(800); await clean(p);
  await p.screenshot({ path: `${G}/out/shots/gw-mark-${w}.png` });
  await p.locator('button[aria-label="Actions for Zimone"]:visible').first().click(); await p.waitForTimeout(800);
  await p.evaluate(() => { const c = document.querySelector("[data-proto-controls]"); if (c) c.style.display = "none"; }); await p.mouse.move(1, 1);
  await p.screenshot({ path: `${G}/out/shots/gw-menu-${w}.png` });
  await p.locator("[data-guided-overview-row]:visible").first().click(); await p.waitForTimeout(800); await clean(p);
  await p.screenshot({ path: `${G}/out/shots/gw-revisit-${w}.png` }); console.log("ok", w);
}
await b.close();
