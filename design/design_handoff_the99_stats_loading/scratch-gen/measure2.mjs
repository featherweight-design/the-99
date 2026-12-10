import { chromium } from "playwright"; import { writeFileSync, readFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const T = process.env.TREE ?? "prop"; const G = process.cwd(); const b = await chromium.launch();
const MIME = { js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2", html: "text/html" };
for (const w of [390, 1300]) for (const open of ["-"]) {
  const out = {};
  for (const state of ["loaded", "skel"]) {
    const id = `m-${state}-${w}`;
    writeFileSync(`${G}/out/${T}-${id}.html`, page({ fix: { state, path: "/decks", search: "view=stats", open, w }, css: T + ".css", js: T + ".js" }));
    const p = await b.newPage({ viewport: { width: w, height: 900 } });
    await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
    await p.goto(`http://app.local/${T}-${id}.html`); await p.waitForTimeout(500);
    out[state] = await p.evaluate((st) => {
      const sel = st === "loaded" ? "[data-stats-card]" : "[data-stats-skeleton]";
      const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; };
      return [...document.querySelectorAll(sel)].map((e) => [e.dataset.statsCard ?? e.dataset.statsSkeleton, ...r(e)]);
    }, state);
    await p.close();
  }
  console.log(w, open.slice(0, 20)); for (const a of out.loaded) { const s = out.skel.find((x) => x[0] === a[0]) ?? []; console.log("  ", a[0], "loaded", a[1], a[2], "skel", s[1], s[2], "dtop", s[1] - a[1], "dh", s[2] - a[2]); }
}
await b.close();
