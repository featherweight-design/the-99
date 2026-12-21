import sys;sys.path.insert(0,'/home/user/gen3')
from pods import PODS,PODS_A2
from marks import svg,M
src=open('/home/user/gen3/board.py').read()
LOW='--bg:#14110E;--surface:#1E1A15;--elevated:#29241F;--border-strong:#3A3229;--fg-faint:#948B78;--accent:#CF8745'
NEON='--bg:#0E0F14;--surface:#16181F;--elevated:#20222A;--border-strong:#262A35;--fg-faint:#84899B;--accent:#FF4D9A'
def cell(lbl,t,d,b): return f'''<div style="width:400px;flex:none;display:flex;flex-direction:column;gap:10px"><div style="display:flex;gap:14px;align-items:center;justify-content:center;background:var(--surface);border:1px solid var(--border-strong);border-radius:10px;padding:18px 12px;{LOW}">{svg(b,100)}{svg(b,64)}<div style="padding:8px;border-radius:8px;background:var(--surface);{NEON}">{svg(b,64)}</div></div><div style="font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{lbl}. {t}</div><div style="font-size:13px;line-height:1.55;color:#B1B6C7">{d}</div></div>'''
cells=''.join(cell(chr(65+i),*o) for i,o in enumerate(PODS))
ref=cell('Friends (kept)',*M['people'][0])
from PIL import Image
def img(u,f,w,cap):
    iw,ih=Image.open(f).size; h=round(ih*w/iw)
    return f'<figure style="margin:0;display:flex;flex-direction:column;gap:8px;flex:none"><figcaption style="font:600 11.5px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD">{cap}</figcaption><img src="{u}" alt="{cap}" width="{w}" height="{h}" style="display:block;width:{w}px;height:{h}px;border:1px solid #262A35;border-radius:10px"></figure>'
pick=cell('A, chairs (built)',*PODS_A2[1])+img('/_blob/be25f7d1411bf6ef202b73f3f71bae06','/mnt/project-files/empty-states/art/e5-pods-390.webp',390,'PODS · 390')+img('/_blob/aa428add7356a9340039394bbc940d52','/mnt/project-files/empty-states/art/e5-pods-1300.webp',560,'PODS · 1300')
doc=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pods options, R5</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">
<style>body{{margin:0}}</style>
</helmet>
<div style="width:1500px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px"><h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif">Pods options, R5</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1300px">Pods gets its own mark; Friends keeps the talk bubbles (shown last for reference). Each idea draws the pod as a group at a table rather than a conversation, with the accent across the whole piece it lights.</p></div>
<div style="display:flex;flex-direction:column;gap:10px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif">A, seats you can make out</h2><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA;max-width:1300px">The seats now draw in the faint text ink at 2px instead of the border ink, and take a chair back so they read as seats. Built and rendered in place.</p></div>
<div style="display:flex;gap:28px;align-items:flex-start">{pick}</div>
<div style="display:flex;flex-direction:column;gap:10px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif">R5 options as first drawn</h2></div>
<div style="display:flex;gap:28px">{cells}</div>
<div style="display:flex;gap:28px;border-top:1px solid #262A35;padding-top:24px">{ref}</div>
</div>
</x-dc>
</body>
</html>'''
open('/mnt/project-files/empty-states/canvas/project/PodsR5.dc.html','w').write(doc)
import json
p='/mnt/project-files/empty-states/canvas/project/canvas.json'; c=json.load(open(p))
c['boards']['PodsR5.dc.html']={"x":7700,"y":0,"w":1500,"h":1240,"title":"Pods options, R5"}
c['order'].insert(0,'PodsR5.dc.html'); json.dump(c,open(p,'w'))
