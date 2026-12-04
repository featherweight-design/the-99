const { chromium } = require("playwright"); const fs=require("fs"); const path=require("path");
(async()=>{ const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
const http=require("http"); const root=process.cwd();
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{"content-type":f.endsWith(".css")?"text/css":f.endsWith(".html")?"text/html":""});fs.createReadStream(f).pipe(r)}else{r.writeHead(404);r.end()}});
await new Promise(r=>srv.listen(0,r));
for (const id of process.argv.slice(2)) { const w=id.includes("phone")?390:1300; const p=await b.newPage({viewport:{width:w,height:900}});
await p.goto(`http://127.0.0.1:${srv.address().port}/out/p-${id}.html`); await p.evaluate("document.fonts.ready");
const r=await p.evaluate(()=>{const pn=document.querySelector("#panel-analysis");const t=pn.getBoundingClientRect().top;return [...pn.querySelectorAll("section, [data-testid=verdict-cell], [data-testid=climb-cell]")].filter(e=>!e.parentElement.closest("section")).map(e=>[(e.querySelector("h2,h3")?.textContent||e.dataset.testid||"").slice(0,30),Math.round(e.getBoundingClientRect().top-t),Math.round(e.getBoundingClientRect().left),Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)])});
console.log(id, JSON.stringify(r)); await p.close(); }
await b.close(); srv.close(); })();
