# Deck tile ⋯ menu on phones, R1 (2026-11-28). python3 gen.py <root>   -> <root>/project/*.dc.html + canvas.json
# Hand-drawn boards on the app's default-theme tokens (src/app/globals.css), rows and copy from main 694a4f4:
# deck-card-overflow.tsx, account-menu.tsx (AccountSheet, the phone-menu precedent), lib/copy/{refresh,social,wishlist,folders,decks-stats}.ts
import sys, os, json
ROOT = sys.argv[1]
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
ART = {"ashling": "/_blob/1440722611927bfe082f58ccef1008f8", "giada": "/_blob/a774de9f0a1c145b7d58f048eca3f872"}

BG, SURF, RAIL, ELEV, BS, BORDER, BDASH = "#14110E", "#1E1A15", "#1A1611", "#29241F", "#3A3229", "#2B241B", "#494037"
FG, BODY, MUT, FAINT, ACC, DAN = "#EDE6D8", "#C0B8A6", "#A59C89", "#948B78", "#CF8745", "#C6533F"
SANS, MONO, DISP = "'IBM Plex Sans',sans-serif", "'IBM Plex Mono',monospace", "'Cinzel',serif"
SCRIM = "rgba(20,17,14,.72)"
FONT = ('<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500'
        '&amp;family=Cinzel:wght@600;700&amp;display=swap" rel="stylesheet">')
EASE = "cubic-bezier(0.45,0,0.55,1)"

def page(title, w, h, body, bg="#0A0B0F", script="", props=None, extra_css=""):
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
@keyframes sheetUp{{from{{transform:translateY(100%)}}to{{transform:none}}}}
@keyframes scrimIn{{from{{opacity:0}}to{{opacity:1}}}}
{extra_css}
</style>
</helmet>
<div style="width:{w}px;height:{h}px;position:relative;overflow:hidden;box-sizing:border-box;background:{bg};font-family:{SANS};color:{FG}">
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
I_SEARCH = svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>')
I_SORT = svg('<path d="M8 4v16M8 4l-3 3M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3"/>', 18)
I_HOME = svg('<path d="M4 11l8-6.5 8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>', 22)
I_COLL = svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 22)
I_CMD = svg('<path d="M4 8l4 3 4-6 4 6 4-3-2 11H6z"/>', 22)
I_DECKS = svg('<rect x="6" y="3" width="12" height="17" rx="2"/><path d="M3.5 6.5v12a2 2 0 0 0 2 2H15"/>', 22)
I_FRIENDS = svg('<circle cx="9" cy="9" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><circle cx="17" cy="8" r="2.6"/><path d="M16.5 13.5c2.4.2 4 1.9 4.5 4.5"/>', 22)
CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#14110E" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>'
CHEV_L = svg('<path d="M15 5l-7 7 7 7"/>', 18, 2)

# ---------------- the /decks page under the menu ----------------
def tabbar(w, safe):
    tabs = [("Home", I_HOME, False), ("Collection", I_COLL, False), ("Commanders", I_CMD, False), ("Decks", I_DECKS, True), ("Friends", I_FRIENDS, False)]
    cells = "".join(
        f'<a href="#" style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding-top:12px;text-decoration:none;'
        f'color:{ACC if on else MUT}" {"aria-current=\"page\"" if on else ""}>{ic}<span style="font:400 10.5px/1 {MONO};white-space:nowrap">{t}</span></a>'
        for t, ic, on in tabs)
    h = 74
    return (f'<nav aria-label="Main" style="position:absolute;left:0;right:0;bottom:0;height:{h}px;box-sizing:border-box;padding-bottom:{safe}px;'
            f'display:flex;background:{BG};border-top:1px solid {BORDER}">{cells}</nav>')

def tile(x, y, w, name, cmdr, art, art_pos, open_=False, pills=True):
    band = 250
    plate_bg, plate_fg = (ELEV, FG) if open_ else (BG, BODY)
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;border:1px solid {BS};border-radius:14px;overflow:hidden;background:{SURF}">
<div style="position:relative;height:{band}px;overflow:hidden">
<img src="{art}" alt="" style="position:absolute;left:-6%;top:-{art_pos}px;width:112%;display:block">
<div style="position:absolute;left:0;right:0;bottom:0;height:120px;background:linear-gradient(to top,rgba(20,17,14,.92),rgba(20,17,14,0))"></div>
<div style="position:absolute;left:14px;right:14px;bottom:12px">
<div style="font:700 21px/1.15 {DISP};color:{FG};letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{name}</div>
<div style="font:400 12.5px/1.4 {MONO};color:{BODY};margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{cmdr}</div>
</div>
<button type="button" aria-label="Actions for {name}" aria-expanded="{"true" if open_ else "false"}" style="all:unset;position:absolute;top:8px;right:8px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;cursor:pointer">
<span style="width:26px;height:26px;box-sizing:border-box;border:1px solid {BS};border-radius:7px;background:{plate_bg};color:{plate_fg};font:500 13px/1 {MONO};letter-spacing:1px;display:flex;align-items:center;justify-content:center">…</span></button>
</div>
<div style="padding:12px 14px 14px">
<div style="display:flex;gap:8px;align-items:center">
<span style="font:400 12px/1 {MONO};color:{ACC};background:rgba(207,135,69,.14);border-radius:6px;padding:6px 9px">To buy</span>
<span style="font:400 12px/1 {MONO};color:{BODY};border:1px solid {BS};border-radius:6px;padding:5px 9px">Upgraded</span>
</div>
<div style="height:4px;border-radius:99px;background:{ELEV};margin-top:14px"><div style="width:62%;height:4px;border-radius:99px;background:{ACC}"></div></div>
</div>
</div>'''

def decks_page(w, h, safe, open_=False):
    m = 16
    tw = w - 2 * m
    top = f'''<div style="position:absolute;left:{m}px;right:{m}px;top:10px;display:flex;align-items:center;gap:8px">
