# Brand-new states for the tours (R6): /friends with no friends, pods or requests, and a friend's page with nothing shared.
# Drawn from the shipped components (FriendsHead, RequestsBox + PanelEmpty, FriendsList's dashed empty card, PodsPane's
# empty, the friend head and strip) and rendered at 2x by render_empties.js. Usage: python3 empties.py <root>
import sys
H = sys.argv[1]; S = f'{H}/src'; A = f'{H}/project/art'
CSS = f'''@font-face{{font-family:Cinzel;src:url({A}/cinzel-variable.woff2)}}
@font-face{{font-family:Plex;src:url({A}/ibm-plex-sans-variable.woff2)}}
@font-face{{font-family:PlexMono;src:url({A}/ibm-plex-mono-500.woff2)}}
*{{box-sizing:border-box}} body{{margin:0;background:#1A1711;font-family:Plex;color:#C0B8A6}}
.v{{position:relative;overflow:hidden;background:#1A1711}}
.k{{font:500 10.5px PlexMono;letter-spacing:.16em;color:#948B78;text-transform:uppercase}}
h1{{font:700 28px Cinzel;color:#EDE6D8;margin:0;letter-spacing:.01em}}
.face{{width:64px;height:64px;border-radius:12px;border:1px dashed #494037;display:flex;align-items:center;justify-content:center;color:#A59C89;font-size:22px;flex:none}}
.ln{{font-size:14px;color:#A59C89}} .ln b{{color:#EDE6D8;font-weight:600}} .ln a{{color:#CF8745;font-weight:500;text-decoration:none}}
.pv{{font:500 11px PlexMono;color:#948B78;line-height:1.6}} .pv u{{color:#A59C89}}
.btn{{background:#CF8745;color:#14110E;font-weight:600;font-size:14.5px;border-radius:9px;display:flex;align-items:center;justify-content:center;height:44px}}
.box{{border:1px solid #2B241B;border-radius:14px;background:#1E1A15;overflow:hidden}}
.seg{{display:flex;gap:4px;background:#1A1611;padding:6px;border-bottom:1px solid #2B241B}} .seg span{{padding:7px 12px;border-radius:8px;font-size:13px;color:#A59C89}} .seg span.on{{background:#29241F;color:#CF8745}} .seg i{{font:normal 500 10.5px PlexMono;color:#948B78;margin-left:5px}}
.pe{{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:20px 18px 22px}} .pe .t{{font:700 16px Cinzel;color:#EDE6D8;margin-top:6px}} .pe .b{{font-size:13px;line-height:1.55;max-width:380px}}
.pe.lg{{padding:36px 22px 38px;gap:8px}} .pe.lg .t{{font-size:21px}} .pe.lg .b{{font-size:13.5px}}
.hm{{width:30px;height:30px;position:relative}} .hm i{{position:absolute;width:16px;height:22px;border:1.4px solid #6E6654;border-radius:3px;top:4px}} .hm i:first-child{{left:3px;transform:rotate(-10deg)}} .hm i:last-child{{left:11px;transform:rotate(8deg);border-color:#CF8745;background:#1E1A15}}
.sh{{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #2B241B}} .sh b{{font:700 15px Cinzel;color:#EDE6D8;letter-spacing:.04em}} .sh i{{font-style:normal;color:#CF8745;font-size:12px}} .dia{{width:13px;height:13px;background:#CF8745;transform:rotate(45deg);border-radius:2px}}
.dash{{margin:14px;border:1px dashed #3A3229;border-radius:12px;padding:24px 28px;display:flex;flex-direction:column;gap:6px}} .dash .t{{font:700 17px Cinzel;color:#EDE6D8}} .dash .b{{font-size:13.5px;line-height:1.55;color:#A59C89;max-width:560px}}
.ph{{display:flex;justify-content:space-between;align-items:center;padding:0 2px 12px;border-bottom:1px solid #2B241B;margin-bottom:14px}} .np{{font-size:13.5px;color:#CF8745;font-weight:500}}
.tabs{{display:flex;gap:26px;border-bottom:1px solid #2B241B}} .tabs span{{padding:0 2px 12px;font-size:15px;color:#A59C89}} .tabs span.on{{color:#EDE6D8;font-weight:600;box-shadow:inset 0 -2px #CF8745}}
.av{{width:64px;height:64px;border-radius:12px;background:#29241F;border:1px solid #3A3229;display:flex;align-items:center;justify-content:center;font:600 22px Cinzel;color:#C0B8A6;flex:none}}
'''
def requests(w):
    return (f'<div class="box" data-cut="requests" style="width:{w}px"><div class="seg"><span class="on">Waiting on you</span><span>Your requests</span><span>Trades</span></div>'
            '<div class="pe"><div class="hm"><i></i><i></i></div><div class="t">Nothing waiting on you</div><div class="b">Friend requests, and friends asking for your spares, show up here.</div></div></div>')
