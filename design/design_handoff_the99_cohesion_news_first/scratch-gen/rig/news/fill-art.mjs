// The announced tiles' art waits on an IntersectionObserver (an effect): fill the src the shipped tile would get, in order.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const urls = ["gisa", "sai", "dina", "doom"].map((n) => `https://cards.example/art/crop-${n}.jpg`);
for (const f of readdirSync("dz/frames").filter((f) => /-P-list-/.test(f))) {
  let i = 0; const p = `dz/frames/${f}`;
  const out = readFileSync(p, "utf8").replace(/<img alt=""( decoding="async")/g, (m, d) => (i < urls.length ? `<img alt="" src="${urls[i++]}"${d}` : m));
  writeFileSync(p, out); console.log(f, i);
}