<button type="button" aria-label="Search decks" style="all:unset;width:44px;height:44px;box-sizing:border-box;border:1px solid {BS};border-radius:10px;display:flex;align-items:center;justify-content:center;color:{FG}">{I_SEARCH}</button>
<span style="flex:1"></span>
<button type="button" aria-label="Sort decks" style="all:unset;width:44px;height:44px;box-sizing:border-box;border:1px solid {BS};border-radius:10px;display:flex;align-items:center;justify-content:center;color:{BODY}">{I_SORT}</button>
<button type="button" style="all:unset;height:44px;box-sizing:border-box;border:1px solid {BS};border-radius:10px;padding:0 13px;font-size:14px;color:{FG}">Filter decks</button>
</div>
<div style="position:absolute;left:{m}px;right:{m}px;top:66px;display:flex;justify-content:space-between;font:400 12.5px/1 {MONO};color:{MUT}"><span>No filters on</span><span style="text-decoration:underline">Clear all filters</span></div>
<div style="position:absolute;left:{m}px;top:94px;font:400 12.5px/1 {MONO};color:{MUT}">5 decks</div>
<div style="position:absolute;left:0;right:0;top:118px;height:1px;background:{BORDER}"></div>'''
    t1 = tile(m, 134, tw, "Ashen Banner Pact", "Ashling, the Limitless · Mono red", ART["ashling"], 70, open_)
    t2 = tile(m, 134 + 330, tw, "Giada's Choir", "Giada, Font of Hope · Mono white", ART["giada"], 60)
    return top + t1 + t2 + tabbar(w, safe)

# ---------------- the sheet ----------------
ROWS_ALL = ["update", "rename", "move", "export", "among", "|", "hide", "keepoff", "|", "delete"]  # R1b order: actions | who sees it | Delete
def row(kind, first=False, h=50):
    bt = "" if first else f"border-top:1px solid {BORDER};"
    base = (f"all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:{h}px;padding:0 6px;"
            f"{bt}font:400 15px/20px {SANS};cursor:pointer;")
    def box(on):
        st = f"border-color:{ACC};background:{ACC}" if on else f"border-color:{BDASH};background:transparent"
        return (f'<span aria-hidden="true" style="margin-left:auto;width:20px;height:20px;box-sizing:border-box;border:1.5px solid;border-radius:5px;'
                f'display:flex;align-items:center;justify-content:center;flex:none;{st}">{CHECK if on else ""}</span>')
    if kind == "update":  return f'<a href="#" style="{base}color:{FG};text-decoration:none">Update from a list</a>'
    if kind == "rename":  return f'<button type="button" style="{base}color:{FG}">Rename</button>'
    if kind == "export":  return f'<button type="button" style="{base}color:{FG}">Export</button>'
    if kind == "move":    return f'<button type="button" aria-label="Move Ashen Banner Pact. Currently filed under Unfiled." style="{base}color:{FG}">Move · Unfiled</button>'
    if kind == "hide":    return f'<button type="button" role="checkbox" aria-checked="false" style="{base}color:{FG}">Hidden from friends{box(False)}</button>'
    if kind == "keepoff": return f'<button type="button" role="checkbox" aria-checked="true" style="{base}color:{FG}">Keep off my wishlist{box(True)}</button>'
    if kind == "delete":  return f'<button type="button" style="{base}color:{DAN}">Delete</button>'
    if kind == "among":   return f'<button type="button" style="{base}color:{FG}">See it among your decks</button>'
    if kind == "why":
        return (f'<div style="box-sizing:border-box;padding:12px 6px 13px;{bt}"><div style="font:400 15px/20px {SANS};color:{FG}">Hidden from friends</div>'
                f'<div style="font:400 13px/1.45 {SANS};color:{MUT};margin-top:3px">It’s a draft with 84 of 99 cards. Friends see it once it’s full and committed.</div></div>')
    if kind == "commit":  return f'<a href="#" style="{base}color:{ACC};font-weight:500;text-decoration:none">Commit as v1 <span aria-hidden="true">›</span></a>'
    if kind == "settings":
        return (f'<a href="#" aria-label="Show drafts to friends, in Settings" style="{base}min-height:58px;padding:9px 6px;color:{FG};text-decoration:none">'
                f'<span style="display:flex;flex-direction:column;gap:3px"><span>Show drafts to friends</span>'
                f'<small style="font:400 11px/1 {MONO};color:{MUT}">In Settings <span aria-hidden="true">›</span></small></span></a>')
    raise KeyError(kind)

def sheet_head(name="Ashen Banner Pact", sub="Ashling, the Limitless", back=None):
    if back:
        lead = (f'<button type="button" aria-label="Back to actions" style="all:unset;width:44px;height:44px;margin:-10px 0 -10px -12px;display:flex;align-items:center;'
                f'justify-content:center;color:{FG};cursor:pointer;flex:none">{CHEV_L}</button>')
        title = f'<div style="min-width:0"><div id="sheet-title" style="font:600 16px/20px {SANS};color:{FG}">{back}</div><div style="font:400 12px/16px {MONO};color:{FAINT};margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{name}</div></div>'
        return f'<div style="display:flex;align-items:center;gap:6px;padding:0 6px 16px;border-bottom:1px solid {BORDER}">{lead}{title}</div>'
    return (f'<div style="padding:0 6px 16px;border-bottom:1px solid {BORDER}"><div id="sheet-title" style="font:600 16px/20px {SANS};color:{FG};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{name}</div>'
            f'<div style="font:400 12px/16px {MONO};color:{FAINT};margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>')

GRAB = f'<div aria-hidden="true" style="width:40px;height:4px;border-radius:2px;background:{BS};margin:0 auto 20px"></div>'

def sheet(w, h, safe, body, head=None, cap=None, anim=False, fade=False, scrolled=False, bottom_offset=0, body_h=None):
    """Account-sheet geometry: --surface, 20px top radius, 20px pad, 26px + safe area at the foot, 40x4 grabber.
    cap: the 78dvh ceiling in px; with it the body scrolls under a pinned head and the foot shows the cue."""
    head = head or sheet_head()
    a = f"animation:sheetUp 320ms {EASE} both;" if anim else ""
    capcss = f"max-height:{cap}px;" if cap else ""
    cue = ""
    if fade:
        cue = (f'<div aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;height:26px;pointer-events:none;'
               f'background:linear-gradient(to bottom,rgba(30,26,21,0),rgba(30,26,21,.88))"></div>')
    topcue = ""
    if scrolled:
        topcue = (f'<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:28px;pointer-events:none;'
                  f'background:linear-gradient(to top,rgba(30,26,21,0),{SURF})"></div>')
    inner_scroll = f"position:relative;height:{body_h}px;box-sizing:content-box;overflow:hidden;" if cap else ""
    foot = (12 + safe) if cap else (26 + safe)
    return (f'<div role="dialog" aria-modal="true" aria-labelledby="sheet-title" style="position:absolute;left:0;right:0;bottom:{bottom_offset}px;{capcss}{a}'
            f'display:flex;flex-direction:column;box-sizing:border-box;background:{SURF};border-top:1px solid {BS};border-radius:20px 20px 0 0;'
            f'padding:20px 20px {foot}px;box-shadow:0 -20px 50px rgba(0,0,0,.5)">{GRAB}{head}'
            f'<div style="{inner_scroll}padding-top:4px">{body}{topcue}{cue}</div></div>')

def scrim(anim=False):
    a = f"animation:scrimIn 320ms {EASE} both;" if anim else ""
    return f'<div aria-hidden="true" style="position:absolute;inset:0;background:{SCRIM};{a}"></div>'

GROUP = f'<div aria-hidden="true" style="height:6px"></div><div role="separator" style="height:1px;background:{BS}"></div><div aria-hidden="true" style="height:6px"></div>'
def rows(kinds, offset=0):
    out, first = "", True
    for k in kinds:
        if k == "|": out += GROUP; first = True; continue
        out += row(k, first=first); first = False
    if offset:
        return f'<div style="transform:translateY(-{offset}px)">{out}</div>'
    return out

def phone(w, h, safe, overlay, open_=True):
    return decks_page(w, h, safe, open_) + overlay

def ann(x, y, text, w=220, color=ACC):
    return (f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;font:500 11px/1.35 {MONO};color:{color};'
            f'background:rgba(10,11,15,.86);border:1px dashed {color};border-radius:6px;padding:6px 8px">{text}</div>')

boards = {}
def put(name, w, h, title, html, **kw):
    open(os.path.join(P, name), "w").write(html)
    boards[name] = dict(w=w, h=h, title=title, **kw)

# ---- P0: today ----
def today(w, h, safe):
    # The shipped dropdown, page scrolled so the tile's ⋯ sits 384px above the tab bar's floor (the brief's cap).
    # Row height is drawn to the brief's measure (content 416 in a 384 cap), not re-derived here.
    item = lambda t, col=FG, first=False, box=None: (
        f'<div style="display:flex;align-items:center;gap:10px;height:51px;box-sizing:border-box;padding:0 13px;'
        f'{"" if first else "border-top:1px solid " + ELEV + ";"}font:400 14px/19px {SANS};color:{col}"><span style="min-width:0">{t}</span>'
        + ("" if box is None else f'<span aria-hidden="true" style="margin-left:auto;width:18px;height:18px;box-sizing:border-box;border:1.5px solid {ACC if box else BDASH};border-radius:4px;background:{ACC if box else "transparent"};display:flex;align-items:center;justify-content:center;flex:none">{CHECK if box else ""}</span>')
        + '</div>')
    items = (item("Update from a list", first=True) + item("Rename") + item("Export") + item("Move · Unfiled")
             + item("Hidden from friends", box=False) + item("Keep off my wishlist", box=True) + item("Delete", col=DAN)
             + item("See it among your decks"))
    m = 16; tw = w - 2 * m; ty = 320
    page_ = (tile(m, ty - 330, tw, "Giada's Choir", "Giada, Font of Hope · Mono white", ART["giada"], 60)
             + tile(m, ty, tw, "Ashen Banner Pact", "Ashling, the Limitless · Mono red", ART["ashling"], 70, True) + tabbar(w, safe))
    left, top, cap = w - 186 - 8, ty + 8 + 44 + 6, 384
    panel = (f'<div style="position:absolute;left:{left}px;top:{top}px;width:186px;height:{cap}px;box-sizing:border-box;overflow:hidden;'
             f'border:1px solid {BS};border-radius:10px;background:{SURF};box-shadow:0 22px 50px rgba(0,0,0,.6)">{items}</div>')
    edge = (f'<div aria-hidden="true" style="position:absolute;left:{left - 6}px;top:{top + cap}px;width:198px;border-top:1.5px dashed {DAN}"></div>')
    a1 = ann(12, top + 20, "Today, as the brief measures it: 416px of rows in a 384px panel (the room above the tab bar).", 150)
    a2 = ann(12, top + cap - 92, "“See it among your decks” is under this edge. Delete looks like the last row; nothing says the panel scrolls.", 150, DAN)
    return page_ + panel + edge + a1 + a2

put("P0-Today.dc.html", 390, 844, "P0 · Today: the dropdown hides its last row (390)", page("Today, 390", 390, 844, today(390, 844, 34)))

# ---- 390 sheet boards ----
W, H, S = 390, 844, 34
put("P1-All-rows.dc.html", W, H, "P1 · Sheet, every row, wishlist sync on (390×844)",
    page("Deck menu sheet, all rows", W, H, phone(W, H, S, scrim() + sheet(W, H, S, rows(ROWS_ALL)))))
put("P2-No-wishlist.dc.html", W, H, "P2 · Sheet, wishlist sync off: no Keep off row (390×844)",
    page("Deck menu sheet, no wishlist row", W, H, phone(W, H, S, scrim() + sheet(W, H, S, rows([r for r in ROWS_ALL if r != "keepoff"])))))
def snap(cap, safe, heights):
    """The capped body ends half-way through a row: the largest such height that fits under the cap."""
    room = cap - 103 - (12 + safe)
    best, top = 0, 0
    for i, hh in enumerate(heights):
        mid = top + hh // 2
        if mid <= room: best = mid
        top += hh
    return best
TALL_H = [50, 51, 51, 51, 51, 99, 51, 59, 51, 63]
TALL = ["update", "rename", "move", "export", "among", "|", "why", "commit", "settings", "keepoff", "|", "delete"]
cap390 = int(H * 0.78)
put("P3-Tallest.dc.html", W, H, "P3 · Tallest today: hidden by a Settings rule, capped at 78% and scrolling (390×844)",
    page("Deck menu sheet, tallest", W, H, phone(W, H, S, scrim() + sheet(W, H, S, rows(TALL), cap=cap390, fade=True, body_h=snap(cap390, S, TALL_H))
         + ann(206, 60, "Cap 78% of the window (658). The head stays; the rows scroll. The cap snaps so a row is cut half-way, under a 26px fade: a half row is the cue that more follows.", 172))))
put("P3b-Tallest-end.dc.html", W, H, "P3b · Same, scrolled to the end: the fade moves to the top edge (390×844)",
    page("Deck menu sheet, tallest, scrolled", W, H, phone(W, H, S, scrim() + sheet(W, H, S,
         f'<div style="position:absolute;left:0;right:0;bottom:0">{rows(TALL)}</div>', cap=cap390, scrolled=True, body_h=snap(cap390, S, TALL_H)))))
MOVE = [("Unfiled", True), ("Weeknight pod", False), ("cEDH shelf", False), ("Retired", False)]
def move_body():
    out = ""
    for i, (n, cur) in enumerate(MOVE):
        dot = f"border:1.5px solid {ACC};background:{ACC}" if cur else f"border:1.5px solid {BDASH};background:transparent"
        out += (f'<button type="button" aria-label="{n}{", current" if cur else ""}" style="all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:50px;padding:0 6px;'
                f'{"" if i == 0 else "border-top:1px solid " + BORDER + ";"}font:400 15px/20px {SANS};color:{FG};cursor:pointer">'
                f'<span aria-hidden="true" style="width:14px;height:14px;box-sizing:border-box;border-radius:99px;flex:none;{dot}"></span>{n}</button>')
    out += (f'<button type="button" style="all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:50px;padding:0 6px;'
            f'border-top:1px solid {BORDER};font:400 15px/20px {SANS};color:{FG};cursor:pointer"><span aria-hidden="true" style="width:14px;flex:none"></span>New folder…</button>')
    return out
put("P4-Move.dc.html", W, H, "P4 · Move: the sheet steps in, ‹ and Back step out (390×844)",
    page("Deck menu sheet, Move to", W, H, phone(W, H, S, scrim() + sheet(W, H, S, move_body(), head=sheet_head(back="Move to")))))
def delete_body():
    return (f'<div style="padding:8px 6px 0"><p style="margin:0;font:400 14px/1.5 {SANS};color:{BODY}">Its list, its versions and its game log go with it. Nothing leaves your collection.</p>'
            f'<div style="display:flex;gap:10px;margin-top:20px">'
            f'<button type="button" style="all:unset;flex:1;height:48px;box-sizing:border-box;border:1px solid {BS};border-radius:10px;display:flex;align-items:center;justify-content:center;font:500 15px/1 {SANS};color:{FG}">Keep it</button>'
            f'<button type="button" style="all:unset;flex:1;height:48px;box-sizing:border-box;border-radius:10px;background:{DAN};display:flex;align-items:center;justify-content:center;font:500 15px/1 {SANS};color:#fff">Delete deck</button></div></div>')
put("P5-Delete.dc.html", W, H, "P5 · Delete: the confirm in the same sheet (390×844)",
    page("Deck menu sheet, Delete", W, H, phone(W, H, S, scrim() + sheet(W, H, S, delete_body(), head=sheet_head(back="Delete “Ashen Banner Pact”?")))))
KB = 291
def rename_body():
    return (f'<div style="padding:8px 6px 0"><label for="rn" style="display:block;font:400 11px/1 {MONO};letter-spacing:.12em;text-transform:uppercase;color:{FAINT}">Deck name</label>'
            f'<input id="rn" value="Ashen Banner Pact" style="all:unset;box-sizing:border-box;display:block;width:100%;height:48px;margin-top:8px;padding:0 14px;border:1px solid {ACC};border-radius:10px;background:{BG};font:400 16px/1 {SANS};color:{FG}">'
            f'<div style="display:flex;gap:10px;margin-top:14px">'
            f'<button type="button" style="all:unset;flex:1;height:48px;box-sizing:border-box;border:1px solid {BS};border-radius:10px;display:flex;align-items:center;justify-content:center;font:500 15px/1 {SANS};color:{FG}">Cancel</button>'
            f'<button type="button" style="all:unset;flex:1;height:48px;box-sizing:border-box;border-radius:10px;background:{ACC};display:flex;align-items:center;justify-content:center;font:500 15px/1 {SANS};color:{BG}">Save</button></div></div>')
kb = (f'<div aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;height:{KB}px;background:#2A2A2C;display:flex;align-items:center;justify-content:center;'
      f'font:400 12px/1 {MONO};color:#8E8E93">keyboard</div>')
put("P6-Rename.dc.html", W, H, "P6 · Rename: the sheet rides the keyboard (390×844, keyboard up)",
    page("Deck menu sheet, Rename", W, H, phone(W, H, S, scrim() + sheet(W, H, 0, rename_body(), head=sheet_head(back="Rename"), bottom_offset=KB) + kb)))

# ---- 360 boards ----
W2, H2, S2 = 360, 740, 0
cap360 = int(H2 * 0.78)
put("S1-All-rows-360.dc.html", W2, H2, "S1 · 360×740, every row",
    page("Deck menu sheet 360, all rows", W2, H2, phone(W2, H2, S2, scrim() + sheet(W2, H2, S2, rows(ROWS_ALL)))))
put("S2-No-wishlist-360.dc.html", W2, H2, "S2 · 360×740, no Keep off row",
    page("Deck menu sheet 360, no wishlist row", W2, H2, phone(W2, H2, S2, scrim() + sheet(W2, H2, S2, rows([r for r in ROWS_ALL if r != "keepoff"])))))
put("S3-Tallest-360.dc.html", W2, H2, "S3 · 360×740, tallest: capped at 577, scrolling",
    page("Deck menu sheet 360, tallest", W2, H2, phone(W2, H2, S2, scrim() + sheet(W2, H2, S2, rows(TALL), cap=cap360, fade=True, body_h=snap(cap360, S2, TALL_H)))))

# ---- options not taken ----
def alt1(w, h, safe):
    item = lambda t, first=False, col=FG, box=None: (
        f'<div style="display:flex;align-items:center;gap:10px;min-height:44px;box-sizing:border-box;padding:8px 13px;{"" if first else "border-top:1px solid " + ELEV + ";"}font:400 14px/19px {SANS};color:{col}"><span>{t}</span>'
        + ("" if box is None else f'<span style="margin-left:auto;width:18px;height:18px;box-sizing:border-box;border:1.5px solid {ACC if box else BDASH};border-radius:4px;background:{ACC if box else "transparent"};display:flex;align-items:center;justify-content:center;flex:none">{CHECK if box else ""}</span>') + '</div>')
    items = (item("Update from a list", True) + item("Rename") + item("Export") + item("Move · Unfiled") + item("Hidden from friends", box=False)
             + item("Keep off my wishlist", box=True) + item("Delete", col=DAN) + item("See it among your decks"))
    left, top = w - 186 - 8, 192
    panel = (f'<div style="position:absolute;left:{left}px;top:{top}px;width:186px;height:384px;box-sizing:border-box;overflow:hidden;border:1px solid {BS};border-radius:10px;background:{SURF};box-shadow:0 22px 50px rgba(0,0,0,.6)">'
             f'<div style="transform:translateY(-6px)">{items}</div><div style="position:absolute;left:0;right:0;bottom:0;height:56px;background:linear-gradient(to bottom,rgba(30,26,21,0),{SURF} 80%)"></div>'
             f'<div style="position:absolute;left:0;right:0;bottom:6px;text-align:center;font:400 11px/1 {MONO};color:{MUT}">more ⌄</div></div>')
    return decks_page(w, h, safe, True) + panel + ann(12, 300, "Option 1. The cue tells, but the rows still wrap at 186px, and a scroll inside a popover over a scrolling page is the gesture people miss. Every new row adds to the hidden part.", 160, MUT)
put("X1-Fade-cue.dc.html", 390, 844, "X1 · Option 1, not taken: dropdown plus a fade cue", page("Option 1", 390, 844, alt1(390, 844, 34)))
def alt2(w, h, safe):
    item = lambda t, first=False, col=FG, tail="": (f'<div style="display:flex;align-items:center;gap:10px;min-height:44px;box-sizing:border-box;padding:8px 13px;{"" if first else "border-top:1px solid " + ELEV + ";"}font:400 14px/19px {SANS};color:{col}"><span>{t}</span><span style="margin-left:auto;color:{MUT}">{tail}</span></div>')
    items = item("Update from a list", True) + item("Rename") + item("Export") + item("Move · Unfiled") + item("More", tail="›") + item("Delete", col=DAN)
    left, top = w - 186 - 8, 192
    panel = f'<div style="position:absolute;left:{left}px;top:{top}px;width:186px;box-sizing:border-box;overflow:hidden;border:1px solid {BS};border-radius:10px;background:{SURF};box-shadow:0 22px 50px rgba(0,0,0,.6)">{items}</div>'
    return decks_page(w, h, safe, True) + panel + ann(12, 300, "Option 2. Fits today, but needs a new “More” row (copy and order change), hides two settings a step deeper, and the next new row reopens the question.", 160, MUT)
put("X2-Grouped.dc.html", 390, 844, "X2 · Option 2, not taken: rare rows behind More", page("Option 2", 390, 844, alt2(390, 844, 34)))

# ---- motion ----
def mini(w, h, safe, t):
    # t: 0..1 eased progress
    y = (1 - t) * 100
    sh = sheet(w, h, safe, rows(ROWS_ALL)).replace('style="position:absolute;left:0;right:0;bottom:0px;', f'style="position:absolute;left:0;right:0;bottom:0px;transform:translateY({y:.1f}%);', 1)
    sc = f'<div aria-hidden="true" style="position:absolute;inset:0;background:{SCRIM};opacity:{t:.2f}"></div>'
    return decks_page(w, h, safe, True) + sc + sh
def bez(x):
    # cubic-bezier(0.45,0,0.55,1) solved numerically
    lo, hi = 0.0, 1.0
    for _ in range(40):
        u = (lo + hi) / 2
        bx = 3 * (1 - u) ** 2 * u * .45 + 3 * (1 - u) * u ** 2 * .55 + u ** 3
        lo, hi = (u, hi) if bx < x else (lo, u)
    u = (lo + hi) / 2
    return 3 * (1 - u) * u ** 2 + u ** 3
frames = ""
for i, ms in enumerate([0, 80, 160, 240, 320]):
    t = bez(ms / 320)
    frames += (f'<div style="position:absolute;left:{40 + i * 230}px;top:120px;width:195px;height:422px;overflow:hidden;border-radius:16px;border:1px solid #2A2D36">'
               f'<div style="width:390px;height:844px;position:relative;transform:scale(.5);transform-origin:0 0;background:{BG}">{mini(390, 844, 34, t)}</div></div>'
               f'<div style="position:absolute;left:{40 + i * 230}px;top:556px;width:195px;font:500 13px/1.4 {MONO};color:{FG}">{ms} ms<br><span style="color:{MUT}">sheet {round(t * 100)}% up · scrim {round(t * 100)}%</span></div>')
live = (f'<div style="position:absolute;left:1220px;top:120px;width:195px;height:422px;overflow:hidden;border-radius:16px;border:1px solid {ACC}">'
        f'<div style="width:390px;height:844px;position:relative;transform:scale(.5);transform-origin:0 0;background:{BG}">{decks_page(390, 844, 34, True)}'
        f'<div aria-hidden="true" class="loopScrim" style="position:absolute;inset:0;background:{SCRIM}"></div>'
        f'<div class="loopSheet" style="position:absolute;left:0;right:0;bottom:0">{sheet(390, 844, 34, rows(ROWS_ALL))}</div></div></div>'
        f'<div style="position:absolute;left:1220px;top:556px;width:200px;font:500 13px/1.4 {MONO};color:{ACC}">Live loop<br><span style="color:{MUT}">open 320 ms, hold, close instantly</span></div>')
loop_css = (f"@keyframes loopUp{{0%{{transform:translateY(100%)}}6%{{transform:translateY(100%)}}22%{{transform:none}}80%{{transform:none}}80.01%{{transform:translateY(100%)}}100%{{transform:translateY(100%)}}}}"
            f"@keyframes loopFade{{0%{{opacity:0}}6%{{opacity:0}}22%{{opacity:1}}80%{{opacity:1}}80.01%{{opacity:0}}100%{{opacity:0}}}}"
            f".loopSheet{{animation:loopUp 2000ms {EASE} infinite}}.loopScrim{{animation:loopFade 2000ms {EASE} infinite}}")
def tbl(rows_):
    tr = "".join(f'<tr><td style="padding:10px 14px 10px 0;border-top:1px solid #2A2D36;color:{FG};vertical-align:top;white-space:nowrap">{a}</td>'
                 f'<td style="padding:10px 0;border-top:1px solid #2A2D36;color:{BODY};vertical-align:top">{b}</td></tr>' for a, b in rows_)
    return f'<table style="border-collapse:collapse;font:400 14px/1.45 {SANS};width:100%">{tr}</table>'
dismiss = tbl([
    ("Tap the scrim", "Closes. The tap is spent on the scrim, so it never opens the tile or the tab under it. Focus goes back to this tile’s ⋯."),
    ("Back (gesture, button, browser)", "Closes the sheet, not the page: it holds one history entry (useDialogA11y’s useBackDismiss). In Move, Delete or Rename, Back steps to the actions list first (onBackStep), a second Back closes."),
    ("Escape (hardware keyboard)", "Closes, from any step. Focus to the ⋯."),
    ("Drag the grabber or head down", "Past 80px closes; less snaps back. Same as every phone sheet."),
    ("‹ in a step’s head", "Back to the actions list, focus on the row that opened the step."),
    ("A row that acts", "Hidden from friends, Keep off my wishlist, See it among your decks: act and close, as today. Export keeps the sheet up while it reads, then the export dialog replaces it."),
    ("While busy", "Export reading or Delete in flight: scrim, Back, Escape and drag do nothing until it settles (today’s busy guard)."),
])
motion = (f'<div style="position:absolute;left:40px;top:36px;font:600 26px/1.2 {SANS};color:{FG}">Open and close motion</div>'
          f'<div style="position:absolute;left:40px;top:76px;width:1300px;font:400 14px/1.5 {SANS};color:{BODY}">Open: the sheet rises from the bottom edge over 320 ms on {EASE} (--motion-duration, --motion-ease), the scrim fades in over the same 320 ms. The rise is the phone sheet’s own (ui/sheet.tsx, anim-sheet-in); the scrim takes the Account sheet’s anim-backdrop-in. Close: instant, no exit, as the Account sheet and every other phone sheet. Reduced motion: no rise, no fade; it is simply there.</div>'
          + frames + live +
          f'<div style="position:absolute;left:40px;top:640px;font:600 20px/1.2 {SANS};color:{FG}">Tap outside, Back and the other ways out</div>'
          f'<div style="position:absolute;left:40px;top:680px;width:1380px">{dismiss}</div>')
put("Motion.dc.html", 1460, 1040, "M · Open/close motion, tap outside and Back", page("Motion and dismissal", 1460, 1180, motion, bg="#0F1015", extra_css=loop_css))

# ---- interactive prototype ----
def proto():
    pg = decks_page(390, 844, 34, False)
    # an invisible hit on the ⋯ of the first tile
    hit = '<button type="button" aria-label="Actions for Ashen Banner Pact" onClick="{{ openMenu }}" style="all:unset;position:absolute;left:298px;top:143px;width:44px;height:44px;cursor:pointer"></button>'
    menu_rows = (row("update", first=True) + row("rename")
                 + row("move").replace('<button type="button"', '<button type="button" onClick="{{ toMove }}"', 1)
                 + row("export") + row("among").replace('<button type="button"', '<button type="button" onClick="{{ close }}"', 1) + GROUP
                 + row("hide", first=True).replace('<button type="button"', '<button type="button" onClick="{{ close }}"', 1)
                 + '<sc-if value="{{ kept }}" hint-placeholder-val="{{ true }}">' + row("keepoff").replace('<button type="button"', '<button type="button" onClick="{{ toggleKeep }}"', 1) + '</sc-if>'
                 + '<sc-if value="{{ notKept }}" hint-placeholder-val="{{ false }}">' + row("keepoff").replace('aria-checked="true"', 'aria-checked="false"').replace(f"border-color:{ACC};background:{ACC}", f"border-color:{BDASH};background:transparent").replace(CHECK, "").replace('<button type="button"', '<button type="button" onClick="{{ toggleKeep }}"', 1) + '</sc-if>'
                 + GROUP + row("delete", first=True))
    menu_sheet = sheet(390, 844, 34, menu_rows, anim=True)
    mv = move_body().replace('<button type="button"', '<button type="button" onClick="{{ close }}"')
    move_head = sheet_head(back="Move to").replace('aria-label="Back to actions"', 'aria-label="Back to actions" onClick="{{ toMenu }}"')
    move_sheet = sheet(390, 844, 34, mv, head=move_head)
    sc = f'<button type="button" aria-label="Close" tabindex="-1" onClick="{{{{ close }}}}" style="all:unset;position:absolute;inset:0;background:{SCRIM};animation:scrimIn 320ms {EASE} both;cursor:default"></button>'
    body = (pg + hit + '<sc-if value="{{ isOpen }}" hint-placeholder-val="{{ false }}">' + sc
            + '<sc-if value="{{ inMenu }}" hint-placeholder-val="{{ true }}">' + menu_sheet + '</sc-if>'
            + '<sc-if value="{{ inMove }}" hint-placeholder-val="{{ false }}">' + move_sheet + '</sc-if></sc-if>'
            + '<sc-if value="{{ closed }}" hint-placeholder-val="{{ true }}">'
            + f'<div style="position:absolute;left:60px;top:70px;width:270px;text-align:center;font:500 11px/1.4 {MONO};color:{ACC};background:rgba(10,11,15,.86);border:1px dashed {ACC};border-radius:6px;padding:6px">Play, then tap the first tile’s ⋯</div></sc-if>')
    script = '''state = { open: false, mode: "menu", kept: true };
