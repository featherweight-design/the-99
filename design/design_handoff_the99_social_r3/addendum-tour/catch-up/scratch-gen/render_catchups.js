const { chromium } = require('playwright');
(async () => { const S = process.argv[2] + '/src'; const b = await chromium.launch(); const out = {};
  for (const n of ['cu-fd','cu-fp','cu-gd','cu-gp']) { const p = await b.newPage({ viewport: { width: 1300, height: 950 }, deviceScaleFactor: 2 });
    await p.goto('file://' + S + '/' + n + '.html'); await p.waitForTimeout(300); const el = await p.$('.v'); await el.screenshot({ path: S + '/' + n + '.png' });
    out[n] = await p.$$eval('[data-cut]', (es) => Object.fromEntries(es.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.cut, [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]]; }))); }
  require('fs').writeFileSync(S + '/cu-cuts.json', JSON.stringify(out, null, 1)); await b.close(); })();