def friends(w):
    return (f'<div class="box" data-cut="friends" style="width:{w}px"><div class="sh"><span class="dia"></span><b>Friends</b><i>0</i></div>'
            '<div class="dash"><div class="t">No friends yet</div><div class="b">Send your friend link or code, or show its QR code at the table. Nobody can find you by name.</div></div></div>')
def pods(w):
    return (f'<div data-cut="pods" style="width:{w}px"><div class="ph"><span class="k">Pods · 0</span><span class="np">New pod</span></div>'
            '<div class="box" style="border-style:dashed;background:transparent"><div class="dash" style="border:0;margin:0"><div class="t">No pods yet</div><div class="b">A pod is a group of friends you play with. You choose which pods can see your spare cards.</div></div></div></div>')
def head_d():
    return ('<div data-cut="head" style="position:absolute;left:100px;top:36px;display:flex;gap:18px"><div class="face">+</div><div style="display:flex;flex-direction:column;gap:8px">'
            '<h1>Friends</h1><div class="ln">Friends see you as <b>Hugh</b> · <a>Change</a> · <a>Choose your signature card</a></div></div></div>'
            '<div class="pv" style="position:absolute;left:182px;top:108px">Friends can see your decks and their lists, except drafts and decks you’re building. Change this in <u>Settings</u>.</div>'
            '<div class="btn" data-cut="add" style="position:absolute;left:1123px;top:36px;width:138px">Add a friend</div>')
fe_d = (f'<div class="v" style="width:1300px;height:950px"><img src="{S}/rail-friends.png" style="position:absolute;left:0;top:0;width:62px;height:950px">' + head_d() +
        f'<div style="position:absolute;left:102px;top:160px;display:flex;flex-direction:column;gap:24px">{requests(666)}{friends(666)}</div>'
        f'<div style="position:absolute;left:812px;top:160px">{pods(448)}</div></div>')
fe_p = (f'<div class="v" style="width:390px;height:1100px"><img src="{S}/ph-head.png" style="width:390px;height:80px;display:block">'
        '<div style="padding:12px 16px 0;display:flex;flex-direction:column;gap:14px"><h1 style="font-size:24px">Friends</h1>'
        '<div data-cut="head" style="display:flex;gap:12px;align-items:flex-start"><div class="face" style="width:56px;height:56px">+</div><div style="display:flex;flex-direction:column;gap:8px"><div class="ln">Friends see you as <b>Hugh</b> · <a>Change</a></div><div class="ln"><a>Choose your signature card</a></div>'
        '<div class="pv">Friends can see your decks and their lists, except drafts and decks you’re building. Change this in <u>Settings</u>.</div></div></div>'
        '<div class="btn" data-cut="add" style="margin-top:4px">Add a friend</div>'
        f'<div style="margin-top:8px">{requests(358)}</div>{friends(358)}<div style="margin-top:10px">{pods(358)}</div></div></div>')
def fhead(left, top, phone=False):
    return (f'<div style="position:absolute;left:{left}px;top:{top}px;width:{358 if phone else 1170}px">'
            f'<div class="ln" style="font-size:14px">‹ Friends</div><div style="display:flex;gap:16px;align-items:center;margin:16px 0 {24 if phone else 26}px"><div class="av">CO</div>'
            f'<div style="display:flex;flex-direction:column;gap:6px"><h1>Colin</h1><div class="ln">Friend since today</div></div><span style="margin-left:auto;letter-spacing:2px;color:#A59C89">···</span></div>'
            f'<div class="tabs" style="{"justify-content:space-around;gap:0" if phone else "padding-left:10px"}"><span class="on" data-cut="decks">Decks</span><span data-cut="wishlist">Wishlist</span><span data-cut="spares">Spares</span></div>'
            '<div class="pe lg"><div class="hm"><i></i><i></i></div><div class="t">Colin has no decks yet</div><div class="b">A deck Colin shares shows here, with its whole list.</div></div></div>')
ge_d = (f'<div class="v" style="width:1300px;height:950px"><img src="{S}/rail-friends.png" style="position:absolute;left:0;top:0;width:62px;height:950px">' + fhead(96, 30) + '</div>')
ge_p = (f'<div class="v" style="width:390px;height:844px"><img src="{S}/ph-head.png" style="width:390px;height:80px;display:block">' + fhead(16, 96, True) +
        f'<img src="{S}/ph-tab.png" style="position:absolute;left:0;bottom:0;width:390px;height:70px"></div>')
for n, body in (('fe-d', fe_d), ('fe-p', fe_p), ('ge-d', ge_d), ('ge-p', ge_p)):
    open(f'{S}/{n}.html', 'w').write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{body}</body></html>')
