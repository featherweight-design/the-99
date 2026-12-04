const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const dir = process.argv[2];
  for (const f of process.argv.slice(3)) {
    const p = await b.newPage({ viewport: { width: 1900, height: 1000 }, deviceScaleFactor: 1 });
    await p.goto('file://' + dir + '/' + f + '.prev.html'); await p.waitForTimeout(1500);
    await p.screenshot({ path: dir + '/' + f + '.png', fullPage: true }); await p.close();
  }
  await b.close();
})();
