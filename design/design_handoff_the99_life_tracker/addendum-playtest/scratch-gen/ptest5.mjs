import { chromium } from "playwright"; import { readFileSync, existsSync } from "node:fs";
const R = "/home/user/proto"; const b = await chromium.launch();
const open = async (w,h,scn) => { const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 });
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.route("http://proto.local/**", (r) => { const path = R + new URL(r.request().url()).pathname.replace(/\/$/, "/index.html"); const ok=existsSync(path); r.fulfill({ status: ok?200:404, contentType: path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".html")?"text/html":undefined, body: ok?readFileSync(path):"" }); });
await p.goto("http://proto.local/"); await p.waitForTimeout(800); await p.getByText(scn).click(); await p.waitForTimeout(1800); return p; };
const O = "/home/user/work/out/shots/";
for (const [w,h,id] of [[1180,820,"t"],[390,844,"p"]]) {
let p = await open(w,h,"4 players, mid-game");
for (const s of ["plus","plus","plus","minus","minus"]) { await p.locator(`[data-seat="0"] [data-testid=half-${s}]`).click({force:true}); await p.waitForTimeout(60); }
await p.waitForTimeout(150); await p.evaluate(() => document.getAnimations().forEach((x) => { x.pause(); x.currentTime = 90; }));
console.log(id, await p.locator('[data-seat="0"] [data-testid=panel-life]').innerText());
await p.screenshot({ path: O+`r4-${id}-split.png` });
await p.evaluate(() => document.getAnimations().forEach((x) => x.play()));
await p.waitForTimeout(2300);
console.log(id, "after commit", await p.locator('[data-seat="0"] [data-testid=life-number]').innerText());
// menu: off, close, open, on
const pop = () => p.locator("[data-testid=strip-menu-pop]").boundingBox();
await p.locator("[data-testid=strip-menu]").click(); await p.waitForTimeout(400); const a = await pop();
await p.getByRole("menuitemcheckbox").click(); await p.waitForTimeout(300); const b2 = await pop();
console.log(id, "off", JSON.stringify(a), JSON.stringify(b2), "round", await p.locator("[data-testid=strip-round]").count());
await p.keyboard.press("Escape"); await p.waitForTimeout(300);
await p.locator("[data-testid=strip-menu]").click(); await p.waitForTimeout(400); const c = await pop();
await p.getByRole("menuitemcheckbox").click(); await p.waitForTimeout(300); const d = await pop();
console.log(id, "on", JSON.stringify(c), JSON.stringify(d), "round", await p.locator("[data-testid=strip-round]").count());
await p.screenshot({ path: O+`r4-${id}-menu-on.png` });
await p.close(); }
await b.close();
