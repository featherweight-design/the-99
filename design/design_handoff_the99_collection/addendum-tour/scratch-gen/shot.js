const { chromium } = require('playwright');
(async () => {
  const [dir, out, ...names] = process.argv.slice(2);
  const b = await chromium.launch();
  for (const n of names) {
    const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
    const html = require('fs').readFileSync(dir + '/' + n, 'utf8')
      .replace('<script src="./support.js"></script>', '').replace(/<\/?x-dc>|<\/?helmet>/g, '')
      .replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/, '');
    require('fs').writeFileSync(dir + '/_prev.html', html);
    await p.goto('file://' + dir + '/_prev.html');
    await p.waitForTimeout(400);
    await p.screenshot({ path: out + '/' + n.replace('.dc.html', '.png'), fullPage: true });
  }
  await b.close();
})();