renderVals() {
const s = this.state;
return {
isOpen: s.open, closed: !s.open, inMenu: s.mode === "menu", inMove: s.mode === "move", kept: s.kept, notKept: !s.kept,
openMenu: () => this.setState({ open: true, mode: "menu" }),
close: () => this.setState({ open: false, mode: "menu" }),
toMove: () => this.setState({ mode: "move" }),
toMenu: () => this.setState({ mode: "menu" }),
toggleKeep: () => this.setState({ open: false, kept: !s.kept }),
};
}'''
    return page("Deck menu sheet, prototype", 390, 844, body, script=script)
put("Play.dc.html", 390, 844, "▶ Prototype · tap ⋯, scrim, Move, ‹", proto(), is_interactive=True)


# ---- Main ----
def sec(t): return f'<h2 style="margin:34px 0 12px;font:600 20px/1.2 {SANS};color:{FG}">{t}</h2>'
def li(items): return '<ol style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:9px">' + "".join(f'<li style="padding-left:4px">{i}</li>' for i in items) + '</ol>'
def calls(items):
    return "".join(f'<div style="display:flex;gap:14px;padding:10px 0;border-top:1px solid #2A2D36"><span style="flex:none;width:52px;font:600 13px/1.5 {MONO};color:{ACC}">{k}</span><span>{v}</span></div>' for k, v in items)
B = lambda t: f'<b style="color:{FG};font-weight:600">{t}</b>'
left = (f'<div style="font:500 12px/1 {MONO};letter-spacing:.14em;text-transform:uppercase;color:{ACC}">The 99 · /decks · R1b · 2026-11-28</div>'
  f'<h1 style="margin:14px 0 0;font:600 38px/1.15 {SANS};color:{FG}">The deck ⋯ menu on a phone</h1>'
  f'<p style="margin:16px 0 0;font:400 18px/1.5 {SANS};color:{FG}">{B("The pick: option 3.")} Below 768px the ⋯ opens a bottom sheet with the same rows and words, regrouped so Delete comes last (R1b). From 768px up the dropdown stays exactly as drawn.</p>'
  + sec("Why the sheet") + li([
    f"{B('It is as tall as the window allows, every time.')} The dropdown gets whatever room is left under the tile, so how many rows hide changes as the page scrolls. The sheet’s room is fixed: today’s eight rows, in three groups, take 596 of 844px at 390×844 and 565 of 740px at 360×740, with nothing hidden (P1, S1).",
    f"{B('When it does fill up, the cue is designed once.')} Past 78% of the window the rows scroll under a pinned head, and the cap snaps so a row is cut half-way under a soft fade. A half row is hard to mistake for the end (P3, S3). The tallest menu that ships today (a deck hidden by a Settings rule) already needs it.",
    f"{B('Full-width, thumb-height rows.')} 50px rows across the screen, at the bottom where the thumb is, instead of 186px rows at the top-right corner.",
    f"{B('The steps get room.')} Move, Delete and Rename open inside the same sheet with ‹ to step back, and Rename rides above the keyboard (P4–P6).",
    f"{B('It is how the phone’s other menus already work.')} The Account menu is a popover on desktop and a sheet on phone, switched at the same 768px.",
  ])
  + sec("Why not the others") +
  f'<p style="margin:0 0 10px">{B("1. Dropdown plus a scroll cue")} (board X1). Cheapest, but it keeps the last rows inside a small scrolling box floating over a scrolling page, and its room still depends on where the tile sits. Each new row hides more.</p>'
  f'<p style="margin:0">{B("2. Rare rows behind “More”")} (board X2). Fits today, but it needs a new row and new copy, puts two settings a step deeper, and the next new row brings the question back.</p>'
  + sec("Open questions, each with the answer I drew") +
  calls([("Q4", f"{B('The new order on desktop too?')} Drawn for phone. Recommended: yes, one order in both forms, so a row is where you left it on either screen; the dropdown takes the same group rules. Desktop’s geometry is otherwise untouched."),
         ("Q1", f"{B('An ✕ in the sheet’s head?')} Drawn without one. The Account sheet has none, and the scrim, Back, Escape and a drag all close it. Say if you want one."),
         ("Q2", f"{B('The deck page header’s ⋯ too?')} It is the same component with fewer rows (Move, Hidden from friends, Keep off my wishlist, Delete). Recommended: yes, same sheet below 768px, so the one menu doesn’t behave two ways on one phone."),
         ("Q3", f"{B('Tablets.')} 768px and up keeps the dropdown, per “desktop stays as drawn”. A short landscape tablet could hit the same cap. Recommended: leave it and revisit if it shows up.")]))
right = (f'<h2 style="margin:0 0 12px;font:600 20px/1.2 {SANS};color:{FG}">The calls</h2>' + calls([
  ("C1", f"{B('Switch at 768px')} (useIsDesktop), as the Account menu does. Desktop and tablet keep today’s dropdown untouched."),
  ("C2", f"{B('The box is the Account sheet’s.')} --surface, a 1px --border-strong top edge, 20px top corners, 20px padding, 26px plus the safe area at the foot, a 40×4 grabber. Scrim: --bg at 72%, over the tab bar. Portalled to the body, since the tile’s z-10 layer would trap it under the tab bar."),
  ("C3", f"{B('The head names the deck.')} Deck name 16px/600, commander under it in 12px mono --fg-faint, a --border hairline below. The sheet sits away from the tile, so the head says which deck it acts on."),
  ("C4", f"{B('Rows: same copy and conditions, new order in three groups (R1b).')} Actions: Update from a list (built &gt; 0), Rename, Move · shelf, Export, See it among your decks (Stats). Who sees it: Hidden from friends (or the Settings-rule block), Keep off my wishlist (wishlist sync on). Then Delete, alone and last. Groups part with 6px, a --border-strong rule, 6px. 50px rows at 15px, --border hairlines in a group, Delete in --danger, 20px checkboxes at the right. Desktop takes the same order (Q4)."),
  ("C5", f"{B('Cap and scroll.')} At most 78% of the visible window. The head stays put and the rows scroll. The cap snaps down so the last visible row is cut half-way, with a 26px fade at the foot while more is below. At the end the fade moves to the top edge (P3b)."),
  ("C6", f"{B('Steps stay in the sheet.')} Move, Delete and Rename replace the rows. The head becomes ‹ plus the step’s title, with the deck name under it. ‹ and Back return to the rows, with focus on the row that opened the step. On a phone the sheet is the window’s width, so the delete pane’s wider width doesn’t apply."),
  ("C7", f"{B('Motion.')} Opens with a 320ms rise on --motion-ease, the scrim fading in over the same 320ms. Closes instantly. With reduced motion, neither moves. Today’s dropdown has no motion, so this is new on phone only (board M)."),
  ("C8", f"{B('Ways out.')} Tap the scrim, Back, Escape, or drag down past 80px. Back holds one history entry, so it closes the sheet rather than leaving /decks. While Export reads or Delete is in flight, none of them close it (today’s busy guard)."),
  ("C9", f"{B('Accessibility.')} role=dialog, aria-modal, labelled by the deck name. Focus goes to the first row on open and back to the ⋯ on close. The page behind is inert and doesn’t scroll. The ⋯ keeps aria-expanded and aria-controls."),
  ("C10", f"{B('No new copy.')} The head reuses the deck and commander names. The ‹ is labelled “Back to actions” (one new string, for screen readers only)."),
]) + sec("Boards") + calls([
  ("▶", "Prototype. Tap the first tile’s ⋯, then the scrim, Move, ‹ or Keep off my wishlist."),
  ("P0", "Today, for reference: the dropdown hides its last row."),
  ("P1–P2", "390×844, with and without the wishlist row."),
  ("P3", "390×844, the tallest menu today, capped and scrolling, then scrolled to the end (P3b)."),
  ("P4–P6", "Move, Delete, and Rename with the keyboard up."),
  ("S1–S3", "360×740: with and without the wishlist row, and the tallest."),
  ("X1–X2", "Options 1 and 2, drawn so you can compare. Not recommended."),
  ("M", "Open and close motion, tap outside, Back."),
]))
body = (f'<div style="position:absolute;left:64px;top:64px;width:700px;font:400 15px/1.55 {SANS};color:{BODY}">{left}</div>'
        f'<div style="position:absolute;left:836px;top:64px;width:700px;font:400 15px/1.55 {SANS};color:{BODY}">{right}</div>')
put("Main.dc.html", 1600, 1560, "Main", page("Deck menu on phones, R1", 1600, 1560, body, bg="#0F1015"))

# ---- layout ----
order = ["Main.dc.html", "Play.dc.html", "P0-Today.dc.html", "P1-All-rows.dc.html", "P2-No-wishlist.dc.html", "P3-Tallest.dc.html", "P3b-Tallest-end.dc.html",
         "P4-Move.dc.html", "P5-Delete.dc.html", "P6-Rename.dc.html", "S1-All-rows-360.dc.html", "S2-No-wishlist-360.dc.html", "S3-Tallest-360.dc.html",
         "X1-Fade-cue.dc.html", "X2-Grouped.dc.html", "Motion.dc.html"]
pos = {"Main.dc.html": (0, 0, 1600, 1700)}
x0 = 1680
row1 = ["Play.dc.html", "P0-Today.dc.html", "P1-All-rows.dc.html", "P2-No-wishlist.dc.html", "P3-Tallest.dc.html", "P3b-Tallest-end.dc.html"]
for i, n in enumerate(row1): pos[n] = (x0 + i * 470, 0, 390, 844)
row2 = ["P4-Move.dc.html", "P5-Delete.dc.html", "P6-Rename.dc.html", "S1-All-rows-360.dc.html", "S2-No-wishlist-360.dc.html", "S3-Tallest-360.dc.html"]
xs = x0
for n in row2:
    w_ = boards[n]["w"]; pos[n] = (xs, 964, w_, boards[n]["h"]); xs += w_ + 80
pos["X1-Fade-cue.dc.html"] = (x0, 1928, 390, 844)
pos["X2-Grouped.dc.html"] = (x0 + 470, 1928, 390, 844)
pos["Motion.dc.html"] = (x0 + 940, 1928, 1460, 1040)
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-28T16:40:00Z"}, "title": "Deck tile menu on phones", "launch": {"view": "canvas"}, "pages": [], "boards": {}, "order": order, "notes": {}, "designSystems": []}
idx["boards"]["Main.dc.html"] = {"x": 0, "y": 0, "w": 1600, "h": 1560, "title": "Main · the pick, calls and questions · R1"}
for n in order[1:]:
    x, y, w_, h_ = pos[n]
    e = {"x": x, "y": y, "w": w_, "h": h_, "title": boards[n]["title"]}
    if boards[n].get("is_interactive"): e["is_interactive"] = True
    idx["boards"][n] = e
json.dump(idx, open(os.path.join(P, "canvas.json"), "w"), ensure_ascii=False, indent=0)
print("ok", len(boards))
