// node prevshot.js <dir> <board> ...: render each board's markup as plain HTML (no runtime; Play's branches all show, so skip it)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const dir = process.argv[2];
  for (const f of process.argv.slice(3)) {
    const s = fs.readFileSync(path.join(dir, f + '.dc.html'), 'utf8');
    const body = s.split('<x-dc>')[1].split('</x-dc>')[0].replace('<helmet>', '').replace('</helmet>', '');
    const tmp = path.join(dir, f + '.prev.html');
    fs.writeFileSync(tmp, '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">' + body + '</body></html>');
    const p = await b.newPage({ viewport: { width: 2800, height: 1000 }, deviceScaleFactor: 1 });
    await p.goto('file://' + tmp); await p.waitForTimeout(1500);
    const el = await p.$('body > div');
    await el.screenshot({ path: path.join(dir, 'previews', f + '.png') }); await p.close(); fs.unlinkSync(tmp);
  }
  await b.close();
})();
