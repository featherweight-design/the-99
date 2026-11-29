# Catch-up stops R1 (2026-11-29): the states each catch-up first plays on, drawn from the shipped components the same way
# empties.py draws R6's brand-new states (its CSS, RequestsBox empty, PodsPane empty), rendered at 2x by render_catchups.js.
#  cu-fd / cu-fp : /friends with its first friend (Colin) and no pods: PodsPane draws its empty state for the first time.
#  cu-gd / cu-gp : Colin's page on its Decks tab with his first shared deck (friend-decks-tab.tsx: line + one tile).
# The Spares catch-up is drawn on the approved S0 render (v-sd-0 / v-sp-0), which already shows a friend's spares.
# Usage: python3 catchups.py <root>
import sys, re
H = sys.argv[1]; S = f'{H}/src'; A = f'{H}/project/art'
src = open(__file__.replace('catchups.py', 'empties.py')).read()
g = {}
exec(src[:src.index('def head_d')].replace("H = sys.argv[1]", f"H = {H!r}"), g)
CSS, requests, pods = g['CSS'], g['requests'], g['pods']
CSS += '''
.fr{display:flex;align-items:center;gap:14px;padding:12px 18px;border-top:1px solid #2B241B}
.fr .fa{width:40px;height:40px;border-radius:8px;background:url(%(A)s/face-giada.jpg) 50%% 25%%/cover;flex:none}
.fr .fn{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0} .fr .fn b{color:#EDE6D8;font-weight:600;font-size:15px} .fr .fn span{font-size:13px;color:#A59C89}
.fr .since{font:500 11px PlexMono;color:#948B78} .fr .ch{color:#A59C89;font-size:15px} .fr .mo{color:#A59C89;letter-spacing:2px}
.tabs i{font:normal 500 11px PlexMono;color:#948B78;margin-left:7px} .tabs span.on i{color:#CF8745}
.dl{font:500 11px PlexMono;color:#948B78;margin-top:14px}
.dt{border-radius:14px;overflow:hidden;background:#211D18;border:1px solid #2B241B;margin-top:12px}
.dt .art{position:relative;height:248px;background:url(%(A)s/art-sai.jpg) 50%% 30%%/cover}
.dt .art:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,17,14,0) 45%%,rgba(20,17,14,.92) 100%%)}
.dt .nm{position:absolute;left:14px;bottom:12px;z-index:1;display:flex;flex-direction:column;gap:3px}
.dt .nm b{font:700 18px Cinzel;color:#EDE6D8;letter-spacing:.02em} .dt .nm span{font:500 10.5px PlexMono;color:#C0B8A6}
.dt .ft{padding:10px 13px 12px;font:500 11px PlexMono;color:#A59C89}
''' % {'A': A}

def friends1(w):
    return (f'<div class="box" data-cut="friends" style="width:{w}px"><div class="sh"><span class="dia"></span><b>Friends</b><i>1</i></div>'
            '<div class="fr"><span class="fa"></span><span class="fn"><b>Colin</b><span>Giada, Font of Hope</span></span>'
            f'{"" if w < 400 else "<span class=since>since today</span>"}<span class="ch">›</span><span class="mo">···</span></div></div>')
def head_d():
    return ('<div data-cut="head" style="position:absolute;left:100px;top:36px;display:flex;gap:18px"><div class="face">+</div><div style="display:flex;flex-direction:column;gap:8px">'
            '<h1>Friends</h1><div class="ln">Friends see you as <b>Hugh</b> · <a>Change</a> · <a>Choose your signature card</a></div></div></div>'
            '<div class="pv" style="position:absolute;left:182px;top:108px">Friends can see your decks and their lists, except drafts and decks you’re building. Change this in <u>Settings</u>.</div>'
            '<div class="btn" data-cut="add" style="position:absolute;left:1123px;top:36px;width:138px">Add a friend</div>')
cu_fd = (f'<div class="v" style="width:1300px;height:950px"><img src="{S}/rail-friends.png" style="position:absolute;left:0;top:0;width:62px;height:950px">' + head_d() +
         f'<div style="position:absolute;left:102px;top:160px;display:flex;flex-direction:column;gap:24px">{requests(666)}{friends1(666)}</div>'
         f'<div style="position:absolute;left:812px;top:160px">{pods(448)}</div></div>')
cu_fp = (f'<div class="v" style="width:390px;height:1100px"><img src="{S}/ph-head.png" style="width:390px;height:80px;display:block">'
         '<div style="padding:12px 16px 0;display:flex;flex-direction:column;gap:14px"><h1 style="font-size:24px">Friends</h1>'
         '<div data-cut="head" style="display:flex;gap:12px;align-items:flex-start"><div class="face" style="width:56px;height:56px">+</div><div style="display:flex;flex-direction:column;gap:8px"><div class="ln">Friends see you as <b>Hugh</b> · <a>Change</a></div><div class="ln"><a>Choose your signature card</a></div>'
         '<div class="pv">Friends can see your decks and their lists, except drafts and decks you’re building. Change this in <u>Settings</u>.</div></div></div>'
         '<div class="btn" data-cut="add" style="margin-top:4px">Add a friend</div>'
         f'<div style="margin-top:8px">{requests(358)}</div>{friends1(358)}<div style="margin-top:10px">{pods(358)}</div></div></div>')
def fhead(left, top, phone=False):
    w = 358 if phone else 1170
    tile_w = w if phone else (w - 28) // 3
    return (f'<div style="position:absolute;left:{left}px;top:{top}px;width:{w}px">'
            f'<div class="ln" style="font-size:14px">‹ Friends</div><div style="display:flex;gap:16px;align-items:center;margin:16px 0 {24 if phone else 26}px">'
            f'<div class="av" style="background:url({A}/face-giada.jpg) 50% 25%/cover"></div>'
            f'<div style="display:flex;flex-direction:column;gap:6px"><h1>Colin</h1><div class="ln">Friend since Aug 2</div></div><span style="margin-left:auto;letter-spacing:2px;color:#A59C89">···</span></div>'
            f'<div class="tabs" style="{"justify-content:space-around;gap:0" if phone else "padding-left:10px"}"><span class="on" data-cut="decks">Decks<i>1</i></span><span data-cut="wishlist">Wishlist<i>18</i></span><span data-cut="spares">Spares<i>12</i></span></div>'
            '<div class="dl">Newest first. Select one to see the deck list.</div>'
            f'<div class="dt" style="width:{tile_w}px"><div class="art"><div class="nm"><b>Thopter Factory</b><span>Sai, Master Thopterist · Blue</span></div></div><div class="ft">99 cards</div></div></div>')
cu_gd = (f'<div class="v" style="width:1300px;height:950px"><img src="{S}/rail-friends.png" style="position:absolute;left:0;top:0;width:62px;height:950px">' + fhead(96, 30) + '</div>')
cu_gp = (f'<div class="v" style="width:390px;height:844px"><img src="{S}/ph-head.png" style="width:390px;height:80px;display:block">' + fhead(16, 96, True) +
         f'<img src="{S}/ph-tab.png" style="position:absolute;left:0;bottom:0;width:390px;height:70px"></div>')
for n, body in (('cu-fd', cu_fd), ('cu-fp', cu_fp), ('cu-gd', cu_gd), ('cu-gp', cu_gp)):
    open(f'{S}/{n}.html', 'w').write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{body}</body></html>')
print('ok')
