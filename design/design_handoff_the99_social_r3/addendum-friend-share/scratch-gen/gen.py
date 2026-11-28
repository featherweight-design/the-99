# Share spares with a friend, R1 (2026-11-28). python3 gen.py <root>  -> <root>/project/*.dc.html + canvas.json
# Hand-drawn boards on the default theme's tokens (src/app/globals.css). Geometry and copy read from main 9fc3fdd:
# friend-head.tsx, friend-strip.tsx, friend-spares-tab.tsx (Empty), pod-card.tsx (the share label), ui/checkbox.tsx,
# ui/button.tsx (PRIMARY bone, GHOST, ACTION_SIZE), settings/spares-section.tsx (WhoSees), feed/feed-item.tsx,
# lib/copy/{social,feed,push,settings}.ts.
import sys, os, json
ROOT = sys.argv[1]
FILES = '--files' in sys.argv
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
B = lambda i: "/_blob/" + i
# Faces and deck art are art crops (crops of the card images, as the app draws commander art); spare tiles are whole cards.
_F = {"colin": "ghalta", "peter": "killian", "chris": "zada", "maya": "sai", "dina": "miku", "you": "ashling", "deck2": "lathliss",
      "sokka": "c-sokka", "beorn": "c-beorn", "atreus": "c-atreus", "a1": "dina", "a2": "doom", "a3": "giada", "a4": "gisa", "a5": "jace",
      "a6": "ool", "a7": "quintorius", "a8": "rootha", "a9": "tchalla", "a10": "zimone", "a11": "c-aang-swift-savior", "a12": "c-ajani-unrelenting",
      "a13": "c-alrund", "a14": "c-arlinn", "a15": "c-bard-king-of-dale", "a16": "c-cayth", "a17": "c-fire-lord-zuko", "a18": "c-hakoda"}
BLOB = {'ashling': '75c1193ff3c16b13130715b01dcda3ca', 'c-aang-swift-savior': '13de2f28baf1dc85f8c34bd9760767a0', 'c-ajani-unrelenting': 'af1202e2313ef2534332565eeb68f744', 'c-alrund': '9caf6adebcb54904256dcc71605f7a0e', 'c-arlinn': '43e720c21a395e490c47893b0b314aba', 'c-bard-king-of-dale': '1a3709b26dba5bec72395b6a78b206c3', 'c-cayth': '0e1a7034380f769661659af7f8b89aa7', 'c-fire-lord-zuko': '591c4e9decff95f0e4b29ae7a9b4d7ee', 'c-hakoda': 'bcf9f4c5927043952acc405607c48244', 'dina': '3884d948271b7376c2bca243385b8234', 'doom': 'd05396724f6024fb981954571922796d', 'ghalta': 'fd0140feae9bb25f8d1ac9778f7b97b7', 'giada': '90911a0732c7089d0ba73f3b69e6f9e2', 'gisa': '92d6b6b6cf7bb4147cd4ce30fdc1d92b', 'jace': 'cf0b96928f161dc5b02fe69fd84dd9f8', 'killian': '6438f9de709d4ee8a4506d881bbafe5b', 'lathliss': '1cd2869a596fe7ba78a2f63521883ba8', 'miku': 'c1ba1a7cc8c0c9a17e0efffdf711b644', 'ool': '1c482cd9a7f81f738b3e7abd627a3fd2', 'quintorius': '4a763aae91e6435272d28cb5ccf2194c', 'rootha': '2a3da7f7df34579f3d188df183b05ccf', 'sai': '96a1808810e199212a5d2bdce4694b9a', 'tchalla': '2df2b1ba49d9aaaa1f72145b8e5cf2f8', 'zada': 'b9489cfa3cde3149f3f04173247d40f3', 'zimone': 'e55eb8fef58f9452ff138c8af76fae85', 'c-sokka': '9a6709e07bcdf3b55339778fba8209e8', 'c-beorn': '6ca300a65752263ebf31f459b0d258af', 'c-atreus': '2fd1591304f5ad2789a42712f42bc8e2'}
ART = {k: B(BLOB[v]) for k, v in _F.items()}

if FILES:  # the repo copy: art/ beside the boards
    ART = {k: f"art/{v}.jpg" for k, v in _F.items()}
BG, SURF, RAISED, RAIL, INSET, ELEV = "#14110E", "#1E1A15", "#211D18", "#1A1611", "#1B1712", "#29241F"
BORDER, BS, BDASH = "#2B241B", "#3A3229", "#494037"
FG, BODY, MUT, FAINT, LOCKED = "#EDE6D8", "#C0B8A6", "#A59C89", "#948B78", "#6E6654"
ACC, ACC_DIM, FACT, OK = "#CF8745", "#6B482A", "#8FA6BE", "#6FA368"
SANS, MONO, DISP = "'IBM Plex Sans',sans-serif", "'IBM Plex Mono',monospace", "'Cinzel',serif"
CANVAS = "#0A0B0F"
FONT = ('<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500'
        '&amp;family=Cinzel:wght@600;700;800;900&amp;display=swap" rel="stylesheet">')

