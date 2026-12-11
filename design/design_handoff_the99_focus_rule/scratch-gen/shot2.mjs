// node shot2.mjs <tree> [filter]  -> out/shots/<tree>-<w>-<target>-<state>.png + out/ring-<tree>.json
import { chromium } from "playwright"; import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, filt] = process.argv.slice(2); const only = filt ? new RegExp(filt) : null;
const G = process.cwd(); mkdirSync(G + "/out/shots", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", jpg: "image/jpeg", webp: "image/webp", png: "image/png", woff2: "font/woff2", svg: "image/svg+xml" };
const T = JSON.parse(readFileSync("targets.json", "utf8"));
const theme = process.env.THEME ?? "amonkhet";
const b = await chromium.launch(); const rep = {};
for (const w of [390, 1300]) {
  writeFileSync(`${G}/out/${tree}-${w}.html`, page({ fix: { w }, css: tree + ".css", js: tree + ".js" }).replace('data-theme="amonkhet"', `data-theme="${theme}"`));
  const ctx = await b.newContext({ viewport: { width: w, height: 1400 }, deviceScaleFactor: 2, hasTouch: w < 768, isMobile: false });
  for (const t of T) for (const state of ["rest", "held", "after", "key"]) {
    const id = `${w}-${t.id}-${state}`; if (only && !only.test(id)) continue;
    const p = await ctx.newPage();
    await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()], body: readFileSync(path) }); });
    p.on("pageerror", (e) => console.log("ERR", id, e.message));
    await p.goto(`http://app.local/${tree}-${w}.html`); await p.waitForTimeout(500);
    await p.evaluate(() => document.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); }, true));
    const el = p.locator(t.sel).nth(t.nth ?? 0); await el.scrollIntoViewIfNeeded();
    const bx = await el.boundingBox();
    if (state === "held" || state === "after") {
      await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.waitForTimeout(120);
      if (state === "after") { await p.mouse.up(); await p.mouse.move(2, 2); await p.waitForTimeout(250); }
    }
    if (state === "key") { await p.keyboard.press("Shift"); await el.evaluate((n) => n.focus()); await p.waitForTimeout(150); }
    rep[id] = await el.evaluate((n) => {
      const fv = n.matches(":focus-visible");
      let r = null;
      for (let e = n, i = 0; e && i < 4; e = e.parentElement, i++) {
        const cs = getComputedStyle(e); const bs = cs.boxShadow;
        if (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.outlineColor)) { const q = e.getBoundingClientRect(); const o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth); r = { by: e === n ? "self" : e.tagName, kind: "outline", w: Math.round(q.width + 2 * o), h: Math.round(q.height + 2 * o), off: cs.outlineOffset, color: cs.outlineColor }; break; }
        if (bs && bs !== "none" && /0px 0px 0px 2px/.test(bs)) { const q = e.getBoundingClientRect(); r = { by: e === n ? "self" : e.tagName, kind: "shadow", w: Math.round(q.width + 4), h: Math.round(q.height + 4) }; break; }
      }
      const q = n.getBoundingClientRect();
      return { fv, box: [Math.round(q.width), Math.round(q.height)], ring: r };
    });
    const sec = await p.locator(`[data-spec="${t.spec}"]`).boundingBox();
    await p.screenshot({ path: `${G}/out/shots/${tree}-${theme}-${id}.png`, clip: sec });
    await p.close();
  }
  await ctx.close();
}
writeFileSync(`${G}/out/ring-${tree}-${theme}.json`, JSON.stringify(rep, null, 1)); await b.close(); console.log("done", tree);
