# Precon colour pip row, addendum R1 (2026-11-28). python3 gen.py <root>  -> <root>/project/*.dc.html + canvas.json
# Hand-drawn boards on the default theme's tokens (src/app/globals.css). Geometry from main 9fc3fdd:
# precon-list-view.tsx (chassis compact <768, wide >=768), filter-chassis.tsx (row gap 8, hairline 1x20 --border,
# chassis px16 / px22, sunken ground), colour-pips.tsx (22px pips, touchSlots 44 slots gap 0), deck-sort-menu.tsx
# (44 square trigger <md, 32 tall "Sort · newest" >=md), view-toggle.tsx. Counts are board fixtures (as addendum-touch-sizes).
import sys, os, json
ROOT = sys.argv[1]
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
PIP = {"W": "/_blob/401a9e91b648f6930a72e6b7a12a1f36", "U": "/_blob/ba2e9ff7926ddfd3a184d8d8a0ef224b",
       "B": "/_blob/0ab2e922a7e79ee489b516bf8ce84f34", "R": "/_blob/4e0b4480cca536887485b362e6ba56a2",
       "G": "/_blob/f3ae2175cf4cafe11cffa38ea78174f3"}
NAMES = {"W": "White", "U": "Blue", "B": "Black", "R": "Red", "G": "Green"}
ORDER = "WUBRG"

BG, SURF, SUNK, ELEV, BS, BORDER = "#14110E", "#1E1A15", "#18140F", "#29241F", "#3A3229", "#2B241B"
FG, BODY, MUT, FAINT, LOCK, ACC = "#EDE6D8", "#C0B8A6", "#A59C89", "#948B78", "#6E6654", "#CF8745"
SANS, MONO, DISP = "'IBM Plex Sans',sans-serif", "'IBM Plex Mono',monospace", "'Cinzel',serif"
CANVAS_BG = "#0A0B0F"
FONT = ('<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500'
        '&amp;family=Cinzel:wght@400;600;700&amp;display=swap" rel="stylesheet">')

def page(title, w, h, body):
    pr = {"$preview": {"width": w, "height": h}}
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
</style>
</helmet>
<div style="width:{w}px;height:{h}px;position:relative;overflow:hidden;box-sizing:border-box;background:{CANVAS_BG};font-family:{SANS};color:{FG}">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{json.dumps(pr)}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

def svg(d, s=20, sw=1.7):
    return (f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>')
I_SEARCH = svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 18)

# ---------------- the option geometry ----------------
# Each option: how a pip slot draws on the phone (coarse) and on desktop (fine), and whether the hairline stays.
OPTS = {
    "today": dict(name="Today (shipped)", phone=dict(kind="slots", pip=22, slot=44), desk=dict(kind="gap", pip=22, gap=6), hair=True),
    "A": dict(name="A · Bigger pips", phone=dict(kind="slots", pip=30, slot=44), desk=dict(kind="gap", pip=24, gap=8), hair=True),
    "B": dict(name="B · One segmented control", phone=dict(kind="bar", pip=26, slot=44), desk=dict(kind="bar", pip=24, slot=32), hair=True),
    "S": dict(name="R2 · The sheet pips", phone=dict(kind="gap", pip=44, gap=10), phone360=dict(kind="gap", pip=40, gap=8), desk=dict(kind="gap", pip=22, gap=6), hair=True),
    "C": dict(name="C · Spread across the row", phone=dict(kind="spread", pip=28, slot=44), desk=dict(kind="gap", pip=22, gap=6), hair=False),
}

def pip_img(code, px, lit, ring_gap=0):
    ring = f"box-shadow:0 0 0 {ring_gap}px {ELEV if ring_gap else 'transparent'},0 0 0 {ring_gap+2}px {ACC};" if lit else ""
    if lit and not ring_gap: ring = f"box-shadow:0 0 0 2px {ACC};"
    return (f'<img src="{PIP[code]}" alt="" style="width:{px}px;height:{px}px;display:block;border-radius:50%;{ring}">')

