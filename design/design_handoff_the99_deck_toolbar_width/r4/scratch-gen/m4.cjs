const { chromium } = require("playwright"); const fs=require("fs"); const path=require("path"); const http=require("http");
(async()=>{ const root=process.cwd();
 const srv=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split("?")[0]);for(const base of [root,path.join(root,"public")]){const f=path.join(base,u);if(fs.existsSync(f)&&fs.statSync(f).isFile()){res.writeHead(200,{"content-type":f.endsWith(".css")?"text/css":"text/html"});return fs.createReadStream(f).pipe(res);}}res.writeHead(404);res.end();});
 await new Promise(r=>srv.listen(0,r)); const port=srv.address().port;
 const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
 for (const [id,w] of process.argv.slice(2).map(s=>s.split(":"))) {
  const p=await b.newPage({viewport:{width:+w,height:900}}); await p.goto(`http://127.0.0.1:${port}/out/p-${id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(200);
  const r=await p.evaluate(()=>{const R=e=>e?Math.round(e.getBoundingClientRect().width):null; const bar=document.querySelector("[data-deck-tabs-bar]"); const br=bar.getBoundingClientRect();
   const sw=bar.querySelector("[data-pinned-toolbar-group]"); const tb=document.querySelector(".\\@container\\/deckbar"); const tr=tb.firstElementChild.getBoundingClientRect();
   const kids=[...tb.firstElementChild.children].filter(k=>k.getBoundingClientRect().width>0).map(k=>[k.tagName,Math.round(k.getBoundingClientRect().width),Math.round(k.getBoundingClientRect().top)]);
   return {bar:Math.round(br.height),tabs:R(bar.querySelector('[role=tablist]')),sw:R(sw),tb:Math.round(tb.getBoundingClientRect().width),tbH:Math.round(tr.height),kids};});
  console.log(id,w,JSON.stringify(r)); await p.close(); }
 await b.close(); srv.close(); })();
