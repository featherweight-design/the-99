// node shot.mjs <tree> <specs.json> [filter]
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs"; import * as F from "./fix.mjs";
const [tree, specFile, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const specs = JSON.parse(readFileSync(specFile, "utf8")); const G = "/home/user/w2"; mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2" };
const b = await chromium.launch();
for (const s of specs) {
  if (only && !only.test(s.id)) continue;
  let fix = { ...s.fix, tree, w: s.w };
  if (s.track) {
    const seats = s.track.seats.map((k) => F.SEATS[k]);
    const others = seats.filter((x) => x.seat !== 0).map((x) => x.seat);
    const log = typeof s.track.log === "string" ? F[s.track.log](others) : s.track.log;
    fix = { ...fix, kind: "track", seats, log: [...log, ...(s.track.more ?? [])], layout: s.track.layout };
  }
  writeFileSync(`${G}/out/${tree}-${s.id}.html`, page({ fix, css: tree + ".css", js: tree + ".js" }));
  const p = await b.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2, reducedMotion: s.motion ? "no-preference" : "reduce", hasTouch: s.w < 1000 || !!s.track });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  p.on("pageerror", (e) => console.log("ERR", s.id, e.message));
  if (s.track) await p.addInitScript(() => { try { localStorage.setItem("the99.tracker.guide", "seen"); } catch {} });
  await p.goto(`http://app.local/${tree}-${s.id}.html`);
  if (s.theme) await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, s.theme);
  await p.waitForTimeout(800);
  if (s.track) {
    await p.evaluate(() => document.querySelector("[data-testid=first-roll] > button")?.click()); await p.waitForTimeout(300);
    await p.addStyleTag({ content: "[data-seat-notice-stack]{display:none !important}" });
    for (let i = 0; i < 2; i++) { if (await p.locator("[data-testid=whats-what]").count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(300); } }
  }
  for (const st of s.steps ?? []) {
    if (st.click) await p.locator(st.click).first().click({ force: true });
    if (st.taps) { for (let i = 0; i < st.taps.n; i++) { await p.locator(st.taps.sel).first().click({ force: true }); await p.waitForTimeout(90); } }
    if (st.key) await p.keyboard.press(st.key);
    if (st.js) await p.evaluate(st.js);
    await p.waitForTimeout(st.wait ?? 400);
  }
  if (!s.keepFocus) await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.waitForTimeout(400);
  if (s.motion) await p.evaluate(() => document.getAnimations().forEach((a) => { if (a.animationName === "pending-sweep") { a.pause(); a.currentTime = 1160; } else if (a.animationName === "busy-edge-sweep") { a.pause(); a.currentTime = 520; } else { try { a.finish(); } catch {} } }));
  await p.waitForTimeout(80); if (process.env.DBG) console.log(await p.evaluate(() => { const e = document.querySelector("[data-testid=result-undo]"); return e ? [e.getAttribute("aria-busy"), getComputedStyle(e).backgroundPosition, document.getAnimations().map(a=>a.animationName+":"+a.currentTime+":"+a.playState).join(",")] : null; }));
  for (const z of s.zooms ?? []) {
    const loc = p.locator(z.sel).nth(z.nth ?? 0);
    if (!(await loc.count())) { console.log("NOZOOM", s.id, z.sel); continue; }
    const r = await loc.boundingBox(); const pd = z.pad ?? 16; const vw = s.w, vh = s.h;
    const x = Math.max(0, r.x - pd), y = Math.max(0, r.y - pd);
    await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}--${z.name}.png`, clip: { x, y, width: Math.min(vw - x, r.width + 2 * pd), height: Math.min(vh - y, r.height + 2 * pd) } });
  }
  await p.screenshot({ path: `${G}/out/shots/${tree}-${s.id}.png`, ...(s.clip ? { clip: s.clip } : {}), fullPage: !!s.full });
  await p.close(); console.log("shot", s.id);
}
await b.close();
