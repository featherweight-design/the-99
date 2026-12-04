const { chromium } = require("playwright"); const fs=require("fs"); const path=require("path"); const http=require("http");
(async()=>{ const root=process.cwd();
 const srv=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split("?")[0]);for(const base of [root,path.join(root,"public")]){const f=path.join(base,u);if(fs.existsSync(f)&&fs.statSync(f).isFile()){res.writeHead(200,{"content-type":f.endsWith(".css")?"text/css":f.endsWith(".html")?"text/html":"application/octet-stream"});return fs.createReadStream(f).pipe(res);}}res.writeHead(404);res.end();});
 await new Promise(r=>srv.listen(0,r)); const port=srv.address().port;
 const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
 for (const [id,w] of process.argv.slice(2).map(s=>s.split(":"))) {
  const p=await b.newPage({viewport:{width:+w,height:900}}); await p.goto(`http://127.0.0.1:${port}/out/p-${id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(200);
  const r=await p.evaluate(()=>{const well=document.querySelector("[data-toolbar-group]"); const bar=well.closest(".flex-wrap").parentElement; const row=well.closest(".flex-wrap"); const br=bar.getBoundingClientRect(); const rr=row.getBoundingClientRect();
   const ctl=[...row.querySelectorAll("button,[role=tab],[role=radio]")].filter(x=>x.getBoundingClientRect().width>0).map(x=>({t:(x.getAttribute('aria-label')||x.innerText).replace(/\s+/g,' ').trim().slice(0,22),top:Math.round(x.getBoundingClientRect().top-rr.top),h:Math.round(x.getBoundingClientRect().height),x:Math.round(x.getBoundingClientRect().left-rr.left),w:Math.round(x.getBoundingClientRect().width)}));
   return {bar:[Math.round(br.width),Math.round(br.height)],row:[Math.round(rr.width),Math.round(rr.height)],ctl};});
  console.log(id,JSON.stringify(r)); await p.close(); }
 await b.close(); srv.close(); })();
