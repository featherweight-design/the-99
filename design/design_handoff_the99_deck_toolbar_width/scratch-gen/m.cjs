const { chromium } = require("playwright"); const fs=require("fs"); const path=require("path"); const http=require("http");
(async()=>{ const root=process.cwd();
 const srv=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split("?")[0]);for(const base of [root,path.join(root,"public")]){const f=path.join(base,u);if(fs.existsSync(f)&&fs.statSync(f).isFile()){res.writeHead(200,{"content-type":f.endsWith(".css")?"text/css":f.endsWith(".html")?"text/html":"application/octet-stream"});return fs.createReadStream(f).pipe(res);}}res.writeHead(404);res.end();});
 await new Promise(r=>srv.listen(0,r)); const port=srv.address().port;
 const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
 for (const [id,w] of process.argv.slice(2).map(s=>s.split(":"))) {
  const p=await b.newPage({viewport:{width:+w,height:900}}); await p.goto(`http://127.0.0.1:${port}/out/p-${id}.html`); await p.evaluate("document.fonts.ready"); await p.waitForTimeout(200);
  const r=await p.evaluate(()=>{const well=document.querySelector("[data-toolbar-group]"); const row=well.closest(".flex-wrap"); const kids=[...row.children].map(k=>{const r=k.getBoundingClientRect();return {tag:k.tagName,cls:(k.className+"").slice(0,40),w:Math.round(r.width),top:Math.round(r.top),txt:k.innerText.replace(/\s+/g," ").slice(0,60)}}); const subs=[...row.querySelectorAll("button, span.font-mono")].filter(x=>x.closest(".flex-wrap")===row||true).map(x=>({t:x.innerText.replace(/\s+/g," ").trim().slice(0,30),w:Math.round(x.getBoundingClientRect().width)})).filter(x=>x.w>0); return {row:Math.round(row.getBoundingClientRect().width),kids,subs};});
  console.log(id,w,JSON.stringify(r,null,0)); await p.close(); }
 await b.close(); srv.close(); })();
