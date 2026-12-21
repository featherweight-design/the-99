import json,sys
out=sys.argv[1]
A={"want":"/_blob/5dbea4dfae973e408cb08080de339d57","sort":"/_blob/4aacbc2ae3dbb0b57ed41076250d16de","want390":"/_blob/3442afa96ccbac25280e828401875941","fold390":"/_blob/3dba9df3cf8f37ed3a2e15f536ad5f0b"}
def page(t,w,h,body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{t}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:32px">
{body}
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
def fig(k,w,h,t,c):
    return f'''<figure style="margin:0;width:{w}px;flex:none;display:flex;flex-direction:column;gap:10px">
<figcaption style="font-size:15px;line-height:1.5;color:#B1B6C7"><strong style="color:#E6E8F0;font-weight:600">{t}</strong><br>{c}</figcaption>
<img src="{A[k]}" alt="{t}" style="width:{w}px;height:{h}px;display:block;border-radius:14px;border:1px solid #262A35">
</figure>'''
row=lambda *f:'<div style="display:flex;gap:48px;align-items:flex-start">'+"".join(f)+'</div>'
h=lambda t:f'<h1 style="margin:0;font-size:28px;font-weight:600">{t}</h1>'
desk=h("Desktop")+fig("want",1300,3000,"You want, in your Wishlist's boxes","Added to your wishlist first, then each deck by name, newest card first. A card two decks need shows in both boxes, with +1 deck on its tile.")+fig("sort",1300,820,"Sort","Newest leads while You want is on, as on your Wishlist. Every sort orders the cards inside each box.")
ph=h("Phone")+row(fig("want390",390,2700,"You want","Same boxes, two cards across."),fig("fold390",390,1700,"Boxes folded","Press a heading to fold its box. Folds are remembered, as on your Wishlist."))
open(out+"/Main.dc.html","w").write(page("Desktop",1412,4190,desk)); open(out+"/Phone.dc.html","w").write(page("Phone",940,3020,ph))
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-21T22:20:00Z"},"title":"Friend's spares by deck","launch":{"view":"canvas"},"pages":[],"boards":{"Main.dc.html":{"x":0,"y":0,"w":1412,"h":4190,"title":"Desktop"},"Phone.dc.html":{"x":1492,"y":0,"w":940,"h":3020,"title":"Phone"}},"order":["Main.dc.html","Phone.dc.html"],"notes":{},"designSystems":[]},open(out+"/canvas.json","w"))
