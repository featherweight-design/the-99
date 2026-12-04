// node shot.mjs <tree> id:key@p|d[:kb|:crop] ...
import { chromium } from "playwright"; import { readFileSync, writeFileSync, existsSync } from "node:fs"; import { page } from "./page.mjs";
const [tree, ...specs] = process.argv.slice(2); const G = "/home/user/work";
const MIME = { html: "text/html", css: "text/css", woff2: "font/woff2", png: "image/png" };
const KB = `<div id="kb" style="position:fixed;left:0;right:0;bottom:0;height:336px;background:#2A2C31;font:400 22px -apple-system,system-ui,sans-serif;color:#fff;display:flex;flex-direction:column;gap:12px;padding:8px 3px 0;box-sizing:border-box;z-index:99">
<div style="height:36px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;color:#C9CBD1;border-bottom:1px solid #3A3D44;margin:0 -3px">Passwords</div>
${["qwertyuiop","asdfghjkl","⇧zxcvbnm⌫"].map((r,i)=>`<div style="display:flex;gap:6px;justify-content:center;${i==1?"padding:0 18px":""}">${[...r].map(c=>`<span style="flex:${"⇧⌫".includes(c)?1.4:1};height:42px;border-radius:5px;background:${"⇧⌫".includes(c)?"#46494F":"#6B6E75"};display:flex;align-items:center;justify-content:center">${c}</span>`).join("")}</div>`).join("")}
<div style="display:flex;gap:6px"><span style="flex:2.5;height:42px;border-radius:5px;background:#46494F;display:flex;align-items:center;justify-content:center;font-size:16px">123</span><span style="flex:6;height:42px;border-radius:5px;background:#6B6E75;display:flex;align-items:center;justify-content:center;font-size:16px">space</span><span style="flex:2.5;height:42px;border-radius:5px;background:#3C7BF5;display:flex;align-items:center;justify-content:center;font-size:16px">go</span></div></div>`;
const b = await chromium.launch();
for (const s of specs) {
  const [id, rest, mode] = s.split(":"); const [key, dev] = rest.split("@"); const phone = dev === "p";
  const kb = mode === "kb";
  writeFileSync(`${G}/out/w-${id}.html`, page(readFileSync(`${G}/out/hero/${tree}-${key}.html`, "utf8"), tree + ".css", "amonkhet", kb ? `<style>body{padding-bottom:400px}</style>` : ""));
  const p = await b.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: phone, reducedMotion: "reduce" });
  await p.route("http://app.local/**", (r) => { const path = G + "/out" + decodeURIComponent(new URL(r.request().url()).pathname); if (!existsSync(path)) { console.log("404", path); return r.fulfill({ status: 404, body: "" }); } r.fulfill({ status: 200, contentType: MIME[path.split(".").pop()] ?? "application/octet-stream", body: readFileSync(path) }); });
  await p.goto(`http://app.local/w-${id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(250);
  if (mode === "kb" || mode === "focus") { await p.focus("[data-pw]"); }
  if (kb) {
    await p.evaluate((kbh) => { const l = document.querySelector("[data-pw]").closest("label").getBoundingClientRect(); window.scrollTo(0, window.scrollY + l.top - 12); document.body.insertAdjacentHTML("beforeend", kbh); }, KB);
    await p.waitForTimeout(100);
    await p.screenshot({ path: `${G}/out/shots/${id}.png` });
  } else if (mode === "crop") {
    const r = await p.evaluate(() => { const f = document.querySelector("[data-pw]").closest("label").getBoundingClientRect(); const u = document.querySelector("#password-strength").getBoundingClientRect(); return { x: f.left - 16, y: f.top + window.scrollY - 14, width: f.width + 32, height: u.bottom - f.top + 28 }; });
    await p.screenshot({ path: `${G}/out/shots/${id}.png`, clip: r, fullPage: true });
  } else {
    await p.screenshot({ path: `${G}/out/shots/${id}.png`, fullPage: true });
  }
  const m = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
  console.log(id, m.join("x")); await p.close();
}
await b.close();
