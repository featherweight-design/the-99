import json
D='/mnt/project-files/guided-ready-r2/'
B={'ready-1300':'6d3daaac46f5272b9ad9eaf6e8e8a60f','ready-390':'312692ad2e2c34a847e28da47d57ea55','ramp-390':'518f2886ae9a1e5d209fc524ba209e14','ramp-1300':'6c2860c4b6d62e0c45353c861563c8b0','base-br-390':'e4dfd965a39157c16eae6665b7d76f89','prop-br-390':'4d17898ca03fb2d6613ae3f83b3f6fbe'}
Z=json.load(open(D+'art/sizes.json'))
col='display:flex;flex-direction:column;'
def fig(k,label,cap,alt):
    w,h=Z['gr-'+k]
    return f'<figure style="margin:0;{col}gap:10px;width:{w}px;flex:none"><figcaption style="{col}gap:4px"><span style="font-size:15px;font-weight:600">{label}</span><span style="font-size:13px;line-height:1.5;color:#A3A8BA">{cap}</span></figcaption><img src="/_blob/{B[k]}" alt="{alt}" style="width:{w}px;height:{h}px;display:block;border-radius:14px;border:1px solid #262A35"></figure>'
def call(c,h,t): return f'<div style="display:grid;grid-template-columns:36px minmax(0,1fr);gap:8px"><span style="font:600 13px \'IBM Plex Mono\',monospace;color:#E8A25C;line-height:22px">{c}</span><p style="margin:0;font-size:14.5px;line-height:1.55;color:#B9BECE"><b style="color:#E6E8F0">{h}</b> {t}</p></div>'
def page(title,w,h,body): return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600&amp;family=IBM+Plex+Mono:wght@600&amp;family=Chakra+Petch:wght@600&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;{col}gap:36px">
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
h1=lambda t:f'<h1 style="margin:0;font:600 30px \'Chakra Petch\',sans-serif">{t}</h1>'
calls=[
('K1','Key cards.','Six cards the build added that carry the plan, each with its image, its role and why it is in. They come from different roles, and skip the cards the game plan already shows. A press opens the card.'),
('K2','A role opens in a sheet.','The same sheet the role counts on Stats open. The page underneath never changes height, whether the role has 1 card or 33.'),
('K3','Every card gets an image and one reason.','Twelve words at most, on every card, including the ones added after the first draft. Lands open the same way.'),
('K4','Buy uses the app’s buy tag, with the price.','The plain BUY text goes.'),
('K5','Built around Thranduil’s text is up to three short lines.','Ten words or so each, in place of the paragraph. The win conditions row names three, then “4 more”.'),
('K6','Bracket icons stay the same when selected.','Today the selected one switches to a larger, more detailed drawing. Every option now uses the detailed one, at one size. Upgrade a precon gets the same fix.'),
]
body=h1('Guided Ready: key cards and roles')+f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 40px">{"".join(call(*c) for c in calls)}</div>'
body+=f'<div style="display:flex;gap:48px;align-items:flex-start">{fig("ready-390","Ready, phone","K1, K4 and K5. Reasons and the short lines are sample copy.","The Ready page on a phone")}<div style="{col}gap:40px">{fig("ramp-390","Ramp, opened","K2, K3 and K4.","The Ramp role open in a sheet")}</div><div style="{col}gap:40px">{fig("base-br-390","Bracket step, today","The selected icon is a different drawing.","Bracket step today")}{fig("prop-br-390","Bracket step, new","K6. Only the outline and fill change.","Bracket step with matching icons")}</div></div>'
P=D+'canvas/project/'
open(P+'Main.dc.html','w').write(page('Guided Ready, phone',1362,2720,body))
body=h1('Desktop')+f'<div style="display:flex;gap:48px;align-items:flex-start">{fig("ready-1300","Ready","The page column is 720 wide, as today.","The Ready page on desktop")}{fig("ramp-1300","Ramp, opened","The sheet sits over the page.","The Ramp role open in a modal")}</div>'
open(P+'Desktop.dc.html','w').write(page('Guided Ready, desktop',1624,1720,body))
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-21T20:40:00Z"},"title":"Guided Ready: key cards and roles","launch":{"view":"canvas"},"pages":[],"boards":{"Main.dc.html":{"x":0,"y":0,"w":1362,"h":2720,"title":"Calls and phone"},"Desktop.dc.html":{"x":1442,"y":0,"w":1624,"h":1720,"title":"Desktop"}},"order":["Main.dc.html","Desktop.dc.html"],"notes":{},"designSystems":[]},open(P+'canvas.json','w'))
