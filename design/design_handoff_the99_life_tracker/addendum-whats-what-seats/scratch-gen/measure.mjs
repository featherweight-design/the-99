import { chromium } from "playwright"; import { writeFileSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs"; import * as F from "./fix.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd();
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", woff2: "font/woff2" };
const b = await chromium.launch();
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  const seats = s.seats.map((k) => F.SEATS[k]);
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix: { seats, log: F.light(seats.filter((x) => x.seat).map((x) => x.seat)), layout: s.layout }, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h } });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + new URL(r.request().url()).pathname; existsSync(path) ? r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()], body: readFileSync(path) }) : r.fulfill({ status: 404 }); });
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector("[data-testid=first-roll] > button")?.click()); await p.waitForTimeout(300);
  const out = await p.evaluate(() => { const R = (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
    const o = {}; for (const k of ["tracker-spine","strip-round","strip-monarch","strip-initiative","strip-day","strip-dice","strip-undo","strip-menu","end-turn"]) o[k] = R(`[data-testid=${k}]`);
    o.foot = R('[data-testid=tracker-panel][data-pane=foot]'); o.panels = [...document.querySelectorAll('[data-testid=tracker-panel]')].map(e=>{const r=e.getBoundingClientRect();return [e.dataset.seat,e.dataset.pane,...[r.x,r.y,r.width,r.height].map(Math.round)]}); return o; });
  console.log(s.id, s.layout, JSON.stringify(out));
  await p.close();
}
await b.close();
