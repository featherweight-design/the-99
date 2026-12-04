const { chromium } = require("playwright"); const fs=require("fs"); const path=require("path");
(async()=>{ const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
const http=require("http"); const root=process.cwd();
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split("?")[0]));if(fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{"content-type":f.endsWith(".css")?"text/css":f.endsWith(".html")?"text/html":""});fs.createReadStream(f).pipe(r)}else{r.writeHead(404);r.end()}});
await new Promise(r=>srv.listen(0,r));
for (const id of process.argv.slice(2)) { const w=id.includes("phone")?390:1300; const p=await b.newPage({viewport:{width:w,height:900}});
await p.goto(`http://127.0.0.1:${srv.address().port}/out/p-${id}.html`);
console.log(id, await p.evaluate(()=>Math.round(document.querySelector('[role=tablist]').getBoundingClientRect().top))); await p.close(); }
await b.close(); srv.close(); })();
