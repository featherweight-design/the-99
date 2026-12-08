// node shot.mjs <tree> <specs.json> [filter]
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const b = await chromium.launch();
const report = {};
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix: { ...s.fix, w: s.w, wide: s.w >= 1000 }, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: "reduce", hasTouch: s.w < 1000 });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message)); p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", s.id, m.text().slice(0, 200)));
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(600);
  for (const c of s.click ?? []) { await p.locator(c).first().click({ force: true }); await p.waitForTimeout(350); }
  if (s.js) await p.evaluate(s.js);
  await p.waitForTimeout(250);
  report[s.id] = await p.evaluate(() => [...document.querySelectorAll("[data-chip-row]")].map((r) => ({ row: r.getAttribute("data-chip-row"), w: [...r.children].map((c) => Math.round(c.getBoundingClientRect().width)) })));
  let clip = s.clip;
  if (s.around) { const r = await p.evaluate(() => { const g = [...document.querySelectorAll('[role=group]')].find((x) => x.querySelector('[role=switch]') && x.getBoundingClientRect().width > 0); const b = g.getBoundingClientRect(); return { y: b.y, h: b.height }; }); const y = Math.max(0, r.y - s.around[0]); clip = { x: 0, y, width: s.w, height: Math.min(s.h - y, r.h + s.around[0] + s.around[1]) }; }
  if (s.dialog) { const r = await p.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog]')].pop(); const b = d.getBoundingClientRect(); return { y: b.y, h: b.height }; }); const y = Math.max(0, r.y - 8); clip = { x: 0, y, width: s.w, height: Math.min(s.h - y, r.h + 8) }; }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png`, ...(clip ? { clip } : {}) });
  await p.close(); console.log("shot", s.id);
}
writeFileSync(G + "/out/report-" + tree + ".json", JSON.stringify(report, null, 1)); await b.close();
