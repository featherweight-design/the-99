import { chromium } from "playwright"; import { writeFileSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, specFile] = process.argv.slice(2); const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = "/home/user/w3";
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", woff2: "font/woff2", jpg: "image/jpeg" };
const b = await chromium.launch();
for (const s of specs) {
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix: { ...s.fix, w: s.w }, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: "reduce", hasTouch: s.w < 1000 });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message));
  await p.goto(`http://app.local/${tree}-${s.id}.html`);
  if (s.theme) await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, s.theme);
  await p.waitForTimeout(700);
  for (const st of s.steps ?? []) { if (st.click) await p.locator(st.click).first().click({ force: true }); if (st.js) await p.evaluate(st.js); await p.waitForTimeout(300); }
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.waitForTimeout(200);
  const el = s.sel ? p.locator(s.sel).first() : null;
  if (el) { const r = await el.boundingBox(); const pd = s.pad ?? 0; await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png`, clip: { x: Math.max(0, r.x - pd), y: Math.max(0, r.y - pd), width: r.width + 2 * pd, height: r.height + 2 * pd } }); }
  else await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png` });
  await p.close(); console.log("shot", s.id);
}
await b.close();
