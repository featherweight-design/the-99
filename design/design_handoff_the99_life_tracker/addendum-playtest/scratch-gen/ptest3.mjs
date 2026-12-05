import { chromium } from "playwright"; import { readFileSync, existsSync } from "node:fs";
const R = "/home/user/proto"; const b = await chromium.launch();
const open = async (w,h,scn) => { const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 });
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.route("http://proto.local/**", (r) => { const path = R + new URL(r.request().url()).pathname.replace(/\/$/, "/index.html"); const ok=existsSync(path); r.fulfill({ status: ok?200:404, contentType: path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".html")?"text/html":undefined, body: ok?readFileSync(path):"" }); });
await p.goto("http://proto.local/"); await p.waitForTimeout(800); await p.getByText(scn).click(); await p.waitForTimeout(1500);
const roll = p.locator("[data-testid=first-roll] > button"); if (await roll.count()) await roll.first().click(); await p.waitForTimeout(300); return p; };
const box = (p,sel) => p.locator(sel).first().boundingBox();
// 1 icons
let p = await open(1180,820,"4 players, mid-game");
console.log("icons", await p.evaluate(() => [...document.querySelectorAll('[data-seat="0"] [data-testid=panel-badges] > [data-testid=panel-badge]')].map(e => { const i = e.querySelector("[data-official],svg,img"); const r = i?.getBoundingClientRect(); return e.getAttribute("aria-label").split(" ")[0] + ":" + (r ? Math.round(r.width)+"x"+Math.round(r.height) : "-"); })));
await p.screenshot({ path: "/tmp/r3-t4.png" });
// 2 quick stepper close by tapping life half
const life0 = await p.locator('[data-seat="0"] [data-testid=life-number]').innerText();
await p.locator('[data-seat="0"] [data-testid=panel-badges] > [data-testid=panel-badge][aria-label^="Rad"]').first().click({force:true}); await p.waitForTimeout(300);
console.log("step open", await p.locator("[data-testid=panel-quick-step]").count(), "more btn", await p.locator("[data-testid=quick-more]").count());
await p.screenshot({ path: "/tmp/r3-t4-step.png" });
await p.locator('[data-seat="0"] [data-testid=half-plus]').click({force:true}); await p.waitForTimeout(400);
console.log("after tap off: open", await p.locator("[data-testid=panel-quick-step]").count(), "life", life0, "->", await p.locator('[data-seat="0"] [data-testid=life-number]').innerText(), "pending", await p.locator('[data-seat="0"] [data-testid=life-pending]').count());
// 3 ±N position: tap minus and record x
const xs=[]; for (let i=0;i<4;i++){ await p.locator('[data-seat="0"] [data-testid=half-minus]').click({force:true}); await p.waitForTimeout(60); const bb=await box(p,'[data-seat="0"] [data-testid=life-pending]'); xs.push((await p.locator('[data-seat="0"] [data-testid=life-number]').innerText()).replace(/\n/g," ")+"@"+Math.round(bb.x)+","+Math.round(bb.y)); }
console.log("pend", xs.join(" | "));
await p.screenshot({ path: "/tmp/r3-t4-pend.png" });
await p.waitForTimeout(2600);
// 5 menu shift
await p.locator("[data-testid=strip-menu]").click(); await p.waitForTimeout(400);
const m1 = await box(p,"[data-testid=strip-menu-pop]");
await p.getByRole("menuitemcheckbox").click(); await p.waitForTimeout(400);
const m2 = await box(p,"[data-testid=strip-menu-pop]");
console.log("menu", JSON.stringify(m1), JSON.stringify(m2), "round", await p.locator("[data-testid=strip-round]").count());
await p.screenshot({ path: "/tmp/r3-menu.png" });
await p.keyboard.press("Escape"); await p.waitForTimeout(400);
console.log("after close round", await p.locator("[data-testid=strip-round]").count());
await p.getByRole("button", { name: /menu/i }).first().click().catch(()=>{}); await p.waitForTimeout(300);
await p.getByRole("menuitemcheckbox").click().catch(e=>console.log("no switch")); await p.waitForTimeout(300); await p.keyboard.press("Escape");
await p.close();
// 4 folded +N at 6 seats
p = await open(1180,820,"6 players, mid-game");
await p.locator('[data-seat="0"] [data-testid=panel-badge-more]').click(); await p.waitForTimeout(300);
await p.locator('[data-testid=peek-row] button[aria-label="Change Rad"]').click(); await p.waitForTimeout(300);
const more = p.locator('[data-seat="0"] [data-testid=panel-badge-more]');
console.log("fold step", await p.locator("[data-testid=panel-quick-step]").count(), "+N expanded", await more.getAttribute("aria-expanded"), await more.getAttribute("aria-label"));
await p.screenshot({ path: "/tmp/r3-t6-step.png" });
await more.click(); await p.waitForTimeout(300);
console.log("after ✕: step", await p.locator("[data-testid=panel-quick-step]").count(), "peek", await p.locator("[data-testid=panel-peek]").count());
await p.close();
await b.close();
