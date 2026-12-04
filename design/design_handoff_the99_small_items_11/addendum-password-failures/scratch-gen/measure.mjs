import { chromium } from "playwright";
const b = await chromium.launch();
for (const f of process.argv.slice(2)) { const p = await b.newPage({ viewport: { width: 3000, height: 1000 } });
 await p.goto("file://" + f); await p.waitForTimeout(400);
 const r = await p.evaluate(() => { const x = document.querySelector("x-dc > div"); const want = parseInt(x.style.minHeight); x.style.minHeight = "0px"; const h = x.getBoundingClientRect().height; return [x.style.width, want, Math.round(h), Math.round(Math.max(...[...x.querySelectorAll("*")].map(e => e.getBoundingClientRect().right)))]; });
 console.log(f.split("/").pop(), r); await p.close(); }
await b.close();
