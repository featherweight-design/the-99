// node shot2.mjs <tree> <specs.json> [filter]: boards for the playtest addendum. Each spec: seats, layout, w, h, log (light|rad),
// turns (false = off), nogame (setup), act: list of steps run before the shot.
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs"; import * as F from "./fix.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const serveLocal = (p) => p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
const b = await chromium.launch();
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  const seats = s.seats.map((k) => F.SEATS[k]);
  const others = seats.filter((x) => x.seat !== 0).map((x) => x.seat);
  const fix = { seats, log: F[s.log ?? "light"](others), layout: s.layout, turns: s.turns, nogame: s.nogame };
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: s.motion ? "no-preference" : "reduce", hasTouch: true });
  await serveLocal(p); p.on("pageerror", (e) => console.log("ERR", s.id, e.message));
  await p.addInitScript(() => { try { localStorage.setItem("the99.tracker.guide", "seen"); } catch {} });
  await p.goto(`http://app.local/${tree}-${s.id}.html`); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector("[data-testid=first-roll] > button")?.click()); await p.waitForTimeout(300);
  await p.addStyleTag({ content: "[data-seat-notice-stack]{display:none !important}" });
  // close the guide if it opened
  for (let i = 0; i < 2; i++) { if (await p.locator("[data-testid=whats-what]").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(300); } }
  await p.waitForTimeout(700);
  for (const a of s.act ?? []) {
    if (a.click) { await p.locator(a.click).first().click({ force: true }); await p.waitForTimeout(a.wait ?? 250); }
    if (a.taps) { for (let i = 0; i < a.taps.n; i++) { await p.locator(a.taps.sel).first().click({ force: true }); await p.waitForTimeout(90); } }
    if (a.freeze !== undefined) await p.evaluate((t) => document.getAnimations().forEach((x) => { x.pause(); x.currentTime = t; }), a.freeze);
    if (a.wait && !a.click) await p.waitForTimeout(a.wait);
  }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png` });
  await p.close(); console.log("shot", s.id);
}
await b.close();
