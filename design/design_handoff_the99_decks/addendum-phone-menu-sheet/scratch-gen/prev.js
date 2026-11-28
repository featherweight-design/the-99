const {chromium}=require('playwright');const fs=require('fs');
const A='/home/user/featherweight-design/the-99/design/design_handoff_the99_decks/addendum-touch-sizes/art/';
(async()=>{const b=await chromium.launch();
for(const f of process.argv.slice(2)){let h=fs.readFileSync('canvas/project/'+f,'utf8');
const css=(h.match(/<helmet>([\s\S]*?)<\/helmet>/)||[])[1]||'';
let body=h.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)[1];
body=body.replace(/<sc-if value="\{\{ (isOpen|inMenu|kept|closed) \}\}"[^>]*>/g,'<div>').replace(/<sc-if[^>]*>[\s\S]*?<\/sc-if>/g,'').replace(/<\/sc-if>/g,'</div>');
body=body.replace('/_blob/1440722611927bfe082f58ccef1008f8','file://'+A+'ashling.jpg').replace(/\/_blob\/a774de9f0a1c145b7d58f048eca3f872/g,'file://'+A+'giada.jpg').replace(/\/_blob\/1440722611927bfe082f58ccef1008f8/g,'file://'+A+'ashling.jpg');
const m=h.match(/"width": (\d+), "height": (\d+)/);const w=+m[1],hh=+m[2];
const p=await b.newPage({viewport:{width:w,height:hh}});fs.writeFileSync('prev/t.html','<html><head>'+css+'</head><body>'+body+'</body></html>');
await p.goto('file://'+process.cwd()+'/prev/t.html');await p.waitForTimeout(900);await p.screenshot({path:'prev/'+f.replace('.dc.html','.png')});await p.close();}
await b.close();})();
