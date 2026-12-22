import { chromium } from "playwright"; import { serve } from "./serve.mjs"; import fs from "node:fs";
const S="/home/user/rig/shots-list"; fs.mkdirSync(S,{recursive:true}); const srv=await serve(4710,"list.js");
const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"});
for (const vp of [{l:"d",width:1300,height:860,t:false},{l:"m",width:390,height:844,t:true}]) {
  const c=await b.newContext({viewport:vp,hasTouch:vp.t,isMobile:vp.t,deviceScaleFactor:2}); const p=await c.newPage(); p.setDefaultTimeout(5000); p.on("pageerror",e=>console.log("ERR",e.message));
  const shot=async n=>{await p.waitForTimeout(350); await p.screenshot({path:`${S}/${vp.l}-${n}.png`});};
  await p.goto("http://localhost:4710/"); await p.waitForTimeout(500);
  {const dr=p.locator("[data-copy-door]:visible").first(); await (vp.t?dr.tap():dr.click());} await p.waitForTimeout(900); await shot("bar");
  await p.getByRole("button",{name:"All lines"}).click(); await shot("areas");
  const d=p.getByRole("dialog",{name:"All lines"});
  await d.getByRole("button",{name:/Emails, push/}).click(); await shot("area");
  await d.getByRole("searchbox").fill("invited you"); await shot("area-search");
  await d.getByRole("button",{name:/invited you to The 99/}).first().click(); await shot("editor");
  const box=p.locator('[data-copy-editor] [contenteditable="true"], [data-copy-editor] [role="textbox"]').last();
  console.log(vp.l, await p.locator('[data-copy-editor] [role="dialog"]').count(), await box.count());
  await box.click().catch(e=>console.log("box",e.message.slice(0,80))); await p.keyboard.press("End"); await p.keyboard.type(" today"); await shot("typing");
  await p.getByRole("button",{name:/^Add to edits/}).first().click().catch(e=>console.log("keep",e.message.slice(0,90))); await shot("edited");
  await p.keyboard.press("Escape"); await p.waitForTimeout(100); await p.keyboard.press("Escape"); await shot("areas-edited");
  await d.getByRole("searchbox").fill("couldn't load"); await shot("search");
  await d.getByRole("searchbox").fill("zebra"); await shot("none");
  await d.getByRole("searchbox").fill("invites left"); await d.locator("section li button, li button").first().click(); await shot("vars"); await p.keyboard.press("Escape");
  console.log(vp.l,"overflow",await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
  const t0=Date.now(); await d.getByRole("searchbox").fill("deck"); await d.getByText(/Show 60 more/).waitFor(); console.log("search ms",Date.now()-t0);
  await c.close();
}
await b.close(); srv.close();
