# builds the canvas from the rig's shots: python3 gen.py <shots dir> <out dir with project/>
import json,sys,os
from PIL import Image
S,P=sys.argv[1],sys.argv[2]+'/project/'
size={}
def art(n):
    im=Image.open(f'{S}/{n}.png').convert('RGB'); size[n]=(im.width//2,im.height//2); im.save(P+'art/'+n+'.webp',quality=88,method=4)
def shot(n,cap,alt):
    w,h=size[n]
    return f'<figure style="margin:0;display:flex;flex-direction:column;gap:14px;width:{w}px;flex:none"><figcaption style="font-size:20px;line-height:1.4;color:#D9D2C5">{cap}</figcaption><img src="art/{n}.webp" alt="{alt}" style="display:block;width:{w}px;height:{h}px;border-radius:12px;outline:1px solid #3A352D"></figure>'
def sec(t,line,shots):
    return f'<section style="display:flex;flex-direction:column;gap:20px"><div style="display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font-size:32px;line-height:1.25;font-weight:600">{t}</h2><p style="margin:0;font-size:21px;line-height:1.5;color:#B9B1A3;max-width:1100px">{line}</p></div><div style="display:flex;gap:40px;align-items:flex-start">'+''.join(shot(*s) for s in shots)+'</div></section>'
D=[
 ('1. Guided build is available, and the bracket choice is gone','One line says where the free build lands, so you can create the deck without choosing first. To buy cards, use Guided build. The number of cards you own no longer turns it off.',[('base-m-row','Today','Phone New deck, Guided build off with a warning'),('prop-m-row','New','Phone New deck, Guided build available'),('prop-d-row','New, desktop','Desktop New deck, Guided build available')]),
 ('2. Guided build is selected','Your answers stay on the page. The bracket line changes, because Guided build picks its own cards.',[('prop-m-picked','Phone','Phone New deck with Guided build selected and the answers kept'),('prop-d-picked','Desktop','Desktop New deck with Guided build selected and the answers kept')]),
 ('3. Your answers open the Strategy step','Lands Matter and Landfall come first, and what we read on the card fills the third spot. “Charge counters” and the two Built around lines are example text.',[('prop-m-strategy','Phone','Phone Strategy step with three themes'),('prop-d-strategy','Desktop','Desktop Strategy step with three themes')]),
 ('4. The Bracket step','Your bracket is already selected, as it is today.',[('prop-m-bracket','Phone','Phone Bracket step, Clash selected'),('prop-d-bracket','Desktop','Desktop Bracket step, Clash selected')]),
 ('5. We couldn’t read the commander','Your answers still work as themes. If there are no themes from your answers or your cards, you can try again. The first version of this board showed the wrong screen for “With no themes”.',[('prop-m-fail','With answers','Phone Strategy step with only the answered themes'),('prop-m-failnone','With no themes','Phone Strategy step with a Try again press'),('prop-d-failnone','With no themes, desktop','Desktop Strategy step with a Try again press')]),
]
for d in D:
    for s in d[2]: art(s[0])
w=128+390*2+1300+80
h=128+56+sum(88+20+110+48+max(size[s[0]][1] for s in d[2]) for d in D)
T='Guided build from Help me choose'
C=lambda k,t:f'<div style="display:flex;flex-direction:column;gap:8px;width:560px"><span style="font-size:20px;color:#D9D2C5">{k}</span><p style="margin:0;font-size:21px;line-height:1.5;padding:20px;background:#171410;border-radius:12px">{t}</p></div>'
W='3 · Clash. From your cards in these colors, a deck would be bracket 1-2.'
COPY='<section style="display:flex;flex-direction:column;gap:20px"><div style="display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font-size:32px;line-height:1.25;font-weight:600">6. The line under Bracket in Help me choose</h2><p style="margin:0;font-size:21px;line-height:1.5;color:#B9B1A3;max-width:1100px">Its ending pointed to the choice that is gone, so it is dropped.</p></div><div style="display:flex;gap:40px;align-items:flex-start">'+C('Today',W+' What reaching 3 takes depends on the commander: the new deck shows it once you pick one.')+C('New',W)+'</div></section>'
h+=420
open(P+'Main.dc.html','w').write(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{T}</title>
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
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:64px;background:#1F1C18;font-family:'IBM Plex Sans',sans-serif;color:#F3EDE2;display:flex;flex-direction:column;gap:88px">
<h1 style="margin:0;font-size:46px;line-height:1.2;font-weight:600">{T}</h1>
{chr(10).join(sec(*d) for d in D)}
{COPY}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{ renderVals() {{ return {{}}; }} }}
</script>
</body>
</html>
''')
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-22T02:00:00Z"},"title":T,"launch":{"view":"canvas"},"pages":[],"boards":{"Main.dc.html":{"x":0,"y":0,"w":w,"h":h,"title":T}},"order":["Main.dc.html"],"notes":{},"designSystems":[]},open(P+'canvas.json','w'))
print(w,h)
