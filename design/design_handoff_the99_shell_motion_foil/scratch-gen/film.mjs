// node film.mjs <tree base|prop> <scenario> <outprefix>
import { chromium } from "playwright"; import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
const [tree, scen, pre] = process.argv.slice(2); const G = process.cwd(); mkdirSync(G + "/out/film", { recursive: true });
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", jpg: "image/jpeg", png: "image/png", woff2: "font/woff2" };
const faces = [["Cinzel","cinzel-variable","400 900"],["PlexSans","ibm-plex-sans-variable","400 700"],["PlexMono","ibm-plex-mono-400","400"],["PlexMono","ibm-plex-mono-500","500"],["PlexMono","ibm-plex-mono-600","600"],["Chakra","chakra-petch-600","600"]].map(([f,file,w])=>`@font-face{font-family:${f};src:url(fonts/${file}.woff2) format("woff2");font-weight:${w}}`).join("");
const vars = `html{--font-cinzel:Cinzel;--font-chakra-petch:Chakra;--font-plex-sans:PlexSans;--font-plex-mono:PlexMono}`;
const S = {
  navphone: { w: 390, h: 844, path: "/decks", clip: [0, 744, 390, 100] },
  navrail: { w: 1280, h: 720, path: "/decks", clip: [0, 0, 110, 560] },
  header: { w: 390, h: 844, path: "/decks/d1", clip: [0, 0, 390, 420] },
  dock: { w: 390, h: 844, path: "/decks/d1", clip: [0, 560, 390, 284] },
}[scen.replace(/-.*/, "")];
writeFileSync(`${G}/out/film.html`, `<!doctype html><html data-theme="amonkhet" class="h-full antialiased"><head><meta charset="utf-8"><link rel="stylesheet" href="${tree}.css"><style>${faces}${vars}</style></head><body class="flex min-h-full flex-col bg-[color:var(--bg)] text-[color:var(--fg)]"><div id="root" class="flex flex-1 flex-col"></div><script>window.FIX=${JSON.stringify({ path: S.path })}</script><script type="module" src="p${tree}.js"></script></body></html>`);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 2, hasTouch: S.w < 1000 });
await p.route("http://app.local/**", (r) => { const f = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(f)) return r.fulfill({ status: 404, body: "" }); r.fulfill({ status: 200, contentType: MIME[f.split(".").pop()] ?? "application/octet-stream", body: readFileSync(f) }); });
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto(`http://app.local/film.html`); await p.waitForTimeout(1200);
const frames = (process.env.T ?? "0,50,100,150,200,250,320").split(",").map(Number);
const clip = { x: S.clip[0], y: S.clip[1], width: S.clip[2], height: S.clip[3] };
const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
const pause = () => p.evaluate(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 0; } return document.getAnimations().map((a) => (a.transitionProperty ?? a.animationName) + ":" + a.effect.getTiming().duration).join(" "); });
const step = (t) => p.evaluate((t) => { for (const a of document.getAnimations()) a.currentTime = t; }, t);
async function shoot(tag) { for (const t of frames) { await step(t); await p.screenshot({ path: `${G}/out/film/${pre}-${tag}-${String(t).padStart(3, "0")}.png`, clip }); } }
await p.evaluate(() => { window.__delay = 60000; });
if (scen === "navphone" || scen === "navrail") {
  await p.screenshot({ path: `${G}/out/film/${pre}-rest.png`, clip });
  await p.locator(scen === "navphone" ? 'nav[data-shell-nav] a[href="/collection"]' : '[data-rail-nav] a[href="/collection"]').click();
  await settle(); console.log(await pause()); await shoot("go");
} else if (scen === "navphone-cancel" || scen === "navrail-cancel") {
  await p.locator(scen === "navphone-cancel" ? 'nav[data-shell-nav] a[href="/home"], nav[data-shell-nav] a[href="/"]' : '[data-rail-nav] a[href="/"]').first().click();
  await settle(); await pause(); await step(90);
  await p.evaluate(() => window.__cancel());
  await settle(); console.log(await pause()); await shoot("cancel");
} else if (scen === "header" || scen === "dock") {
  await p.mouse.move(195, 400);
  for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(60); }
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${G}/out/film/${pre}-away.png`, clip });
  await p.mouse.wheel(0, -40); await settle(); console.log(await pause()); await shoot("back");
  await step(100000); await p.evaluate(() => { for (const a of document.getAnimations()) a.finish?.(); }); await p.waitForTimeout(400);
  await p.mouse.wheel(0, 60); await settle(); console.log(await pause()); await shoot("away");
}
await b.close();
