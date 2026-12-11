import { chromium } from "playwright";
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(`<button id=t>Filters</button><input id=i><div id=bd style="width:200px;height:100px;background:#333"></div><button id=x>Done</button>
<script>bd.onclick=()=>t.focus(); x.onclick=()=>t.focus();</script>`);
await p.click("#i"); await p.click("#bd");
console.log("field focused, backdrop tap -> trigger fv:", await p.evaluate(() => document.activeElement.id + " " + t.matches(":focus-visible")));
await p.click("#x"); console.log("Done button click -> trigger fv:", await p.evaluate(() => document.activeElement.id + " " + t.matches(":focus-visible")));
await p.click("#i"); await p.click("#x"); console.log("field then Done click -> fv:", await p.evaluate(() => t.matches(":focus-visible")));
await b.close();
