import { chromium } from "playwright"; import { readFileSync } from "node:fs";
const blobs = JSON.parse(readFileSync("/mnt/project-files/lore-weekly/blobs.json","utf8"));
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
for (const n of ["Main","Home","Piece","Lore","Card"]) {
  let h = readFileSync(`/home/user/canvas-root/project/${n}.dc.html`,"utf8");
  for (const [k,v] of Object.entries(blobs)) h = h.replaceAll(v, `file:///mnt/project-files/lore-weekly/art/${k}.webp`);
  h = h.replace(/min-height:\d+px/, "min-height:0px"); h = h.replace(/<script[\s\S]*?<\/script>/g,"");
  const p = await b.newPage({ viewport: { width: 2060, height: 1000 } });
  await p.setContent(h); await p.waitForTimeout(500);
  const r = await p.evaluate(() => { const d = document.querySelector("x-dc > div") || document.querySelector("body > div"); return [d.scrollHeight, d.scrollWidth, d.style.minHeight]; });
  console.log(n, r); await p.close();
}
await b.close();
