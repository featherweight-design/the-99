import json,os
O="/mnt/project-files/trade-picker-groups/canvas/project"
B=dict(zip("rest-390 sel-390 two-390 yours-390 rest-1300 sel-1300 two-1300 yours-1300".split(),"b7022c714467e17d44cf327c29562588 2f8094f9a829a43d943e4842155ec99c 588b1ec61fef317294724a9e41940ad6 0d2a7d80f97242f2ba8e3455a4b36d16 bd88a0978d6dab0c7fda03cacdad1bc1 9aec3826b546620fc218b641cb23530f 493e4431a6ec61d9f8a71159821f77b8 408a538bdee68edad1eade4e8d42cf84".split()))
F=[("rest","At rest","Wanted sits beside the search on both sides, and stays pinned with it as you scroll."),
("sel","Wanted open","The same groups and order as You want on Colin's Spares tab. Counts are cards Colin can spare. Choose as many as you like."),
("two","Two groups on","Each group shows as a chip you can remove. A card already in the trade stays there, and one line says it is hidden here."),
("yours","Your spares","One group: what Colin wants. Colin's decks and how they added a card stay private.")]
def page(t,w,h,b): return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;height:{h}px;box-sizing:border-box;padding:48px 56px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:32px">
<h1 style="margin:0;font-size:28px;font-weight:600">{t}</h1>
<div style="display:flex;gap:40px;align-items:flex-start">{b}</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def row(s,w,h): return "".join(f'''<figure style="margin:0;width:{w}px;flex:none;display:flex;flex-direction:column;gap:14px">
<figcaption style="min-height:96px;font-size:15px;line-height:1.5;color:#B1B6C7"><strong style="color:#E6E8F0;font-weight:600">{t}</strong><br>{c}</figcaption>
<img src="/_blob/{B[k+"-"+s]}" alt="{t}" style="width:{w}px;height:{h}px;display:block;border-radius:14px;border:1px solid #262A35">
</figure>''' for k,t,c in F)
bs=[("Main.dc.html","Phone",390,844,"390"),("Desktop.dc.html","Desktop",700,900,"1300")]
y=0;boards={}
for f,t,w,h,s in bs:
    W=4*(w+2)+120+112; H=h+290
    open(f"{O}/{f}","w").write(page(t,W,H,row(s,w,h))); boards[f]={"x":0,"y":y,"w":W,"h":H,"title":t}; y+=H+120
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-22T16:00:00Z"},"title":"Filter a trade by wishlist group","launch":{"view":"canvas"},"pages":[],"boards":boards,"order":[b[0] for b in bs],"notes":{},"designSystems":[]},open(f"{O}/canvas.json","w"))
