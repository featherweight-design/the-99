// node shot.mjs <tree> <specs.json> [filter]
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs"; import * as F from "./fix.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const serveLocal = (p) => p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const report = {};
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  const seats = s.seats.map((k) => F.SEATS[k]);
  const fix = { seats, log: F.light(seats.filter((x) => x.seat !== 0).map((x) => x.seat)), layout: s.layout };
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.scale ?? 2, reducedMotion: "reduce", hasTouch: true });
  await serveLocal(p); p.on("pageerror", (e) => console.log("ERR", s.id, e.message));
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector("[data-testid=first-roll] > button")?.click()); await p.waitForTimeout(400);
  await p.addStyleTag({ content: "[data-seat-notice-stack]{display:none !important}" });
  if (!s.noGuide) {
    if (!(await p.locator("[data-testid=whats-what]").count())) { await p.locator("[data-testid=strip-menu]").click({ force: true }); await p.waitForTimeout(250); await p.locator("[data-testid=strip-menu-guide]").click({ force: true }); }
    await p.waitForTimeout(500);
    report[s.id] = await p.evaluate(() => window.__wwAudit ? window.__wwAudit() : null);
  }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png` });
  await p.close(); console.log("shot", s.id);
}
writeFileSync(G + "/out/report-" + tree + ".json", JSON.stringify(report, null, 1)); await b.close();
