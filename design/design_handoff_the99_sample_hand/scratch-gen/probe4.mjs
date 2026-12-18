import { chromium } from "playwright"; import { readFileSync, existsSync } from "node:fs";
const G="/home/user/work"; const M={html:"text/html",js:"text/javascript",css:"text/css",webp:"image/webp",jpg:"image/jpeg",svg:"image/svg+xml",woff2:"font/woff2",png:"image/png"};
const tree=process.argv[2]??"prop";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) return r.fulfill({status:404,body:""}); r.fulfill({ status: 200, contentType: M[path.split(".").pop()]??"application/octet-stream", body: readFileSync(path) }); });
await p.goto(`http://app.local/${tree}-d-plain.html`); await p.waitForTimeout(800);
const out=[];
for (let w = 768; w <= 1600; w += 4) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(25);
 out.push([w, await p.evaluate(()=>{const a=document.querySelector("[data-spine-header-actions]");const items=[...a.querySelectorAll(":scope > div > *")];
  const wrap=new Set(items.map(i=>Math.round(i.getBoundingClientRect().top))).size>1;
  const u=[...a.querySelectorAll("a")].find(x=>x.textContent.includes("Update")); const uv=u?[...u.querySelectorAll("span")].find(s=>s.offsetParent)?.textContent??u.textContent:"";
  const sh=[...a.querySelectorAll("button")].find(x=>x.textContent.includes("Sample hand")); const sv=sh?(getComputedStyle(sh.querySelector("span")).position==="absolute"?"glyph":"words"):"-";
  const clip = u ? u.scrollWidth>u.clientWidth+1 : false;
  return `${wrap?"WRAP":"ok"} ${uv}|${sv}${clip?" CLIP":""}`;})]); }
let prev=""; for (const [w,s] of out) { if (s!==prev) console.log(w, s); prev=s; }
await b.close();