def pips(spec, on, desk=False):
    k = spec["kind"]
    out = []
    if k == "gap":
        for c in ORDER:
            out.append(f'<button type="button" aria-pressed="{str(c in on).lower()}" aria-label="{NAMES[c]}" '
                       f'style="all:unset;flex:none;cursor:pointer;border-radius:50%">{pip_img(c, spec["pip"], c in on)}</button>')
        return f'<div role="group" aria-label="Colour" style="display:flex;align-items:center;gap:{spec["gap"]}px;flex:none">{"".join(out)}</div>'
    if k == "slots":
        for c in ORDER:
            out.append(f'<button type="button" aria-pressed="{str(c in on).lower()}" aria-label="{NAMES[c]}" '
                       f'style="all:unset;flex:none;width:{spec["slot"]}px;height:{spec["slot"]}px;display:flex;align-items:center;justify-content:center;cursor:pointer">'
                       f'{pip_img(c, spec["pip"], c in on)}</button>')
        return f'<div role="group" aria-label="Colour" style="display:flex;align-items:center;flex:none">{"".join(out)}</div>'
    if k == "spread":
        for c in ORDER:
            out.append(f'<button type="button" aria-pressed="{str(c in on).lower()}" aria-label="{NAMES[c]}" '
                       f'style="all:unset;flex:1 1 0;min-width:{spec["slot"]}px;height:{spec["slot"]}px;display:flex;align-items:center;justify-content:center;cursor:pointer">'
                       f'{pip_img(c, spec["pip"], c in on)}</button>')
        return f'<div role="group" aria-label="Colour" style="display:flex;align-items:center;flex:1 1 auto;min-width:0">{"".join(out)}</div>'
    # bar: one bordered control, cells of `slot`, the lit cell takes --elevated and the ring
    s = spec["slot"]
    for i, c in enumerate(ORDER):
        lit = c in on
        bgc = ELEV if lit else "transparent"
        out.append(f'<button type="button" aria-pressed="{str(lit).lower()}" aria-label="{NAMES[c]}" '
                   f'style="all:unset;flex:none;width:{s}px;height:{s}px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;'
                   f'background:{bgc};border-radius:{7 if desk else 8}px;cursor:pointer">{pip_img(c, spec["pip"], lit, 0 if desk else 2)}</button>')
    return (f'<div role="group" aria-label="Colour" style="display:flex;align-items:center;flex:none;padding:1px;'
            f'border:1px solid {BS};border-radius:{8 if desk else 10}px;background:{BG}">{"".join(out)}</div>')

def bar_w(spec):  # outer width of a pip group
    k = spec["kind"]
    if k == "gap": return 5 * spec["pip"] + 4 * spec["gap"]
    if k == "slots": return 5 * spec["slot"]
    if k == "bar": return 5 * spec["slot"] + 4
    return None

HAIR = f'<div aria-hidden="true" style="width:1px;height:20px;flex:none;background:{BORDER}"></div>'
SORT_PHONE = (f'<button type="button" aria-label="Sort · newest" style="all:unset;flex:none;width:44px;height:44px;box-sizing:border-box;'
              f'border:1px solid {BS};border-radius:8px;display:flex;align-items:center;justify-content:center;font:500 12.5px/1 {SANS};color:{BODY}">⇅</button>')
SORT_DESK = (f'<button type="button" style="all:unset;flex:none;height:32px;box-sizing:border-box;padding:0 14px;'
             f'border:1px solid {BS};border-radius:8px;display:flex;align-items:center;font:500 12.5px/1 {SANS};color:{BODY}">Sort · newest</button>')

def toggle(size):
    a = (f'<button type="button" aria-label="Rows" aria-pressed="true" style="all:unset;width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;'
         f'border-radius:6px;background:{ELEV};box-shadow:inset 0 0 0 1px {BS};font:600 13px/1 {SANS};color:{FG}">≣</button>')
    b = (f'<button type="button" aria-label="Tiles" aria-pressed="false" style="all:unset;width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center;'
         f'border-radius:6px;font:400 13px/1 {SANS};color:{MUT}">▦</button>')
    return f'<div style="display:flex;gap:2px;padding:2px;border-radius:8px;flex:none;border:1px solid {BORDER}">{a}{b}</div>'

