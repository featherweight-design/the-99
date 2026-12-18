import { chromium } from "playwright";
const D = "/mnt/project-files/set-release/reveal-options/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const errs = [];
const jobs = [];
for (const s of ["nau","mdd","kmt","zhl"]) jobs.push(["page-1300", 1300, 440, `e-${s}`, [3000], `e-page-1300-${s}`]);
jobs.push(["page-390", 390, 700, "e-nau", [3000], "e-page-390-nau"]);
jobs.push(["home-1300", 1300, 820, "e-nau", [3000], "e-home-1300-nau"]);
jobs.push(["home-390", 390, 844, "e-nau", [3000], "e-home-390-nau"]);
for (const s of ["nau","mdd","kmt","zhl"]) jobs.push(["home-390", 390, 844, `t-${s}`, [700, 1300, 5000], `t-390-${s}`]);
jobs.push(["home-1300", 1300, 820, "t-nau", [5000], "t-1300-nau"]);
for (const [pg, w, h, hash, ts, name] of jobs) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => errs.push(name + " " + e.message));
  await p.goto("file://" + D + pg + ".html#" + hash);
  let last = 0;
  for (const ms of ts) { await p.waitForTimeout(ms - last); last = ms; await p.screenshot({ path: `/tmp/r2/${name}${ts.length > 1 ? "-" + ms : ""}.png` }); }
  await p.close();
}
console.log(errs.join("\n") || "no errors"); await b.close();
