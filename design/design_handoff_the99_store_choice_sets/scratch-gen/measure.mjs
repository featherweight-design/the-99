import { chromium } from "playwright"; import { readFileSync } from "node:fs";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2400, height: 1000 } });
const cv = JSON.parse(readFileSync("canvas/project/canvas.json", "utf8"));
for (const [f, e] of Object.entries(cv.boards)) {
  let h = readFileSync("canvas/project/" + f, "utf8").replace(/<script[^>]*support.js[^>]*><\/script>/, "").replace(/<x-dc>/g, "<div>").replace(/<\/x-dc>/g, "</div>").replace(/<helmet>|<\/helmet>/g, "");
  await p.setContent(h); await p.waitForTimeout(200);
  const r = await p.evaluate(() => { const d = document.body.querySelector("div > div"); d.style.minHeight = "0"; return [d.scrollWidth, d.scrollHeight]; });
  console.log(f, e.w, e.h, "->", r);
}
await b.close();