def search(h, rad, fs, label="Search by name, commander or set"):
    return (f'<label style="flex:1 1 auto;min-width:0;height:{h}px;box-sizing:border-box;display:flex;align-items:center;gap:9px;padding:0 11px;'
            f'border:1px solid {BS};border-radius:{rad}px;background:{BG};color:{FAINT}">{I_SEARCH}'
            f'<input aria-label="Search precons" placeholder="{label}" style="all:unset;flex:1;min-width:0;font:400 {fs}px/1 {SANS};color:{FG}"></label>')

def chip(code):
    return (f'<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;border-radius:7px;border:1px solid {BS};background:{BG};'
            f'padding:3px 8px;font:400 11px/14px {MONO};color:{BODY}">{NAMES[code]}'
            f'<button type="button" aria-label="Remove filter: {NAMES[code]}" style="all:unset;color:{FAINT};cursor:pointer">×</button></span>')

def chips_row(on, compact):
    inner = "".join(chip(c) for c in ORDER if c in on) if on else f'<span style="font:400 11px/14px {MONO};color:{FAINT};padding:3px 0">No filters on</span>'
    clr = (f'<button type="button" style="all:unset;margin-left:auto;flex:none;font:400 11px/14px {MONO};text-decoration:underline;'
           f'color:{MUT if on else LOCK};cursor:{"pointer" if on else "default"}">Clear all filters</button>')
    return (f'<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:22px;{"margin-top:6px;" if compact else ""}">{inner}{clr}</div>')

def result(on):
    t = "186 decklists · newest first" if not on else ("41 of 186 decklists" if len(on) < 5 else "9 of 186 decklists")
    return f'<div style="font:400 11px/16px {MONO};color:{FAINT}">{t}</div>'

def phone_crop(opt, w, on):
    o = OPTS[opt]; spec = o.get(f"phone{w}", o["phone"])
    row = pips(spec, on)
    if spec["kind"] == "spread":
        ctrl = f'<div style="display:flex;min-width:0;flex:1 1 auto;align-items:center">{row}</div>'
    else:
        ctrl = f'<div style="display:flex;min-width:0;flex:1 1 auto;align-items:center">{row}</div>'
    tail = (HAIR if o["hair"] else "") + SORT_PHONE
    return f'''<div style="width:{w}px;height:340px;position:relative;overflow:hidden;background:{BG}">
<header style="padding:12px 16px;display:flex;flex-direction:column;gap:4px;border-bottom:1px solid {BORDER}">
<a href="#" style="font:400 11px/1.4 {MONO};color:{FAINT};text-decoration:none">‹ Decks</a>
<h1 style="margin:0;font:400 24px/1.2 {DISP};color:{FG}">Commander precons</h1>
<p style="margin:0;font:400 11px/1.4 {MONO};color:{FAINT}">186 decklists · 2011 to 2026 · basic lands not counted</p>
</header>
<div style="padding:12px 16px 0">
<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">{search(44, 10, 15)}{toggle(44)}</div>
<div style="display:flex;flex-direction:column;gap:10px;padding:12px 16px 10px;background:{SUNK};border-bottom:1px solid {BORDER}">
<div style="display:flex;align-items:center;gap:8px">{ctrl}{tail}</div>
{chips_row(on, True)}
{result(on)}
</div>
</div>
</div>'''

