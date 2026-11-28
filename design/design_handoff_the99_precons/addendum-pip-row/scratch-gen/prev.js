// node prev.js <project dir> <out dir> [boards...]: renders each board's markup without the dc runtime, blobs -> repo public/mana
const fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const [proj, out, ...only] = process.argv.slice(2);
const MANA = { '401a9e91b648f6930a72e6b7a12a1f36': 'W', 'ba2e9ff7926ddfd3a184d8d8a0ef224b': 'U', '0ab2e922a7e79ee489b516bf8ce84f34': 'B', '4e0b4480cca536887485b362e6ba56a2': 'R', 'f3ae2175cf4cafe11cffa38ea78174f3': 'G' };
const repo = process.env.REPO || '/home/user/the-99';
(async () => {
  const b = await chromium.launch(); const idx = JSON.parse(fs.readFileSync(path.join(proj, 'canvas.json')));
  for (const [name, f] of Object.entries(idx.boards)) {
    if (only.length && !only.includes(name)) continue;
    let src = fs.readFileSync(path.join(proj, name), 'utf8');
    const helmet = (src.match(/<helmet>([\s\S]*?)<\/helmet>/) || [, ''])[1];
    let body = src.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)[1];
    body = body.replace(/\/_blob\/([0-9a-f]{32})/g, (_, id) => 'file://' + repo + '/public/mana/' + MANA[id] + '.svg');
    const html = `<!doctype html><html><head><meta charset="utf-8">${helmet}</head><body>${body}</body></html>`;
    const tmp = path.join(out, '.tmp.html'); fs.writeFileSync(tmp, html);
    const p = await b.newPage({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: Number(process.env.DPR || 1) });
    await p.goto('file://' + tmp); await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(out, name.replace('.dc.html', '.png')) }); await p.close(); fs.unlinkSync(tmp);
  }
  await b.close();
})();
