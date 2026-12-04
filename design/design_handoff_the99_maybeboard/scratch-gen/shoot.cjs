const { chromium } = require("playwright"); const fs = require("fs"); const path = require("path");
(async () => {
  const { page } = await import(path.resolve("dz/page.mjs"));
  const frames = JSON.parse(fs.readFileSync("dz/frames.json", "utf8")); const only = process.argv[2];
  const tag = process.env.TAG || "x";
  fs.mkdirSync(`out/shots/${tag}`, { recursive: true });
  const http = require("http"); const root = process.cwd();
  const types = { ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".js": "text/javascript" };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split("?")[0]);
    for (const base of [root, path.join(root, "public"), "/home/user/the-99/public"]) {
      const f = path.join(base, u);
      if (f.startsWith(base) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); return fs.createReadStream(f).pipe(res); }
    }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => srv.listen(0, r)); const port = srv.address().port;
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  for (const f of frames.filter((f) => !only || f.id.includes(only))) {
    const body = fs.readFileSync(`dz/frames/${f.id}.html`, "utf8");
    fs.writeFileSync(`out/p-${f.id}.html`, page(body, process.env.THEME||"amonkhet"));
    const w = f.dev === "phone" ? 390 : 1300, h = f.vh || (f.dev === "phone" ? 844 : 860);
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.emulateMedia({ reducedMotion: "reduce" });
    p.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });
    await p.goto(`http://127.0.0.1:${port}/out/p-${f.id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(300);
    if (f.scroll) await p.evaluate((y) => window.scrollTo(0, y), f.scroll);
    if (f.js) await p.evaluate(f.js);
    await p.waitForTimeout(100);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }));
    await p.screenshot({ path: `out/shots/${tag}/${f.id}.png`, fullPage: !!f.full });
    console.log(f.id, w, h, JSON.stringify(m)); await p.close();
  }
  await b.close(); srv.close();
})();
