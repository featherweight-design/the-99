// node gap.mjs <tree> [cpuRate]: max gap (bar top - header bottom) per frame during header return
import { chromium } from "playwright"; import { readFileSync, existsSync, writeFileSync } from "node:fs";
const [tree, rate] = process.argv.slice(2); const G = process.cwd();
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", jpg: "image/jpeg", woff2: "font/woff2" };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
await p.route("http://app.local/**", (r) => { const f = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(f)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[f.split(".").pop()] ?? "application/octet-stream", body: readFileSync(f) }); });
const html = readFileSync(G + "/out/film.html", "utf8").replace(/p(base|prop)\.js/, `p${tree}.js`).replace(/(base|prop)\.css/, `${tree}.css`);
writeFileSync(G + "/out/gap.html", html);
if (rate) { const c = await p.context().newCDPSession(p); await c.send("Emulation.setCPUThrottlingRate", { rate: +rate }); }
await p.goto("http://app.local/gap.html"); await p.waitForTimeout(1500);
await p.mouse.move(195, 400);
for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(60); }
await p.waitForTimeout(900);
await p.evaluate(() => { window.__g = []; const t0 = performance.now(); const h = document.querySelector("header[data-quick-return]"), bar = document.querySelector("[data-deck-tabs-bar]");
  const f = () => { const hb = h.getBoundingClientRect().bottom, bt = bar.getBoundingClientRect().top; window.__g.push([Math.round(performance.now() - t0), Math.round(hb), Math.round(bt)]); if (performance.now() - t0 < 700) requestAnimationFrame(f); }; requestAnimationFrame(f); });
await p.mouse.wheel(0, -40);
await p.waitForTimeout(900);
if (process.env.AWAY) { await p.evaluate(() => { window.__g = []; const t0 = performance.now(); const h = document.querySelector("header[data-quick-return]"), bar = document.querySelector("[data-deck-tabs-bar]"); const f = () => { window.__g.push([Math.round(performance.now() - t0), Math.round(h.getBoundingClientRect().bottom), Math.round(bar.getBoundingClientRect().top)]); if (performance.now() - t0 < 700) requestAnimationFrame(f); }; requestAnimationFrame(f); }); await p.mouse.wheel(0, 60); await p.waitForTimeout(900); }
const g = await p.evaluate(() => window.__g);
const gaps = g.map(([t, hb, bt]) => [t, bt - hb]).filter(([, d]) => d !== 0);
console.log(tree, "rate", rate ?? 1, "max gap", Math.max(0, ...gaps.map((x) => x[1])), "min", Math.min(0, ...gaps.map((x) => x[1])), JSON.stringify(gaps.slice(0, 12)));
await b.close();
