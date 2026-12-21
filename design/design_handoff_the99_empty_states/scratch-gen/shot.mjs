// node shot.mjs <tree> <specs.json> [filter]
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
const report = {};
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix: { ...s.fix, w: s.w, wide: s.w >= 1000 }, css: tree + ".css", js: (process.env.JS ?? tree) + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: "reduce", hasTouch: s.w < 1000 });
  await p.route("http://app.local/**", (r) => { const u = new URL(r.request().url()); if (u.pathname === "/api/friend-spares") { const ids = (u.searchParams.get("ids") ?? "").split(","); const want = s.fix.spares ?? []; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ spares: ids.filter((i) => want.includes(i)).map((oracleId) => ({ oracleId, spare: 1, friend: { publicId: "f1", displayName: "Peter", commander: null, pods: [] } })) }) }); } const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message)); p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", s.id, m.text().slice(0, 200)));
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(600);
  if (s.pre) { await p.evaluate(s.pre); await p.waitForTimeout(200); }
  for (const c of s.click ?? []) { try { await p.locator(c).first().click({ force: true, timeout: 4000 }); } catch (e) { console.log("MISS", s.id, c); } await p.waitForTimeout(350); }
  if (s.type) { await p.keyboard.type(s.type); await p.waitForTimeout(150); }
  if (s.press) { await p.keyboard.press(s.press); await p.waitForTimeout(300); }
  if (s.post) { await p.evaluate(s.post); await p.waitForTimeout(250); }
  if (s.scroll) await p.evaluate(() => { const d = document.querySelector('[role=dialog] .overflow-y-auto'); if (d) d.scrollTop = d.scrollHeight; });
  await p.mouse.move(1, 1); if (!s.keepFocus) await p.evaluate(() => document.activeElement && document.activeElement.blur());
  if (s.focus) { await p.evaluate(() => { const t = document.querySelector('textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }); }
  if (s.js) await p.evaluate(s.js);
  await p.waitForTimeout(250);
  report[s.id] = await p.evaluate(() => { const n = document.querySelector("nav[aria-label]"); return n ? { sw: n.scrollWidth, cw: n.clientWidth, kids: [...n.children].map((c) => [c.textContent.trim() || c.getAttribute("aria-label"), Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)]) } : null; });
  let clip = s.clip;
  if (s.span) { const r = await p.evaluate(([a, z]) => { const find = (t) => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim() === t && n.parentElement.getBoundingClientRect().height > 0) return n.parentElement; return document.querySelector(t); }; const A = find(a), Z = find(z); A.scrollIntoView({ block: 'start' }); window.scrollBy(0, -20); const ra = A.getBoundingClientRect(), rz = Z.getBoundingClientRect(); return { y: ra.y, b: rz.bottom }; }, s.span); clip = { x: 0, y: Math.max(0, r.y - 14), width: s.w, height: r.b - r.y + 14 + (s.below ?? 40) }; }
  if (s.el) { const r = await p.evaluate((sel) => { const e = document.querySelector(sel); e.scrollIntoView({block:'center'}); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, s.el); const pad = s.pad ?? [16,16,16,16]; clip = { x: Math.max(0, r.x - pad[3]), y: Math.max(0, r.y - pad[0]), width: Math.min(s.w, r.width + pad[1] + pad[3]), height: r.height + pad[0] + pad[2] }; }
  if (false) { const r = await p.evaluate(() => { const b = document.querySelector("[role=dialog]").getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }); clip = { x: Math.max(0, r.x - 40), y: Math.max(0, r.y - 40), width: r.width + 80, height: r.height + 80 }; }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png`, ...(clip ? { clip } : {}) });
  await p.close(); console.log("shot", s.id);
}
writeFileSync(G + "/out/report-" + tree + ".json", JSON.stringify(report, null, 1)); await b.close();
