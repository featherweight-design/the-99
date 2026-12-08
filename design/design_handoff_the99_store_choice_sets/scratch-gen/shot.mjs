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
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: s.motion ? "no-preference" : "reduce", hasTouch: s.w < 1000 });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message)); p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", s.id, m.text().slice(0, 200)));
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(600);
  for (const c of s.click ?? []) { await p.locator(c).first().click({ force: true }); await p.waitForTimeout(350); }
  for (const [sel, text, nth] of s.fill ?? []) { await p.locator(sel).nth(nth ?? 0).fill(text); await p.waitForTimeout(200); }
  for (const [sel, text, nth] of s.type ?? []) { const l = p.locator(sel).nth(nth ?? 0); await l.click(); await p.keyboard.press("End"); await p.keyboard.press("Control+End"); await p.keyboard.type(text); await p.waitForTimeout(200); }
  if (s.scroll) await p.evaluate(() => { const d = document.querySelector('[role=dialog] .overflow-y-auto'); if (d) d.scrollTop = d.scrollHeight; });
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  if (s.focus) { await p.evaluate(() => { const t = document.querySelector('textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); }
  if (s.js) await p.evaluate(s.js);
  if (s.scrollTo) { await p.evaluate((sel) => { const e = document.querySelector(sel); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90); }, s.scrollTo); await p.waitForTimeout(300); }
  if (s.press) { const l = p.locator(s.press).first(); await l.scrollIntoViewIfNeeded(); const bb = await l.boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(120); }
  await p.waitForTimeout(s.press ? 0 : 450);
  if (s.motion) await p.evaluate(() => document.getAnimations().forEach((a) => { if (a.animationName === "pending-sweep") { a.pause(); a.currentTime = 1160; } }));
  await p.waitForTimeout(50);
  report[s.id] = await p.evaluate(() => { const n = document.querySelector("nav[aria-label]"); return n ? { sw: n.scrollWidth, cw: n.clientWidth, kids: [...n.children].map((c) => [c.textContent.trim() || c.getAttribute("aria-label"), Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)]) } : null; });
  let clip = s.clip;
  if (false) { const r = await p.evaluate(() => { const b = document.querySelector("[role=dialog]").getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }); clip = { x: Math.max(0, r.x - 40), y: Math.max(0, r.y - 40), width: r.width + 80, height: r.height + 80 }; }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png`, ...(clip ? { clip } : {}) });
  await p.close(); console.log("shot", s.id);
}
writeFileSync(G + "/out/report-" + tree + ".json", JSON.stringify(report, null, 1)); await b.close();
