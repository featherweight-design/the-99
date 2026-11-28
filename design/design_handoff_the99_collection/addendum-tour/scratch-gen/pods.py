import sys
H = sys.argv[1]
def seat(label, img=None, you=False, x=False):
    inner = (f'<span style="display:block;width:100%;height:100%;border-radius:7px;background:url({H}/project/art/{img}) 50% 22%/175% auto"></span>' if img
             else f'<span style="font:600 22px Cinzel;color:#C0B8A6">{"HU" if you else label[:2].upper()}</span>')
    xx = '<span class="sx">✕</span>' if x else ''
    return (f'<div class="st"><div class="tile{" you" if you else ""}">{inner}{xx}</div><span class="nm">{label}</span></div>')
def pods(w):
    small = w < 400
    tw = 64 if small else 92
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Cinzel;src:url({H}/project/art/cinzel-variable.woff2)}}
@font-face{{font-family:Plex;src:url({H}/project/art/ibm-plex-sans-variable.woff2)}}
@font-face{{font-family:PlexMono;src:url({H}/project/art/ibm-plex-mono-500.woff2)}}
body{{margin:0;background:#1A1711;font-family:Plex;color:#EDE6D8}}
.w{{width:{w}px;padding:0 0 4px}}
.hd{{display:flex;justify-content:space-between;align-items:center;padding:0 2px 12px;border-bottom:1px solid #2B241B;margin-bottom:14px}}
.k{{font:500 10.5px PlexMono;letter-spacing:.16em;color:#948B78;text-transform:uppercase}}
.np{{font-size:13.5px;color:#CF8745;font-weight:500}}
.pc{{border:1px solid #3A3229;border-radius:14px;padding:16px 16px 6px;background:linear-gradient(115deg,#211D18 0%,#1f2422 60%,#22302a 100%);margin-bottom:12px}}
.t{{display:flex;align-items:baseline;gap:9px}} .t b{{font-size:15px;font-weight:600}} .t i{{font:normal 500 10.5px PlexMono;color:#948B78}} .t .m{{margin-left:auto;color:#A59C89;letter-spacing:2px}}
.seats{{display:flex;gap:{8 if small else 10}px;margin:14px 0 12px}}
.st{{display:flex;flex-direction:column;gap:6px}} .tile{{position:relative;width:{tw}px;height:{int(tw*.72)}px;border-radius:8px;border:1px solid #3A3229;background:#29241F;display:flex;align-items:center;justify-content:center}}
.tile.you{{border:1.5px solid #CF8745}} .nm{{font-size:12.5px;color:#C0B8A6}}
.sx{{position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;background:#14110E;border:1px solid #3A3229;font-size:10px;display:flex;align-items:center;justify-content:center;color:#C0B8A6}}
.add{{width:{tw}px;height:{int(tw*.72)}px;border-radius:8px;border:1px dashed #494037;display:flex;align-items:center;justify-content:center;font-size:{11 if small else 12}px;color:#C0B8A6;text-align:center;line-height:1.2}}
.cb{{display:flex;align-items:center;gap:10px;font-size:13.5px;color:#C0B8A6;padding:4px 0 12px}} .box{{width:16px;height:16px;border-radius:4px;background:#CF8745;color:#14110E;font-size:11px;display:flex;align-items:center;justify-content:center;font-weight:700}}
.r0{{display:flex;align-items:center;gap:10px;border-top:1px solid #2B241B;padding:12px 0 10px;font-size:13.5px;font-weight:600}} .r0 span{{font-weight:400;color:#948B78;font:500 10.5px PlexMono}} .r0 em{{margin-left:auto;font-style:normal;color:#A59C89}}
</style></head><body><div class="w">
<div class="hd"><span class="k">Pods · 2</span><span class="np">New pod</span></div>
<div class="pc"><div class="t"><b>Thursday night</b><i>3 members · yours</i><span class="m">···</span></div>
<div class="seats">{seat("You", you=True)}{seat("Colin","miku.jpg",x=True)}{seat("Max","sai.jpg",x=True)}<div class="st"><div class="add">+ Add friends</div></div></div>
<div class="cb"><span class="box">✓</span>Share my spares with this pod</div>
<div class="r0">Rule 0 check <span>4 decks</span><em>›</em></div></div>
<div class="pc" style="padding-bottom:12px"><div class="t"><b>Store league</b><i>2 members · yours</i><span class="m">···</span></div></div>
</div></body></html>'''
for name, w in (('pods-d', 448), ('pods-p', 358)):
    open(f'{H}/src/{name}.html', 'w').write(pods(w))