def desk_crop(opt, w, on):
    o = OPTS[opt]; spec = o["desk"]
    tail = (HAIR if o["hair"] else "") + f'<div style="display:flex;align-items:center;gap:8px;flex:none">{SORT_DESK}{toggle(28)}</div>'
    return f'''<div style="width:{w}px;height:236px;position:relative;overflow:hidden;background:{BG}">
<header style="padding:16px 22px;display:flex;flex-direction:column;gap:4px;border-bottom:1px solid {BORDER}">
<a href="#" style="font:400 11px/1.4 {MONO};color:{FAINT};text-decoration:none">‹ Decks</a>
<h1 style="margin:0;font:400 24px/1.2 {DISP};color:{FG}">Commander precons</h1>
<p style="margin:0;font:400 11px/1.4 {MONO};color:{FAINT}">186 decklists, 2011 to 2026 · the count is the cards you own, basic lands not counted</p>
</header>
<div style="padding:12px 22px 0">
<div style="display:flex;flex-direction:column;gap:10px;padding:12px 22px 10px;background:{SUNK};border-bottom:1px solid {BORDER}">
<div style="display:flex;align-items:center;gap:8px"><div style="display:flex;min-width:0;flex:1 1 auto;align-items:center;gap:8px">{search(34, 8, 12.5)}{pips(spec, on, True)}</div>{tail}</div>
{chips_row(on, False)}
{result(on)}
</div>
</div>
</div>'''

STATES = [("None on", ""), ("Some on · Blue and Green", "UG"), ("All on", "WUBRG")]

def label(t, sub=""):
    s = f'<span style="color:{FAINT}"> · {sub}</span>' if sub else ""
    return f'<div style="height:36px;display:flex;align-items:center;font:500 12px/1 {MONO};color:{MUT};letter-spacing:.02em">{t}{s}</div>'

def measure_line(opt, w):
    o = OPTS[opt]; spec = o.get(f"phone{w}", o["phone"]); inner = w - 64
    tail = (17 if o["hair"] else 8) + 44
    if spec["kind"] == "spread":
        per = (inner - 8 - 44) / 5
        return f"slots stretch to {per:.1f}px · pip {spec['pip']} · no hairline · 0 spare"
    g = bar_w(spec)
    return f"row {inner}px · pips {g} + {'hairline 17 + ' if o['hair'] else ''}sort 52 · {inner - g - tail}px spare"

def phone_board(opt, w):
    parts = [f'<div style="padding:0 0 0 0;font:600 15px/1.3 {SANS};color:{FG};height:30px;display:flex;align-items:center">{OPTS[opt]["name"]} · {w}</div>',
             f'<div style="font:400 11px/1.4 {MONO};color:{FAINT};height:20px">{measure_line(opt, w)}</div>']
    for t, on in STATES:
        parts.append(label(t))
        parts.append(phone_crop(opt, w, on))
    h = 50 + 3 * 376 + 10
    return page(f"{OPTS[opt]['name']} {w}", w, h, f'<div style="display:flex;flex-direction:column">{"".join(parts)}</div>'), h

def desk_board(opt, w=1280):
    spec = OPTS[opt]["desk"]
    meas = f"fine pointer · pip {spec['pip']} · group {bar_w(spec)}px" + (" · 32px cells match the 32px sort and view toggle" if spec["kind"] == "bar" else "")
    parts = [f'<div style="font:600 15px/1.3 {SANS};color:{FG};height:30px;display:flex;align-items:center">{OPTS[opt]["name"]} · desktop (768 and up)</div>',
             f'<div style="font:400 11px/1.4 {MONO};color:{FAINT};height:20px">{meas}</div>']
    for t, on in STATES:
        parts.append(label(t))
        parts.append(desk_crop(opt, w, on))
    h = 50 + 3 * (36 + 236) + 10
    return page(f"{OPTS[opt]['name']} desktop", w, h, f'<div style="display:flex;flex-direction:column">{"".join(parts)}</div>'), h

# ---------------- Main ----------------
def mini(opt, w, on="UG"):
    return phone_crop(opt, w, on)

