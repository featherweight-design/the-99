import { chromium } from "playwright"; import { readFileSync, writeFileSync } from "node:fs"; import { page } from "./page.mjs";
// node dz/playshot.mjs specs.json [regex]; spec {out, w, h, pre (window globals JS), steps: [js...], wait}
const specs = JSON.parse(readFileSync(process.argv[2], "utf8")); const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
for (const f of specs) {
  if (only && !only.test(f.out)) continue;
  writeFileSync(`out/${f.out}.html`, page(`${f.bg ? `<img src="${f.bg}" style="position:fixed;inset:0;width:100%;z-index:0" alt="">` : ""}<script>${f.pre ?? ""}</script><div id="root" class="flex min-h-dvh flex-1 flex-col"></div><script src="${f.js ?? "play.js"}"></script>`, f.theme ?? "amonkhet"));
  const tablet = (f.w ?? 390) >= 600;
  const ctx = await b.newContext({ viewport: { width: f.w ?? 390, height: f.h ?? 844 }, screen: { width: f.w ?? 390, height: f.h ?? 844 }, deviceScaleFactor: 2, hasTouch: !tablet, isMobile: false, reducedMotion: "reduce" });
  const p = await ctx.newPage(); p.on("pageerror", (e) => console.log("ERR", f.out, e.message));
  await p.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.protocol === "file:") return route.continue(); return route.continue(); });
  await p.goto("file://" + process.cwd() + `/out/${f.out}.html`); await p.waitForTimeout(800);
  for (const s of f.steps ?? []) { if (typeof s === "number") { await p.waitForTimeout(s); continue; } await p.evaluate(s); await p.waitForTimeout(350); }
  await p.waitForTimeout(f.wait ?? 600);
  if (f.full) { const hh = await p.evaluate(() => document.documentElement.scrollHeight); await p.setViewportSize({ width: f.w ?? 390, height: Math.max(f.h ?? 844, hh) }); await p.waitForTimeout(500); }
  await p.screenshot({ path: `out/shots/${f.out}.png` }); await ctx.close(); console.log(f.out);
}
await b.close();
