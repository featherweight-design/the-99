// node shot.mjs <tree> <specs.json> [filter]
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const b = await chromium.launch();
const report = {};
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix: { ...s.fix, w: s.w, wide: s.w >= 1000 }, css: tree + ".css", js: tree + (s.jsx ? "-" + s.jsx : s.id.startsWith("m-") ? "-m" : "") + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, hasTouch: s.w < 1000 });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message)); p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", s.id, m.text().slice(0, 200)));
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(600);
  for (const c of s.click ?? []) { await p.locator(c).first().click({ force: true }); await p.waitForTimeout(350); }
  if (s.scroll) await p.evaluate(() => { const d = document.querySelector('[role=dialog] .overflow-y-auto'); if (d) d.scrollTop = d.scrollHeight; });
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  if (s.focus) { await p.evaluate(() => { const t = document.querySelector('textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); }
  if (s.js) await p.evaluate(s.js);
  if (s.hover) { await p.locator(s.hover).first().hover(); await p.waitForTimeout(900); }
  await p.waitForTimeout(250);
  report[s.id] = await p.evaluate(() => { const n = document.querySelector("nav[aria-label]"); return n ? { sw: n.scrollWidth, cw: n.clientWidth, kids: [...n.children].map((c) => [c.textContent.trim() || c.getAttribute("aria-label"), Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)]) } : null; });
  let clip = s.clip;
  if (false) { const r = await p.evaluate(() => { const b = document.querySelector("[role=dialog]").getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }); clip = { x: Math.max(0, r.x - 40), y: Math.max(0, r.y - 40), width: r.width + 80, height: r.height + 80 }; }
  if (s.full) { const H = await p.evaluate(() => document.documentElement.scrollHeight); await p.setViewportSize({ width: s.w, height: H }); await p.waitForTimeout(400); }
  if (s.sel) { const r = await p.evaluate((q) => { const e = document.querySelector(q); e.scrollIntoView(); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, width: b.width, height: b.height }; }, s.sel); const pad = s.pad ?? 12; clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: Math.min(s.w - Math.max(0, r.x - pad), r.width + 2 * pad), height: r.height + 2 * pad }; }
  if (s.measure) report[s.id] = await p.evaluate(s.measure);
  await p.screenshot({ fullPage: !!s.sel, path: `${G}/out/shots/${tree}-${s.id}.png`, ...(clip ? { clip } : {}) });
  await p.close(); console.log("shot", s.id);
}
writeFileSync(G + "/out/report-" + tree + ".json", JSON.stringify(report, null, 1)); await b.close();