def main_board():
    W = 1640
    def h2(t): return f'<h2 style="margin:0 0 10px;font:600 17px/1.3 {SANS};color:{FG}">{t}</h2>'
    def li(items): return '<ul style="margin:0 0 10px;padding-left:18px;font:400 13.5px/1.55 ' + SANS + ';color:' + BODY + '">' + "".join(f'<li style="margin-bottom:6px">{i}</li>' for i in items) + '</ul>'
    def cap(t, c=MUT): return f'<div style="font:500 12px/1 {MONO};color:{c}">{t}</div>'
    def framed(inner, w): return f'<div style="border:1px solid {BORDER};border-radius:6px;overflow:hidden;width:{w}px">{inner}</div>'
    sheet = (f'<div style="width:390px;box-sizing:border-box;padding:18px 20px 20px;background:{SURF}">'
             f'<div style="font:500 11px/1 {MONO};color:{FAINT};letter-spacing:.06em;text-transform:uppercase;margin-bottom:12px">Color identity</div>'
             f'{pips(dict(kind="gap", pip=44, gap=10), "UG")}</div>')
    body = f'''<div style="padding:56px 64px;display:flex;flex-direction:column;gap:28px;width:{W}px;box-sizing:border-box">
<div>
<div style="font:500 12px/1 {MONO};color:{FAINT};margin-bottom:10px">PRECONS · ADDENDUM · PIP ROW · R2 · 2026-11-28</div>
<h1 style="margin:0 0 12px;font:400 38px/1.15 {DISP};color:{FG}">The colour row on /decks/precons</h1>
<p style="margin:0;max-width:1000px;font:400 15px/1.55 {SANS};color:{BODY}">R2 drops the new control. On the phone the precon row now draws the same pips as the Filters sheets on Decks and Commanders: <code>ColourPips form="sheet"</code>, 44px symbols at 10px gaps, the 2px accent ring as the only lit treatment. The pip is the touch target again, so nothing floats in an empty slot. Desktop is unchanged: it already draws the 22px pips at 6px gaps that every desktop filter row uses.</p>
</div>
<div style="display:flex;gap:40px;align-items:flex-start">
<div style="display:flex;flex-direction:column;gap:8px">{cap("Decks · Filters sheet today (the reference)")}{framed(sheet, 390)}</div>
<div style="display:flex;flex-direction:column;gap:8px">{cap("Precons · R2 · 390", ACC)}{framed(phone_crop("S", 390, "UG"), 390)}</div>
<div style="display:flex;flex-direction:column;gap:8px">{cap("Precons · R2 · 360", ACC)}{framed(phone_crop("S", 360, "UG"), 360)}</div>
</div>
<div style="max-width:1100px">
{h2("The calls")}
{li([
 "390 and up: exactly the sheet form. 5 × 44 + 4 × 10 = 260; with the hairline and sort the row is 321 of 326, 5px spare.",
 "Under 390 (the 360 board): the sheet form needs 321 and the row has 296, so the same pips draw at 40px with 8px gaps (232, 3px spare). Every pip still clears 24px, and the lit ring stays 2px. This is the one place the row differs from the sheet.",
 "The hairline and the 44px sort stay, so the filter bar component is untouched. The precon pick view (Start from a precon) takes the same pips: there they sit on their own line under the search, so 44/10 fits at every phone width.",
 "768 and up: no change, including <code>touchSlots</code> on a coarse pointer (tablets), as on /decks.",
])}
</div>
</div>'''
    return page("Precon pip row, R2", W, 960, body), W, 960

# ---------------- write ----------------
boards = {}
order = []
def put(name, html, x, y, w, h, title):
    with open(os.path.join(P, name), "w") as f: f.write(html)
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}
    order.append(name)

m, mw, mh = main_board()
put("Main.dc.html", m, 0, 0, mw, mh, "Main · R2, the sheet pips")
x = mw + 120
for w in (390, 360):
    html, h = phone_board("S", w)
    put(f"R2-{w}.dc.html", html, x, 0, w, h, f"R2 · {w} · none, some, all on")
    x += w + 80
html, h = desk_board("S")
put("R2-Desktop.dc.html", html, x, 0, 1280, h, "R2 · desktop · unchanged")

idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-28T20:30:00Z"}, "title": "Precon color filter row",
       "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
with open(os.path.join(P, "canvas.json"), "w") as f: json.dump(idx, f, indent=1)
print("\n".join(order))
