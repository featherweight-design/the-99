import { chromium } from "playwright"; import { readFileSync, existsSync } from "node:fs";
const G = process.cwd(); const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", woff2: "font/woff2" };
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome" });
for (const [w, h, id] of [[390, 844, "dp-390"], [1300, 800, "dp-1300"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 1000, reducedMotion: "reduce" });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + new URL(r.request().url()).pathname; if (!existsSync(path)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()], body: readFileSync(path) }); });
  await p.goto("http://app.local/live.html"); await p.waitForTimeout(1500);
  await p.locator("button", { hasText: "4×" }).click(); await p.waitForTimeout(8000);
  await p.locator("button", { hasText: "1×" }).click();
  await p.locator("[role=dialog] button[aria-label]").first().click(); await p.waitForTimeout(600);
  await p.evaluate(() => { document.querySelector("[data-proto-controls]")?.remove(); document.activeElement?.blur(); });
  await p.mouse.move(1, 1); await p.waitForTimeout(300);
  await p.screenshot({ path: `${G}/out/shots/gw-${id}.png` });
}
await b.close();