def page(title, w, h, body, script="", props=None):
    pr = {"$preview": {"width": w, "height": h}}
    if props: pr.update(props)
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
a{{color:{ACC}}}a:hover{{color:#DE9757}}
</style>
</helmet>
<div style="width:{w}px;height:{h}px;position:relative;overflow:hidden;box-sizing:border-box;background:{CANVAS};font-family:{SANS};color:{FG}">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{json.dumps(pr)}'>
class Component extends DCLogic {{
{script or "renderVals() { return {}; }"}
}}
</script>
</body>
</html>
'''

# ---------------- icons ----------------
def svg(d, s=20, sw=1.7):
    return (f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>')
I_HOME = svg('<path d="M4 11l8-6.5 8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>', 22)
I_COLL = svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 22)
I_CMD = svg('<path d="M4 8l4 3 4-6 4 6 4-3-2 11H6z"/>', 22)
I_DECKS = svg('<rect x="6" y="3" width="12" height="17" rx="2"/><path d="M3.5 6.5v12a2 2 0 0 0 2 2H15"/>', 22)
I_FRIENDS = svg('<circle cx="9" cy="9" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><circle cx="17" cy="8" r="2.6"/><path d="M16.5 13.5c2.4.2 4 1.9 4.5 4.5"/>', 22)
I_X = svg('<path d="M6 6l12 12M18 6L6 18"/>', 14, 2)
DOTS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>'
DIAMOND = f'<span aria-hidden="true" style="display:inline-block;width:6px;height:6px;transform:rotate(45deg);background:{ACC};flex:none"></span>'

# ---------------- parts ----------------
def face(who, s, r=None):
    r = r if r is not None else (13 if s >= 56 else 10 if s >= 36 else 8 if s >= 30 else 7)
    return (f'<span style="display:block;flex:none;width:{s}px;height:{s}px;border-radius:{r}px;overflow:hidden;background:{ELEV}">'
            f'<img src="{ART[who]}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 35%;display:block"></span>')

def checkbox(label, on=False, size=13, busy=False, aria=None):
    box = (f'background:{ACC};border:1.5px solid {ACC};color:{BG}' if on else f'background:transparent;border:1.5px solid {FAINT};color:transparent')
    return (f'<label style="position:relative;display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;font:400 {size}px/1.35 {SANS};color:{BODY}">'
            f'<input type="checkbox" {"checked" if on else ""} {('aria-label="'+aria+'"') if aria else ""} style="position:absolute;opacity:0;width:18px;height:18px;margin:0">'
            f'<span aria-hidden="true" style="width:18px;height:18px;box-sizing:border-box;border-radius:4px;{box};display:flex;align-items:center;justify-content:center;font:700 12px/1 {SANS};flex:none">✓</span>'
            f'<span>{label}</span></label>')

def mono(t, c=FAINT, s=11, extra=""):
    return f'<p style="margin:0;font:400 {s}px/1.5 {MONO};color:{c};{extra}">{t}</p>'

def primary(t, w=None):
    ww = f"width:{w};" if w else ""
    return (f'<button type="button" style="all:unset;box-sizing:border-box;{ww}display:inline-flex;align-items:center;justify-content:center;min-height:44px;'
            f'border-radius:8px;padding:0 16px;background:{FG};color:{BG};font:600 13px/1 {SANS};cursor:pointer">{t}</button>')

def ghost(t, disabled=False, h=44, s=13):
    c = FAINT if disabled else FG
    return (f'<button type="button" {"disabled" if disabled else ""} style="all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:{h}px;'
            f'border-radius:8px;padding:0 14px;border:1px solid {BS};color:{c};font:500 {s}px/1 {SANS};cursor:{"default" if disabled else "pointer"}">{t}</button>')

def caption(code, t, sub="", fixed=False):
    s = f'<div style="font:400 12px/1.5 {MONO};color:{MUT};margin-top:4px;max-width:520px">{sub}</div>' if sub else ""
    return (f'<div style="margin-bottom:14px;{"min-height:78px" if fixed else ""}"><div style="display:flex;gap:10px;align-items:baseline">'
            f'<span style="font:500 13px/1 {MONO};color:{ACC}">{code}</span><span style="font:600 17px/1.3 {SANS};color:{FG}">{t}</span></div>{s}</div>')

def board_head(kick, title, sub):
    return (f'<div style="position:absolute;left:40px;top:34px;right:40px">'
            f'<div style="font:500 12px/1 {MONO};letter-spacing:.14em;text-transform:uppercase;color:{ACC}">{kick}</div>'
            f'<h1 style="margin:10px 0 0;font:700 30px/1.2 {DISP};color:{FG}">{title}</h1>'
            f'<p style="margin:8px 0 0;font:400 15px/1.55 {SANS};color:{BODY};max-width:1100px">{sub}</p></div>')

# ---------------- the shipped shell (nav.tsx, nav-icons.tsx, marks.tsx, account-menu.tsx, help-root.tsx, card-search.tsx) ----------------
SINK = "#18140F"
def nsvg(d, s=19, sw=1.5):
    return (f'<svg width="{s}" height="{s}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>')
NAV = [("Home", nsvg('<path d="M3 9.2 10 3.6l7 5.6V16a1 1 0 0 1-1 1h-3.5v-4.2h-5V17H4a1 1 0 0 1-1-1z"/>')),
       ("Collection", nsvg('<rect x="3.2" y="3.2" width="5.8" height="5.8" rx="1.2"/><rect x="11" y="3.2" width="5.8" height="5.8" rx="1.2"/><rect x="3.2" y="11" width="5.8" height="5.8" rx="1.2"/><rect x="11" y="11" width="5.8" height="5.8" rx="1.2"/>')),
       ("Commanders", nsvg('<path d="M3 14.5 4.4 6l3.2 3.6L10 4l2.4 5.6L15.6 6 17 14.5z"/><path d="M3 16.6h14"/>')),
       ("Decks", nsvg('<rect x="6.6" y="3.2" width="10" height="13" rx="1.6"/><path d="M4.2 5.4A1.6 1.6 0 0 0 3.4 6.8v8.6a1.6 1.6 0 0 0 1.6 1.6h8.2"/>')),
       ("Friends", nsvg('<circle cx="7.6" cy="7.4" r="2.7"/><path d="M2.8 16.4c.5-2.9 2.4-4.5 4.8-4.5s4.3 1.6 4.8 4.5"/><path d="M12.4 4.9a2.4 2.4 0 1 1 1.3 4.5"/><path d="M14.6 11.6c1.5.5 2.4 1.9 2.7 4"/>'))]
def search_glyph(sz, sw):
    return nsvg('<circle cx="8.6" cy="8.6" r="5.6"/><path d="M12.8 12.8 17 17"/>', sz, sw)

def crowned(small, large, numeral, weight, baseline, bottom):
    import math
    sd, ld = small * math.sqrt(2), large * math.sqrt(2)
    cw = sd + 3 + ld + 3 + sd
    ch = ld
    tw = max(cw, numeral * 1.15) + 4
    th = ch + baseline + bottom
    x0 = tw / 2 - cw / 2
    def dia(cx, cy, d):
        h = d / 2
        return f'<path d="M{cx:.2f} {cy-h:.2f} L{cx+h:.2f} {cy:.2f} L{cx:.2f} {cy+h:.2f} L{cx-h:.2f} {cy:.2f}Z" fill="{ACC}"/>'
    cy = ch / 2
    ds = dia(x0 + sd / 2, cy, sd) + dia(x0 + sd + 3 + ld / 2, cy, ld) + dia(x0 + cw - sd / 2, cy, sd)
    return (f'<svg role="img" aria-label="The 99" viewBox="0 0 {tw:.2f} {th:.2f}" width="{tw:.2f}" height="{th:.2f}" style="overflow:visible;display:block">{ds}'
            f'<text x="{tw/2:.2f}" y="{ch+baseline:.2f}" text-anchor="middle" font-family="Cinzel, serif" font-weight="{weight}" font-size="{numeral}" fill="{FG}">99</text></svg>')

def acct_face(size, round_=True):
    r = "50%" if round_ else "11px"
    return (f'<span style="display:block;width:{size}px;height:{size}px;box-sizing:border-box;border-radius:{r};overflow:hidden;'
            f'border:1px solid {BS if round_ else ACC};background:{SURF}"><img src="{ART["you"]}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 35%;display:block"></span>')

def tabbar(cur="Friends"):
    cells = "".join(
        f'<a href="#" {"aria-current=\"page\"" if t == cur else ""} style="flex:1;min-width:0;height:52px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;'
        f'{"background:"+INSET+";color:"+FG if t == cur else "color:"+FAINT}">{ic}<span style="font:400 9px/1.2 {MONO};letter-spacing:.06em;white-space:nowrap">{t}</span></a>' for t, ic in NAV)
    return (f'<nav aria-label="Main" style="position:absolute;left:0;right:0;bottom:0;height:74px;box-sizing:border-box;padding:8px 8px 14px;'
            f'display:flex;align-items:center;background:{RAIL};border-top:1px solid {BORDER}">{cells}</nav>')

def mobile_header():
    return (f'<header style="position:absolute;left:0;right:0;top:0;height:79px;box-sizing:border-box;padding:20px 20px 14px;display:flex;align-items:center;justify-content:space-between;'
            f'background:{BG};border-bottom:1px solid {BORDER};z-index:2">'
            f'<div style="display:flex;align-items:flex-end;gap:3px"><span style="padding-bottom:4px;font:400 9px/1 {MONO};letter-spacing:.4em;color:{ACC}">THE</span>{crowned(5, 7, 24, 800, 30, 4)}</div>'
            f'<div style="display:flex;align-items:center">'
            f'<button type="button" aria-label="Search cards" style="all:unset;margin-right:2px;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:{MUT}">{search_glyph(20, 1.6)}</button>'
            f'<div style="display:flex;align-items:center;gap:6px">'
            f'<button type="button" aria-label="Help" style="all:unset;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font:500 17px/1 {MONO};color:{MUT}">?</button>'
            f'<button type="button" aria-label="Account" style="all:unset;padding:3px">{acct_face(38, False)}</button></div></div></header>')

def rail(cur="Friends"):
    slot = lambda t, ic: (f'<a href="#" aria-label="{t}" {"aria-current=\"page\"" if t == cur else ""} style="width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;'
                          f'{"background:"+ELEV+";color:"+FG if t == cur else "color:"+FAINT}">{ic}</a>')
    return (f'<aside style="position:absolute;left:0;top:0;bottom:0;width:62px;box-sizing:border-box;padding:14px 0;display:flex;flex-direction:column;align-items:center;'
            f'background:{RAIL};border-right:1px solid {BORDER}">'
            f'<div style="margin-bottom:20px">{crowned(6, 8.5, 23, 900, 22, 5)}</div>'
            f'<nav aria-label="Main" style="display:flex;flex-direction:column;align-items:center;gap:4px">'
            f'<button type="button" aria-label="Search cards" style="all:unset;width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:{MUT}">{search_glyph(19, 1.5)}</button>'
            f'<span aria-hidden="true" style="margin:6px 0;width:24px;height:1px;background:{BS}"></span>'
            + "".join(slot(t, ic) for t, ic in NAV) +
            f'</nav><div style="margin-top:auto;display:flex;flex-direction:column;align-items:center">'
            f'<button type="button" aria-label="Help" style="all:unset;margin-bottom:6px;width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font:500 16px/1 {MONO};color:{FAINT}">?</button>'
            f'<button type="button" aria-label="Account" style="all:unset;padding:3px">{acct_face(30)}</button></div></aside>')

def phone(inner, h=700, nav=True, label=None, cur="Friends", header=True):
    """h is the height below the header: the frame is h + 79 with the header."""
    top = 79 if header else 0
    return (f'<div style="position:relative;width:390px;height:{h + top}px;border-radius:22px;overflow:hidden;background:{BG};border:1px solid {BORDER};flex:none">'
            f'{mobile_header() if header else ""}<div style="position:absolute;inset:{top}px 0 {74 if nav else 0}px 0;overflow:hidden">{inner}</div>{tabbar(cur) if nav else ""}</div>')

def desk(inner, w=1280, h=520, cur="Friends"):
    return (f'<div style="position:relative;width:{w}px;height:{h}px;border-radius:14px;overflow:hidden;background:{BG};border:1px solid {BORDER};flex:none">'
            f'{rail(cur)}<div style="position:absolute;left:62px;right:0;top:0;bottom:0;overflow:hidden">{inner}</div></div>')

# ---------------- the friend page ----------------
FR = {"colin": "Colin", "peter": "Peter", "chris": "Chris", "maya": "Maya", "dina": "Dina"}

def strip(cur, counts, phone_=True):
    cells = []
    for t in ["Decks", "Wishlist", "Spares"]:
        on = t == cur
        n = counts.get(t)
        fig = f'<span style="font:400 12px/1 {MONO};color:{FAINT}">{n}</span>' if n is not None else ""
        st = f"flex:1;justify-content:center;" if phone_ else "padding:0 4px;"
        cells.append(f'<a href="#" {"aria-current=\"page\"" if on else ""} style="{st}display:flex;align-items:center;gap:7px;height:44px;text-decoration:none;'
                     f'box-sizing:border-box;border-bottom:2px solid {ACC if on else "transparent"};color:{FG if on else MUT};font:500 14px/1 {SANS}">{t}{fig}</a>')
    gap = "" if phone_ else "gap:28px;"
    mx = "margin:18px -14px 0;padding:0 4px 0 6px;" if phone_ else "margin:22px 0 0;"
    return f'<nav aria-label="Friend sections" style="display:flex;{gap}{mx}border-bottom:1px solid {BORDER}">{"".join(cells)}</nav>'

def share_row(who, state, wash=False, phone_=True):
    """state: off | on | asked | pod | podon"""
    n = FR[who]
    on = state in ("on", "podon")
    line = {
        "off": "",
        "on": mono(f"{n} can see them, ask for one and offer a trade.", FAINT),
        "asked": f'<p style="margin:0;display:flex;align-items:center;gap:7px;font:400 11px/1.5 {MONO};color:{ACC}">{DIAMOND}{n} asked to see them · 2 days ago</p>',
        "pod": mono(f"{n} already sees them through Tuesday Pod.", FAINT),
        "podon": mono(f"{n} also sees them through Tuesday Pod.", FAINT),
    }[state]
    box = (f"margin:10px -10px 0;padding:0 10px 6px;border-radius:10px;background:color-mix(in oklab,{ACC} 12%,transparent);box-shadow:inset 0 0 0 1px {ACC_DIM}"
           if wash else "margin-top:10px;padding-bottom:2px")
    return f'<div data-share-row style="{box}">{checkbox("Share my spares", on, aria=f"Share my spares with {n}")}<div style="margin-top:-8px">{line}</div></div>'

def friend_head(who, phone_=True):
    n = FR[who]
    s = 56 if phone_ else 64
    return (f'<a href="#" style="font:400 14px/1.4 {SANS};color:{MUT};text-decoration:none">‹ Friends</a>'
            f'<div style="margin-top:14px;display:flex;align-items:center;gap:16px">{face(who, s, 13 if phone_ else 14)}'
            f'<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px">'
            f'<h1 style="margin:0;font:700 {24 if phone_ else 28}px/1.2 {DISP};color:{FG}">{n}</h1>'
            f'<p style="margin:0;font:400 13px/1.4 {SANS};color:{MUT}">Friend since Oct 2</p></div>'
            f'<button type="button" aria-label="Actions for {n}" style="all:unset;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:{MUT};border-radius:8px">{DOTS}</button></div>')

def deck_tiles(phone_=True):
    def t(art, name, cmd):
        return (f'<div style="border:1px solid {BS};border-radius:14px;overflow:hidden;background:{SURF}">'
                f'<div style="position:relative;height:{118 if phone_ else 150}px;overflow:hidden"><img src="{art}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%;display:block">'
                f'<div style="position:absolute;inset:auto 0 0 0;height:80px;background:linear-gradient(to top,rgba(20,17,14,.92),rgba(20,17,14,0))"></div>'
                f'<div style="position:absolute;left:12px;right:12px;bottom:10px"><div style="font:700 17px/1.2 {DISP};color:{FG}">{name}</div>'
                f'<div style="font:400 11.5px/1.4 {MONO};color:{BODY};margin-top:2px">{cmd}</div></div></div></div>')
    cols = "1fr" if phone_ else "repeat(3,minmax(0,1fr))"
    return (mono("Newest first. Open one to see its list.", FAINT, 11, "margin-top:12px") +
            f'<div style="display:grid;grid-template-columns:{cols};gap:{12 if phone_ else 20}px;margin-top:12px">'
            + t(ART["colin"], "Stampede Season", "Ghalta, Primal Hunger · 100 cards") + t(ART["deck2"], "Dragon Fire", "Lathliss · 100 cards")
            + (t(ART["dina"], "Vocaloid Tempo", "Miku · 100 cards") if not phone_ else "") + '</div>')

def friend_page_phone(who, state, tab="Decks", counts=None, body=None, wash=False):
    counts = counts or {"Decks": 6, "Wishlist": 14}
    inner = (f'<div style="padding:18px 14px 0">{friend_head(who)}{share_row(who, state, wash)}{strip(tab, counts)}'
             f'{body if body is not None else deck_tiles()}</div>')
    return phone(inner)

def friend_page_desk(who, state, tab="Decks", counts=None, body=None, h=560, wash=False):
    counts = counts or {"Decks": 6, "Wishlist": 14}
    inner = (f'<div style="padding:28px 34px 0">{friend_head(who, False)}<div style="max-width:520px">{share_row(who, state, wash, False)}</div>'
             f'{strip(tab, counts, False)}{body if body is not None else deck_tiles(False)}</div>')
    return desk(inner, h=h)

# ---------------- the empty state ----------------
def card_back(rot, x, y, w=54, h=75, empty=False):
    if empty:
        return (f'<span style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;border-radius:5px;'
                f'border:1.5px dashed {BDASH};transform:rotate({rot}deg)"></span>')
    return (f'<span style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;border-radius:5px;background:{RAISED};'
            f'border:1px solid {BS};transform:rotate({rot}deg);box-shadow:0 3px 10px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center">'
            f'<span style="position:absolute;inset:5px;border-radius:3px;border:1px solid {ACC_DIM}"></span>'
            f'<span style="width:12px;height:12px;transform:rotate(45deg);border:1.5px solid {ACC_DIM}"></span></span>')

def graphic(who, kind):
    """kind: down (not shared) | asked | open (shared, none)"""
    empty = kind == "open"
    badge = (f'<span style="position:absolute;right:-3px;top:-3px;width:12px;height:12px;border-radius:50%;background:{BG};display:flex;align-items:center;justify-content:center">'
             f'<span style="width:6px;height:6px;transform:rotate(45deg);background:{ACC}"></span></span>') if kind == "asked" else ""
    return (f'<div aria-hidden="true" style="position:relative;width:150px;height:104px;flex:none">'
            f'{card_back(-12, 22, 16, empty=empty)}{card_back(0, 48, 8, empty=empty)}{card_back(12, 74, 16, empty=empty)}'
            f'<span style="position:absolute;left:96px;top:62px;padding:2px;border-radius:12px;background:{BG}"><span style="position:relative;display:block">{face(who, 40, 10)}{badge}</span></span></div>')

def empty_state(who, kind, phone_=True):
    n = FR[who]
    if kind == "down":
        title = f"{n}’s spares are face down"
        body = f"{n} hasn’t shared them with you yet. Once they do, you’ll see every card they have spare, and can ask for one or offer a trade."
        act = primary(f"Ask {n} to share")
        foot = f"{n} gets one notification. You can ask once every 14 days."
    elif kind == "asked":
        title = f"{n}’s spares are face down"
        body = f"You asked {n} to share on Nov 26. When they turn it on, their spares show here."
        act = ghost("✓ Asked", disabled=True)
        foot = "You can ask again on Dec 10."
    else:
        title = f"{n} has no spares to show"
        body = f"{n} shares with you. When they have a copy no deck of theirs is asking for, it shows here."
        act = ""
        foot = ""
    actrow = f'<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px;align-items:{"stretch" if phone_ else "flex-start"}">{act}{mono(foot, FAINT, 11, "text-align:center" if phone_ else "") if foot else ""}</div>' if act else ""
    text = (f'<div style="display:flex;flex-direction:column;gap:6px;min-width:0;{"align-items:center;text-align:center" if phone_ else ""}">'
            f'<p style="margin:0;font:700 {18 if phone_ else 19}px/1.3 {DISP};color:{FG}">{title}</p>'
            f'<p style="margin:0;max-width:600px;font:400 14px/1.6 {SANS};color:{MUT}">{body}</p></div>')
    if phone_:
        return (f'<div style="margin-top:16px;border:1px dashed {BDASH};border-radius:12px;padding:22px 20px;display:flex;flex-direction:column;align-items:center">'
                f'{graphic(who, kind)}<div style="height:14px"></div>{text}<div style="align-self:stretch">{actrow}</div></div>')
    return (f'<div style="margin-top:18px;border:1px dashed {BDASH};border-radius:12px;padding:30px 32px;display:flex;gap:30px;align-items:center">'
            f'{graphic(who, kind)}<div style="flex:1;min-width:0">{text}{actrow}</div></div>')

# ---------------- the feed row ----------------
def feed_pic(who):
    return (f'<span aria-hidden="true" style="position:relative;display:block;width:46px;height:64px;flex:none">'
            f'<span style="position:absolute;inset:0;border-radius:4px;background:{RAISED};border:1px solid {BS};box-sizing:border-box">'
            f'<span style="position:absolute;inset:4px;border-radius:3px;border:1px solid {ACC_DIM}"></span>'
            f'<span style="position:absolute;left:17px;top:26px;width:10px;height:10px;transform:rotate(45deg);border:1.5px solid {ACC_DIM}"></span></span>'
            f'<span style="position:absolute;right:-6px;bottom:-5px;width:24px;height:24px;border-radius:7px;overflow:hidden;border:1.5px solid {INSET}">{face(who, 24, 0)}</span></span>')

def card_pic(art, who=None):
    f_ = (f'<span style="position:absolute;right:-6px;bottom:-5px;width:24px;height:24px;border-radius:7px;overflow:hidden;border:1.5px solid {INSET}">{face(who, 24, 0)}</span>' if who else "")
    return (f'<span aria-hidden="true" style="position:relative;display:block;width:46px;height:64px;flex:none">'
            f'<img src="{art}" alt="" style="width:46px;height:64px;border-radius:4px;object-fit:cover;display:block">{f_}</span>')

def feed_row(pic, kick, age, title, line, press="", unseen=True, waiting=False, dismiss=False, desk_=False, first=False):
    kc = ACC if waiting and unseen else (FAINT if unseen else LOCKED)
    dot = DIAMOND if unseen else ""
    x = (f'<button type="button" aria-label="Hide this for good" style="all:unset;position:absolute;right:{8 if desk_ else 4}px;top:{8 if desk_ else 4}px;width:34px;height:34px;'
         f'display:flex;align-items:center;justify-content:center;color:{FAINT};border-radius:8px">{I_X}</button>') if dismiss else ""
    txt = (f'<div style="display:flex;flex-direction:column;gap:3px;min-width:0;{"padding-right:34px" if dismiss and not desk_ else ""}">'
           f'<div style="display:flex;align-items:center;gap:7px">{dot}<span style="font:500 9.5px/1 {MONO};letter-spacing:.12em;text-transform:uppercase;color:{kc}">{kick}</span>'
           f'<small style="font:400 10.5px/1 {MONO};color:{FAINT}">{age}</small></div>'
           f'<p style="margin:0;font:600 14px/1.35 {SANS};color:{FG}">{title}</p>'
           f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{BODY}">{line}</p></div>')
    bt = "" if first else f"border-top:1px solid {BORDER};"
    if desk_:
        return (f'<div style="position:relative;{bt}display:grid;grid-template-columns:46px minmax(0,1fr) auto;align-items:center;gap:0 14px;padding:12px {54 if dismiss else 16}px 12px 16px">'
                f'{pic}{txt}<div>{press}</div>{x}</div>')
    pr = f'<div style="grid-column:2;margin-top:7px">{press}</div>' if press else ""
    return (f'<div style="position:relative;{bt}display:grid;grid-template-columns:46px minmax(0,1fr);gap:0 12px;padding:12px 14px">'
            f'<div style="grid-row:span 2;align-self:start">{pic}</div>{txt}{pr}{x}</div>')

def small_press(t, primary_=False):
    if primary_:
        return (f'<button type="button" style="all:unset;box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;border-radius:8px;padding:0 14px;'
                f'background:{FG};color:{BG};font:600 13px/1 {SANS};cursor:pointer">{t}</button>')
    return f'<a href="#" style="display:inline-flex;align-items:center;min-height:44px;font:500 13.5px/1 {SANS};color:{ACC};text-decoration:none">{t}</a>'

def whats_new(rows, desk_=False, count="2 new"):
    return (f'<div style="display:flex;align-items:baseline;justify-content:space-between;min-height:44px;align-items:center">'
            f'<h2 style="margin:0;font:600 17px/1.2 {DISP};color:{FG}">What’s new</h2><span style="font:400 11px/1 {MONO};color:{FAINT}">{count}</span></div>'
            f'<div style="margin-top:6px;border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">{"".join(rows)}</div>')

def ask_row(desk_=False, state="open", who="colin", asker="Ash", asker_face="you"):
    if state == "open":
        return feed_row(feed_pic(asker_face), "Spares ask", "2h", f"{asker} asks to see your spares",
                        f"One share lets {asker} see them, ask for one and offer a trade.",
                        small_press("Share my spares", True), waiting=True, dismiss=True, desk_=desk_, first=True)
    return feed_row(feed_pic(asker_face), "Spares ask", "2h", f"You share your spares with {asker}",
                    f'{asker} can see them now. <a href="#" style="color:{ACC};text-decoration:none">Change it on {asker}’s page ›</a>',
                    unseen=False, desk_=desk_, first=True)

def drop_row(desk_=False):
    return feed_row(card_pic(ART["beorn"]), "Price drop", "5h", "Beorn, Skin-Changer is cheaper",
                    f'<s style="color:{FAINT};font-family:{MONO}">$3.10</s> <span style="color:{OK};font-family:{MONO}">↓ $2.40</span> at the cheapest printing.',
                    unseen=True, desk_=desk_)

def shared_row(desk_=False, who="colin"):
    n = FR[who]
    return feed_row(feed_pic(who), "Spares", "now", f"{n} shared their spares with you", f"{n} has 212 spares. 3 are on your wishlist.",
                    small_press(f"See {n}’s spares ›"), desk_=desk_, first=True)

def push_card(title, body, w=358):
    return (f'<div style="width:{w}px;box-sizing:border-box;border-radius:20px;padding:12px 14px;background:rgba(58,54,50,.92);display:flex;gap:11px;align-items:flex-start;'
            f'align-self:flex-start;box-shadow:0 8px 24px rgba(0,0,0,.4);font-family:-apple-system,{SANS}">'
            f'<span aria-hidden="true" style="width:38px;height:38px;border-radius:9px;background:{BG};border:1px solid {BS};display:flex;align-items:center;justify-content:center;flex:none;font:700 13px/1 {DISP};color:{ACC}">99</span>'
            f'<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;font:600 13px/1.3 {SANS};color:#F2F0EC">The 99<span style="font-weight:400;color:#B9B4AC">now</span></div>'
            f'<div style="font:600 14.5px/1.3 {SANS};color:#FFFFFF;margin-top:2px">{title}</div><div style="font:400 14px/1.35 {SANS};color:#E6E2DC">{body}</div></div></div>')

def spare_tiles(phone_=True):
    cards = [("sokka", "Sokka, Tenacious Tactician"), ("beorn", "Beorn, Skin-Changer"), ("atreus", "Atreus, Impulsive Son")]
    cols = 2 if phone_ else 6
    tiles = "".join(
        f'<li style="list-style:none"><img src="{ART[k]}" alt="{n}" style="width:100%;aspect-ratio:63/88;border-radius:{7 if phone_ else 9}px;object-fit:cover;display:block">'
        f'<span style="display:inline-block;margin-top:6px;font:400 10.5px/1 {MONO};color:{MUT};border:1px solid {BS};border-radius:5px;padding:3px 6px">1 spare</span></li>' for k, n in cards)
    return (mono("Shared with you. Press one to ask for it or trade for it.", FAINT, 11, "margin-top:12px") +
            f'<ul style="margin:12px 0 0;padding:0;display:grid;grid-template-columns:repeat({cols},minmax(0,1fr));gap:12px 8px">{tiles}</ul>')

# ---------------- Settings > Spares ----------------
POD_FR = [("Ben", "a1", "Tuesday Pod"), ("Cass", "a2", "Friday Night"), ("Dev", "a3", "Tuesday Pod · Friday Night"), ("Dina", "dina", "Tuesday Pod"),
          ("Eli", "a4", "Friday Night"), ("Fern", "a5", "Tuesday Pod"), ("Gus", "a6", "Friday Night"), ("Hana", "a7", "Tuesday Pod · Friday Night"),
          ("Iris", "a8", "Tuesday Pod"), ("Jon", "a9", "Friday Night"), ("Kai", "a10", "Tuesday Pod"), ("Lena", "a11", "Friday Night"),
          ("Milo", "a12", "Tuesday Pod"), ("Nora", "a13", "Friday Night"), ("Omar", "a14", "Tuesday Pod · Friday Night"), ("Peter", "peter", "Tuesday Pod · Friday Night"),
          ("Quinn", "a15", "Friday Night"), ("Rosa", "a16", "Tuesday Pod"), ("Sam", "a17", "Friday Night"), ("Theo", "a18", "Tuesday Pod")]
ART.update({k: ART[k] for k in []})
DIRECT = [("Chris", "chris", "Directly"), ("Maya", "maya", "Directly · Tuesday Pod"), ("Priya", "deck2", "Directly")]
ASKED = [("Colin", "colin", "Asked to see them · 2 days ago")]

def who_row(n, k, how, first=False, asked=False):
    c = ACC if asked else MUT
    d = DIAMOND if asked else ""
    return (f'<a href="#" aria-label="{n}, {how}" style="display:flex;align-items:center;gap:12px;min-height:52px;padding:0 6px 0 12px;text-decoration:none;'
            f'{"" if first else "border-top:1px solid "+BORDER+";"}">{face(k, 30)}<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">'
            f'<span style="font:500 14px/1.3 {SANS};color:{FG}">{n}</span><span style="display:flex;align-items:center;gap:6px;font:400 11px/1.4 {MONO};color:{c}">{d}{how}</span></span>'
            f'<span aria-hidden="true" style="width:32px;text-align:center;color:{FAINT};font:400 16px/1 {SANS}">›</span></a>')

def band(t):
    return (f'<div style="padding:9px 12px 7px;background:{SINK};border-top:1px solid {BORDER};font:500 9.5px/1.2 {MONO};letter-spacing:.12em;text-transform:uppercase;color:{FAINT}">{t}</div>')

def who_sees(mode="collapsed"):
    """mode: collapsed (23 friends, 8 rows shown) | all (23, every row) | empty"""
    h = f'<h3 style="margin:24px 0 0;font:600 15px/1.3 {DISP};color:{FG}">Who sees them</h3>'
    if mode == "empty":
        return (h + f'<div style="margin-top:10px;border:1px solid {BORDER};border-radius:10px;background:{RAIL};padding:14px">'
                f'<p style="margin:0;font:500 13.5px/1.5 {SANS};color:{FG}">Nobody sees your spares yet.</p>'
                f'<p style="margin:4px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">Share them with a pod in Friends, or with one friend from their page.</p>'
                f'<a href="#" style="display:inline-flex;align-items:center;min-height:44px;font:500 13.5px/1 {SANS};color:{ACC};text-decoration:none">Friends ›</a></div>')
    pods = POD_FR if mode == "all" else POD_FR[:4]
    rows = (band("Asked to see them · 1")[0:0] +
            "".join(who_row(n, k, how, first=True, asked=True) for n, k, how in ASKED) +
            band("Directly · 3") + "".join(who_row(n, k, how, first=True if i == 0 else False) for i, (n, k, how) in enumerate(DIRECT)) +
            band("Through your pods · 20") + "".join(who_row(n, k, how, first=(i == 0)) for i, (n, k, how) in enumerate(pods)))
    foot_t = "Show fewer" if mode == "all" else "Show all 23"
    foot = (f'<button type="button" aria-expanded="{"true" if mode == "all" else "false"}" style="all:unset;box-sizing:border-box;width:100%;min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;'
            f'border-top:1px solid {BORDER};font:500 13px/1 {SANS};color:{FG};cursor:pointer">{foot_t}<span aria-hidden="true" style="color:{FAINT};font-size:11px">{"▴" if mode == "all" else "▾"}</span></button>')
    return (h + f'<p style="margin:6px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">23 friends see your spares: 3 directly, 20 through Tuesday Pod and Friday Night.</p>'
            f'<div style="margin-top:10px;border:1px solid {BORDER};border-radius:10px;background:{RAIL};overflow:hidden">{rows}{foot}</div>'
            f'<div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:10px">'
            f'<span style="font:400 13px/1.55 {SANS};color:{MUT}">You choose on each pod, and on each friend’s page.</span>'
            f'<a href="#" style="display:inline-flex;align-items:center;min-height:44px;padding:0 4px;white-space:nowrap;font:500 13.5px/1 {SANS};color:{ACC};text-decoration:none">Friends ›</a></div>')

def stepper():
    b = lambda t, l: f'<button type="button" aria-label="{l}" style="all:unset;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:{FG};font:500 16px/1 {SANS}">{t}</button>'
    return (f'<span style="display:inline-flex;align-items:center;border:1px solid {BS};border-radius:8px">{b("−", "Fewer")}'
            f'<span style="width:28px;text-align:center;font:500 14px/1 {MONO};color:{FG}">2</span>{b("+", "More")}</span>')

def settings_spares(mode="collapsed"):
    return (f'<h1 style="margin:0;font:700 22px/1.2 {DISP};color:{FG}">Settings</h1>' + mono("Saved as you change them", FAINT, 11, "margin-top:4px") +
            f'<h2 style="margin:22px 0 0;display:flex;align-items:center;min-height:44px;font:600 17px/1.2 {DISP};color:{FG}">Spares</h2>'
            f'<p style="margin:10px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">A spare is a copy no deck of yours is asking for, committed or draft.</p>'
            f'<div style="margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;font:400 14px/1.5 {SANS};color:{FG}"><span>Offer a card only when I have</span>{stepper()}<span>or more spare copies.</span></div>'
            f'<p style="margin:6px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">This also decides which cards you can offer from a friend’s wishlist.</p>'
            + who_sees(mode) +
            f'<h3 style="margin:24px 0 0;font:600 15px/1.3 {DISP};color:{FG}">Kept back · 3</h3>'
            f'<p style="margin:6px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">Never offered, however many spares you have.</p>')

# =============== boards ===============
boards = {}

def frames_row(items, gap=40):
    cells = "".join(f'<div style="flex:none;width:390px">{caption(c, t, s, True)}{f}</div>' for c, t, s, f in items)
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start">{cells}</div>'

# ---- T-Phone: the toggle on the friend page
T = [("T1", "Off, the default", "Nobody has asked. One label under the head, the pod card's own checkbox.", friend_page_phone("colin", "off")),
     ("T2", "On", "One faint line says what the one share grants.", friend_page_phone("colin", "on", counts={"Decks": 6, "Wishlist": 14})),
     ("T3", "Colin asked you", "The ask shows on the row it is about, in the accent, until you turn it on.", friend_page_phone("colin", "asked")),
     ("T4", "Off, but a pod already shares", "Colin sees them through Tuesday Pod; the box stays yours to tick.", friend_page_phone("colin", "pod"))]
W = 40 + 4 * 390 + 3 * 40 + 40
boards["T-Phone.dc.html"] = (W, 1080, page("Toggle, phone", W, 1080,
    board_head("Toggle · phone 390", "Share my spares, on Colin’s page",
               "Under the head, above the tabs: visible from every tab, and never mistaken for Colin’s own spares (the Spares tab below is theirs). "
               "Same label, box and 44px row as the pod card’s Share my spares with this pod.") +
    f'<div style="position:absolute;left:40px;top:180px">{frames_row(T)}</div>'))

# ---- T-Desktop
TD = [("TD1", "Off, the default", "", friend_page_desk("colin", "off", h=560)),
      ("TD2", "Colin asked you", "", friend_page_desk("colin", "asked", h=560)),
      ("TD3", "On, and a pod also shares", "", friend_page_desk("maya", "podon", h=560))]
H = 180 + 3 * (560 + 60) + 40
boards["T-Desktop.dc.html"] = (1360, H, page("Toggle, desktop", 1360, H,
    board_head("Toggle · desktop 1280", "The same row at desktop, held to 520px",
               "Under the head’s since line, left with the name. The strip keeps its 22px.") +
    f'<div style="position:absolute;left:40px;top:180px;display:flex;flex-direction:column;gap:24px">' +
    "".join(f'<div>{caption(c, t, s)}{f}</div>' for c, t, s, f in TD) + '</div>'))

# ---- E-Phone: Friend > Spares empty
SP = {"Decks": 6, "Wishlist": 14}
E = [("E1", "Not shared", "The Spares tab draws no figure while nothing is shared (a 0 would say Colin has none).",
      friend_page_phone("colin", "off", "Spares", SP, empty_state("colin", "down"))),
     ("E2", "Asked already", "Held, not hidden: the press says it went, the line says when it comes back.",
      friend_page_phone("colin", "off", "Spares", SP, empty_state("colin", "asked"))),
     ("E3", "Shared, no spares", "The cards turn over and there is nothing on them. No press: nothing to ask.",
      friend_page_phone("colin", "off", "Spares", {"Decks": 6, "Wishlist": 14, "Spares": 0}, empty_state("colin", "open")))]
W = 40 + 3 * 390 + 2 * 40 + 40
boards["E-Phone.dc.html"] = (W, 1080, page("Empty state, phone", W, 1080,
    board_head("Friend › Spares · phone 390", "Colin’s spares are face down",
               "You are on Colin’s page here, so the share row is yours (off: you don’t share with Colin). The box below is about Colin’s spares.") +
    f'<div style="position:absolute;left:40px;top:180px">{frames_row(E)}</div>'))

# ---- E-Desktop
ED = [("ED1", "Not shared", "", friend_page_desk("colin", "off", "Spares", SP, empty_state("colin", "down", False), h=500)),
      ("ED2", "Asked already", "", friend_page_desk("colin", "off", "Spares", SP, empty_state("colin", "asked", False), h=500)),
      ("ED3", "Shared, no spares", "", friend_page_desk("colin", "off", "Spares", {"Decks": 6, "Wishlist": 14, "Spares": 0}, empty_state("colin", "open", False), h=500))]
H = 180 + 3 * (500 + 60) + 40
boards["E-Desktop.dc.html"] = (1360, H, page("Empty state, desktop", 1360, H,
    board_head("Friend › Spares · desktop 1280", "The same box, the cards beside the words",
               "The shipped Empty box (dashed, 12px radius, 30/32 padding); the fan sits left and the words keep their 600px measure.") +
    f'<div style="position:absolute;left:40px;top:180px;display:flex;flex-direction:column;gap:24px">' +
    "".join(f'<div>{caption(c, t, s)}{f}</div>' for c, t, s, f in ED) + '</div>'))

# ---- W: who sees your spares (Settings)
def settings_phone(mode="collapsed", h=None):
    h = h or {"collapsed": 1110, "all": 1990, "empty": 760}[mode]
    return phone(f'<div style="padding:22px 16px 0">{settings_spares(mode)}</div>', h=h, cur="")
def settings_desk(mode="collapsed", h=None):
    h = h or {"collapsed": 1040, "all": 1850}[mode]
    return desk(f'<div style="max-width:720px;margin:0 auto;padding:36px 0 0">{settings_spares(mode)}</div>', h=h, cur="")
WP = [("W1", "Phone, 23 friends: grouped, eight rows, then Show all", "Open asks, then Directly, then Through your pods. Name order inside each group.", settings_phone("collapsed")),
      ("W2", "Phone, 23 friends: Show all pressed", "Every row, in place. The box grows; the page scrolls as Settings does today.", settings_phone("all")),
      ("W3", "Phone: nobody yet", "", settings_phone("empty"))]
Wd = 40 + 3 * 390 + 2 * 40 + 40
DY = 180 + 92 + 1990 + 79 + 60
WH = DY + 60 + 1850 + 40
boards["W-Settings.dc.html"] = (Wd + 1360 - Wd if False else max(Wd, 40 + 1280 + 40 + 1280 + 40), WH, page("Who sees your spares", max(Wd, 40 + 1280 + 40 + 1280 + 40), WH,
    board_head("Sharer’s view · Settings › Spares", "Who sees them, at 23 friends",
               "It replaces today’s Offered to {pods} pointer box. Friends only: a pod member who isn’t your friend never sees your spares, so is never listed. "
               "Three mono bands keep a long list readable; the box shows eight rows and Show all 23 opens the rest in place.") +
    f'<div style="position:absolute;left:40px;top:180px">{frames_row(WP)}</div>'
    f'<div style="position:absolute;left:40px;top:{DY}px;display:flex;gap:40px;align-items:flex-start">'
    f'<div>{caption("W4", "Desktop 1280: the 720 column, collapsed")}{settings_desk("collapsed")}</div>'
    f'<div>{caption("W5", "Desktop 1280: Show all pressed")}{settings_desk("all")}</div></div>'))

# ---- N: the ask notification
def home_phone(rows):
    return phone(f'<div style="padding:20px 16px 0">{whats_new(rows)}</div>', h=560, cur="Home")
def home_desk(rows):
    inner = (f'<div style="padding:20px 26px 0;display:grid;grid-template-columns:minmax(0,1fr) 316px;gap:20px">'
             f'<div><div style="height:180px;border-radius:14px;border:1px solid {BORDER};background:{SURF};display:flex;align-items:center;justify-content:center;font:400 12px/1 {MONO};color:{LOCKED}">Home’s main column, as today</div></div>'
             f'<div>{whats_new(rows, True)}</div></div>')
    return desk(inner, h=440, cur="Home")
lock = lambda inner: (f'<div style="width:390px;height:300px;border-radius:22px;background:#0B0C10;border:1px solid {BORDER};display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:28px;box-sizing:border-box;gap:10px">'
                      f'<div style="font:300 54px/1 -apple-system,{SANS};color:#E9E6E0">9:41</div>{inner}</div>')
NP = [("N1", "Colin’s Home: the ask", "Kicker in the accent while unanswered. The press turns the share on in place; ✕ hides it, and Ash is never told.",
       home_phone([ask_row(), drop_row()])),
      ("N2", "After the press", "The row turns into its receipt; the page is where it changes.", home_phone([ask_row(state="done"), drop_row()])),
      ("N3", "The push", "The feed item’s words. A tap opens Ash’s page with the share row lit (N4).",
       lock(push_card("Ash asks to see your spares", "Share them from Ash’s page."))),
      ("N4", "Where the tap lands", "Ash’s page, the row washed for 2s as Settings’ hash wash does.",
       phone(f'<div style="padding:18px 14px 0">{friend_head("colin").replace("Colin", "Ash").replace(ART["colin"], ART["you"])}'
             f'{share_row("colin", "asked", wash=True).replace("Colin", "Ash")}{strip("Decks", {"Decks": 4, "Wishlist": 9})}{deck_tiles()}</div>', h=700))]
W = 40 + 4 * 390 + 3 * 40 + 40
NDH = 440
n6 = phone(f'<div style="padding:20px 16px 0">{whats_new([shared_row()], count="1 new")}</div>', h=300, nav=False, cur="Home")
boards["N-Ask.dc.html"] = (W, 180 + 900 + 60 + NDH + 140 + 40 + 460, page("The ask notification", W, 180 + 900 + 60 + NDH + 140 + 40 + 460,
    board_head("The ask · feed and push", "Ash asks Colin to share. Colin answers by sharing.",
               "Seen from Colin’s side: Ash (you, on the other boards) pressed Ask Ash… on Colin’s Spares tab. A new stored feed kind with its push, on by default like spare requests.") +
    f'<div style="position:absolute;left:40px;top:180px">{frames_row(NP)}</div>'
    f'<div style="position:absolute;left:40px;top:{180 + 900}px;display:flex;gap:40px;align-items:flex-start">'
    f'<div>{caption("N5", "Desktop Home: the right column’s compact row, the press under the words, as a spare request’s")}{home_desk([ask_row(), drop_row()])}</div></div>'
    f'<div style="position:absolute;left:40px;top:{180 + 900 + 60 + NDH + 40}px;display:flex;gap:40px;align-items:flex-start">'
    f'<div>{caption("N6", "Ash’s Home once Colin shares (Q3)", "Same kind. The figures are Colin’s count and how many are on Ash’s wishlist.")}{n6}</div>'
    f'<div>{caption("N7", "Desktop push (system banner)")}<div style="width:420px;height:200px;border-radius:14px;background:#0B0C10;border:1px solid {BORDER};padding:16px;box-sizing:border-box;display:flex;justify-content:flex-end">{push_card("Ash asks to see your spares", "Share them from Ash’s page.", 360)}</div></div></div>'))

# ---- X: not taken
def menu_open():
    return (f'<div style="position:absolute;right:14px;top:120px;width:240px;border:1px solid {BS};border-radius:10px;background:{RAISED};padding:4px 0;box-shadow:0 12px 28px rgba(0,0,0,.5)">'
            f'<div style="padding:0 13px">{checkbox("Share my spares with Colin", False, 14)}</div>'
            f'<div style="border-top:1px solid {BORDER};padding:0 13px;min-height:44px;display:flex;align-items:center;font:400 14px/1 {SANS};color:#C6533F">Remove friend</div></div>')
def friends_list_x():
    rows = "".join(
        f'<div style="display:flex;align-items:center;gap:12px;min-height:64px;padding:0 4px 0 12px;border-top:1px solid {BORDER}">{face(k, 40)}'
        f'<div style="flex:1;min-width:0"><div style="font:500 15px/1.3 {SANS};color:{FG}">{n}</div><div style="font:400 12px/1.4 {SANS};color:{MUT}">Friend since Oct 2</div></div>'
        f'<label style="display:flex;align-items:center;gap:6px;font:400 11px/1.2 {MONO};color:{MUT};min-height:44px"><span style="width:18px;height:18px;box-sizing:border-box;border-radius:4px;border:1.5px solid {FAINT}"></span>Spares</label>'
        f'<span style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:{MUT}">{DOTS}</span></div>' for k, n in [("chris", "Chris"), ("colin", "Colin"), ("dina", "Dina"), ("maya", "Maya")])
    return phone(f'<div style="padding:22px 16px 0"><h1 style="margin:0;font:700 22px/1.2 {DISP}">Friends</h1><div style="margin-top:16px;border:1px solid {BORDER};border-radius:12px;overflow:hidden">{rows}</div></div>', h=520)
X = [("X1", "In the ⋯ menu", "Not taken: one press deeper, and nothing on the page says whether it is on.",
      phone(f'<div style="padding:18px 14px 0">{friend_head("colin")}{strip("Decks", {"Decks": 6, "Wishlist": 14})}{deck_tiles()}</div>{menu_open()}', h=520)),
     ("X2", "On each /friends row", "Not taken: a second press on a row that is already a link, and a column of boxes that reads as a bulk select.", friends_list_x())]
W = 40 + 2 * 390 + 40 + 40
boards["X-Not-taken.dc.html"] = (W, 820, page("Placements not taken", W, 820,
    board_head("Not taken", "Other places for the box", "Settings as the only place (X3) is not drawn: it moves the choice off the friend it is about, the rule pod sharing was built on.") +
    f'<div style="position:absolute;left:40px;top:180px">{frames_row(X)}</div>'))

# ---- Play: ask, then share
PLAY_SCRIPT = """
renderVals() {
  const s = this.state || {};
  const asked = !!s.asked, shared = !!s.shared;
  return {
    notAsked: !asked && !shared, asked: asked && !shared, shared,
    colinOpen: asked && !shared, colinDone: shared, colinNothing: !asked && !shared,
    ask: () => this.setState({ asked: true }),
    share: () => this.setState({ shared: true }),
    reset: () => this.setState({ asked: false, shared: false }),
  };
}"""
def play_left():
    base = lambda body, cnt: f'<div style="padding:18px 14px 0">{friend_head("colin")}{share_row("colin", "off")}{strip("Spares", cnt)}{body}</div>'
    down = empty_state("colin", "down").replace("<button type=\"button\"", "<button type=\"button\" onClick=\"{{ ask }}\"", 1)
    return (f'<sc-if value="{{{{ notAsked }}}}" hint-placeholder-val="{{{{ true }}}}">{base(down, SP)}</sc-if>'
            f'<sc-if value="{{{{ asked }}}}" hint-placeholder-val="{{{{ false }}}}">{base(empty_state("colin", "asked"), SP)}</sc-if>'
            f'<sc-if value="{{{{ shared }}}}" hint-placeholder-val="{{{{ false }}}}">{base(spare_tiles(), {"Decks": 6, "Wishlist": 14, "Spares": 3})}</sc-if>')
def play_right():
    open_ = ask_row().replace("<button type=\"button\"", "<button type=\"button\" onClick=\"{{ share }}\"", 1)
    return (f'<div style="padding:20px 16px 0">'
            f'<sc-if value="{{{{ colinNothing }}}}" hint-placeholder-val="{{{{ true }}}}">{whats_new([drop_row().replace("border-top:1px solid "+BORDER+";", "")])}</sc-if>'
            f'<sc-if value="{{{{ colinOpen }}}}" hint-placeholder-val="{{{{ false }}}}">{whats_new([open_, drop_row()])}</sc-if>'
            f'<sc-if value="{{{{ colinDone }}}}" hint-placeholder-val="{{{{ false }}}}">{whats_new([ask_row(state="done"), drop_row()])}</sc-if></div>')
W = 40 + 390 + 60 + 390 + 40
boards["Play.dc.html"] = (W, 1090, page("Prototype: ask and share", W, 1090,
    board_head("▶ Prototype", "Ask, then share", "Left: you (Ash) on Colin’s Spares tab. Right: Colin’s Home. Press Ask Colin to share, then Share my spares.") +
    f'<div style="position:absolute;left:40px;top:170px;display:flex;gap:60px">'
    f'<div>{caption("You", "Colin’s page")}{phone(play_left(), h=720)}</div>'
    f'<div>{caption("Colin", "Colin’s Home")}{phone(play_right(), h=720, cur="Home")}</div></div>'
    f'<div style="position:absolute;left:40px;top:1040px"><button type="button" onClick="{{{{ reset }}}}" style="all:unset;cursor:pointer;font:500 13px/1 {MONO};color:{ACC}">↺ Start again</button></div>',
    script=PLAY_SCRIPT))

# ---- Main
def calls_table(rows):
    trs = "".join(f'<tr><td style="padding:8px 14px 8px 0;vertical-align:top;font:500 13px/1.5 {MONO};color:{ACC};white-space:nowrap">{c}</td>'
                  f'<td style="padding:8px 0;vertical-align:top;font:400 14px/1.55 {SANS};color:{BODY};border-top:1px solid {BORDER}">{t}</td></tr>' for c, t in rows)
    return f'<table style="border-collapse:collapse;width:100%">{trs}</table>'
def sec(title, inner):
    return f'<section style="margin-top:30px"><h2 style="margin:0 0 8px;font:600 20px/1.3 {DISP};color:{FG}">{title}</h2>{inner}</section>'
b = lambda t: f'<b style="color:{FG};font-weight:600">{t}</b>'
CALLS_T = [
    ("T1", f"{b('The box lives on the friend’s page')}, under the head and above the tabs: “Share my spares” (no name: the page and the head already say whose, and a long name would wrap; spoken “Share my spares with Colin”), the pod card’s own Checkbox and 44px label (13px, --fg-body), 10px under the head. Every tab shows it; the Spares tab under it stays Colin’s. Off by default, no confirm, saved on press (pod card’s busy state)."),
    ("T2", f"{b('A faint line only when it means something')} (mono 11px under the label): on, “Colin can see them, ask for one and offer a trade.”; off but a pod covers it, “Colin already sees them through Tuesday Pod.”; on and a pod too, “…also sees them through…”. Off and nothing else: no line (G10, no caption)."),
    ("T3", f"{b('An open ask shows on the row')}: accent diamond + “Colin asked to see them · 2 days ago” in --accent-text. Ticking the box answers it (the ask closes, its feed row turns into the receipt). It goes on its own after 14 days."),
    ("T4", f"{b('One grant, three powers')}: a direct share opens viewing, spare requests and trades, exactly what a shared pod opens today. It is the friendship’s, so unfriending deletes it. The two grants add up: unticking the box never hides spares a pod still shares."),
]
CALLS_E = [
    ("E1", f"{b('The Spares tab draws no figure')} while Colin shares nothing with you (today it draws 0, which reads as “no spares”). Shared and empty: 0."),
    ("E2", f"{b('Not shared')}: the fan of three card backs, Colin’s face over them. “Colin’s spares are face down” / “Colin hasn’t shared them with you yet. Once they do, you’ll see every card they have spare, and can ask for one or offer a trade.” Primary (bone) “Ask Colin to share”, full width on a phone; mono “Colin gets one notification. You can ask once every 14 days.”"),
    ("E3", f"{b('Asked')}: the same fan with an accent diamond on the face. “You asked Colin to share on Nov 26. When they turn it on, their spares show here.” The press stays, held: ghost “✓ Asked”, disabled; “You can ask again on Dec 10.”"),
    ("E4", f"{b('Shared, no spares')}: the cards turn over, dashed and blank. Today’s “Colin has no spares to show”, body “Colin shares with you. When they have a copy no deck of theirs is asking for, it shows here.” No press."),
    ("E5", f"{b('The tab’s line names a direct share')}: “Shared with you.”, or “Shared with you and Tuesday Pod.” (today “Shared with {{pods}}.”)."),
]
CALLS_W = [
    ("W1", f"{b('Settings › Spares › Who sees them')} replaces the Offered to {{pods}} pointer box: one list of friends, each with its how (“Directly”, “Tuesday Pod”, “Directly · Tuesday Pod”), faces 30, 52px rows. Count line names the split: “23 friends see your spares: 3 directly, 20 through Tuesday Pod and Friday Night.”"),
    ("W2", f"{b('Three bands for a long list')}: open asks (accent, no band), DIRECTLY · 3, THROUGH YOUR PODS · 20, each a mono 9.5px band on --surface-sunken; name order inside each. A friend shared both ways sits under Directly with both in their line."),
    ("W3", f"{b('Eight rows, then Show all 23')}: the box’s foot is a 44px press that opens every row in place and turns into Show fewer. Under nine rows there is no foot."),
    ("W4", f"{b('Pointers, never switches')} (the shipped Settings rule): a row opens that friend’s page, where the box is; the foot line keeps “You choose on each pod, and on each friend’s page.” + Friends ›. Nobody: “Nobody sees your spares yet.” + Friends ›."),
]
CALLS_A = [
    ("A1", f"{b('A new stored feed kind and push kind')}, “Friends asking to see your spares” in Settings › Notifications, on by default as spare requests are (G4)."),
    ("A2", f"{b('The row')}: a card back for a picture with the asker’s face badge (the spare request’s composition, no card yet); kicker SPARES ASK in the accent while open; “Ash asks to see your spares” / “One share lets Ash see them, ask for one and offer a trade.” Press: bone “Share my spares” (the title already names Ash; spoken “Share my spares with Ash”), under the words (Home’s right column draws the compact row at every width). ✕ hides it; the asker is never told."),
    ("A3", f"{b('One press shares')} (the brief’s “answer by turning the share on”), and the row becomes its receipt: “You share your spares with Ash” / “Ash can see them now. Change it on Ash’s page ›”. Ticking the box on the page does the same to the row."),
    ("A4", f"{b('The push')}: title as the row, body “Share them from Ash’s page.” A tap opens Ash’s page with the share row washed (the Settings hash wash). It never shares on a tap."),
    ("A5", f"{b('The limit')}: one ask per pair open at once; a new one 14 days after the last, whether it was answered, hidden or ignored. The server holds the date; the held press and its line read it."),
]
QS = [
    ("Q1", "Placement. Drawn: the friend’s page, under the head (T). Also weighed: the ⋯ menu (one press deeper, state hidden), each /friends row (a second press on a row that is a link), Settings only (off the friend it is about). Recommended: the page."),
    ("Q2", "The limit (A5): 14 days, drawn. Shorter (7) nags; longer (30) strands a friend who asked a day before a new pod. Recommended: 14."),
    ("Q3", "Tell the asker when it turns on (N6)? A row on Ash’s Home, “Colin shared their spares with you”, with the count and wishlist hits, and its push. Recommended: yes; drawn."),
    ("Q4", "Who sees them (W): eight rows before Show all, drawn. Recommended: eight, so the open ask and every direct share stay above the fold on a phone."),
    ("Q5", "The /friends row: show a small “sees your spares” mark? Not drawn; Settings answers who. Recommended: no, for now."),
]
MAIN_W, MAIN_H = 1600, 1760
boards["Main.dc.html"] = (MAIN_W, MAIN_H, page("Share spares with a friend", MAIN_W, MAIN_H,
    f'<div style="position:absolute;left:60px;top:50px;width:1480px">'
    f'<div style="font:500 12px/1 {MONO};letter-spacing:.14em;text-transform:uppercase;color:{ACC}">Social R3 addendum · friend share · R2b, approved · 2026-11-28</div>'
    f'<h1 style="margin:12px 0 0;font:700 40px/1.15 {DISP};color:{FG}">Share my spares with a friend</h1>'
    f'<p style="margin:14px 0 0;font:400 17px/1.6 {SANS};color:{BODY};max-width:1180px">The box goes on the friend’s page, under their name, so the choice sits on the friend it is about, as the pod box sits on the pod. '
    f'A friend you don’t share with finds your spares face down, with one press to ask; you get the ask on Home and as a push, and answer it with one press that shares. '
    f'Settings › Spares lists everyone who sees them, pods and friends together.</p>'
    f'<p style="margin:12px 0 0;font:400 13px/1.6 {MONO};color:{MUT}">Locked (Hugh, 2026-11-28): a per-friend share beside the pod boxes, off by default; one share = viewing, requests, trades; '
    f'not shared = an explanation + Ask {{name}} to share; the ask notifies the sharer, who answers by sharing; asks are rate-limited.</p>'
    f'<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 56px">'
    f'<div>{sec("The box", calls_table(CALLS_T))}{sec("The sharer’s view", calls_table(CALLS_W))}</div>'
    f'<div>{sec("Friend › Spares, empty", calls_table(CALLS_E))}{sec("The ask", calls_table(CALLS_A))}</div></div>'
    f'{sec("Open questions (drawn as recommended)", calls_table(QS))}'
    f'{sec("Boards", "<p style=\"margin:0;font:400 14px/1.7 " + SANS + ";color:" + BODY + "\">▶ Prototype (ask, then share) · T-Phone, T-Desktop (the box, four states) · E-Phone, E-Desktop (the empty state: not shared, asked, shared and empty) · W-Settings (who sees them, at 23 friends) · N-Ask (feed, push, where a tap lands, the asker told).</p>")}'
    f'{sec("Engineering, for READINESS", calls_table([("D1", "friend_spare_shares (user_id, friend_user_id), both sides of a friendship; the spares grant joins it OR the pod grant, in the same statement (check:social-reads)."), ("D2", "spare_share_asks (asker, sharer, asked_at); the 14-day check in the action; unfriend and purge delete both."), ("D3", "Feed kind + push kind appended to FEED_KINDS / PUSH_OUTBOX_KINDS (constraint migration); the item stands while the ask is open, then reads as the receipt.")]))}'
    f'</div>'))

# ---------------- write ----------------
layout = [
    ("Main.dc.html", 0, 0, "Main · the calls and questions · R2b (approved)"),
    ("Play.dc.html", 1680, 0, "▶ Prototype · ask, then share"),
    ("T-Phone.dc.html", 0, 1880, "T · the box on the friend’s page, phone"),
    ("T-Desktop.dc.html", 1880, 1880, "T · the box, desktop"),
    ("E-Phone.dc.html", 0, 4080, "E · Friend › Spares empty, phone"),
    ("E-Desktop.dc.html", 1480, 4080, "E · Friend › Spares empty, desktop"),
    ("W-Settings.dc.html", 0, 6100, "W · who sees your spares, at 23 friends (Settings)"),
    ("N-Ask.dc.html", 0, 10660, "N · the ask in the feed and as a push"),
]
cj = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-28T20:40:00Z"}, "title": "Share spares with a friend",
      "launch": {"view": "canvas"}, "pages": [], "boards": {}, "order": [], "notes": {}}
for name, x, y, title in layout:
    w, h, html = boards[name]
    open(os.path.join(P, name), "w").write(html)
    e = {"x": x, "y": y, "w": w, "h": h, "title": title}
    if name == "Play.dc.html": e["is_interactive"] = True
    cj["boards"][name] = e
    cj["order"].append(name)
open(os.path.join(P, "canvas.json"), "w").write(json.dumps(cj, indent=1, ensure_ascii=False))
for name, x, y, t in layout:
    w, h, _ = boards[name]
    print(name, x, y, w, h)
