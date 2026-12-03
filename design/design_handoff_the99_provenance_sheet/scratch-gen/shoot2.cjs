const { chromium } = require("playwright"); const fs = require("fs"); const path = require("path"); const http = require("http");
(async () => {
  const { page } = await import(path.resolve("dz/page.mjs"));
  const tag = process.env.TAG; fs.mkdirSync(`out/shots/${tag}`, { recursive: true });
  const root = process.cwd();
  const srv = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]);
    for (const base of [root, path.join(root, "public")]) { const f = path.join(base, u);
      if (f.startsWith(base) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200); return fs.createReadStream(f).pipe(res); } }
    res.writeHead(404); res.end(); });
  await new Promise((r) => srv.listen(0, r)); const port = srv.address().port;
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  for (const [id, dev] of [["PV-desk", "desk"], ["PV-phone", "phone"]]) {
    fs.writeFileSync(`out/p-${id}.html`, page(fs.readFileSync(`dz/frames/${id}.html`, "utf8"), "amonkhet"));
    const w = dev === "phone" ? 390 : 1300, h = dev === "phone" ? 844 : 1000;
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.goto(`http://127.0.0.1:${port}/out/p-${id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(300);
    await p.evaluate((y) => window.scrollTo(0, y), dev === "phone" ? 380 : 430);
    const sc = `(() => { const d = document.querySelector('[role=dialog]'); const all = [d, ...d.querySelectorAll('*')]; return all.find(e => e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY.match(/auto|scroll/)); })()`;
    const info = await p.evaluate(`(() => { const e = ${sc}; return e ? [e.scrollHeight, e.clientHeight] : null })()`);
    console.log(id, "scroller", info);
    await p.screenshot({ path: `out/shots/${tag}/${id}-rest.png` });
    await p.evaluate(`(() => { const e = ${sc}; if (e) e.scrollTop = e.scrollHeight; })()`); await p.waitForTimeout(100);
    await p.screenshot({ path: `out/shots/${tag}/${id}-foot.png` });
    const row = (await p.$('[data-row=massLandDenial]')) || (await p.$('[data-testid=provenance] dl > div:nth-child(2)'));
    await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(100);
    await row.screenshot({ path: `out/shots/${tag}/${id}-row.png` });
    // whole sheet body, unclipped, for reference
    await p.close();
  }
  await b.close(); srv.close();
})();
