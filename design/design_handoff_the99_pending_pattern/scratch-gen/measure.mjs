import { chromium } from "playwright"; import fs from "node:fs";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 1000 } });
for (const f of process.argv.slice(2)) {
  await p.goto("file://" + f); await p.waitForTimeout(200);
  const r = await p.evaluate(() => { const d = document.querySelector("x-dc > div") || document.querySelector("body > div"); d.style.minHeight = "0"; return [d.scrollWidth, d.getBoundingClientRect().height]; });
  console.log(f.split("/").pop(), r);
}
await b.close();
