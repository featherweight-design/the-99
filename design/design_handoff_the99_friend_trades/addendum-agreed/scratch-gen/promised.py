# ---------------- who promised what ----------------
# yours: spare = copies you hold spare; promised = [(friend, copies, day of your yes)]
MINE = {
 "lathliss": dict(spare=1, promised=[("Ash", 1, "Nov 26")]),
 "dina": dict(spare=3, promised=[("Ash", 1, "Nov 26")]),
 "zimone": dict(spare=1, promised=[("Ash", 1, "Nov 25")]),
 "doom": dict(spare=2, promised=[("Ash", 1, "Nov 24"), ("Ben", 1, "Nov 26")]),
}
# Colin's: what you see of his promises (counts only, never who), and his yes to you
THEIRS_P = {
 "ghalta": dict(spare=1, promised=1),
 "miku": dict(spare=2, promised=1),
 "sai": dict(spare=1, agreed=True),
}
OFFERED = {"dina": [("Peter", 9), ("Chris", 12)], "lathliss": [("Peter", 9)]}  # your other open offers holding the card (days left)

I_LOCK = svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 12, 2)

def free_of(side, key):
    if side == "you" and key in MINE:
        m = MINE[key]; return m["spare"] - sum(c for _, c, _ in m["promised"]), m["spare"]
    if side == "them" and key in THEIRS_P:
        m = THEIRS_P[key]
        if m.get("agreed"): return 0, m["spare"]
        return m["spare"] - m["promised"], m["spare"]
    return None, None

PRESS = "margin-top:10px;display:flex;align-items:center;justify-content:center;gap:5px;height:{h}px;box-sizing:border-box;border-radius:7px;font:500 12.5px/1 " + SANS + ";text-decoration:none;white-space:nowrap;"

def press_html(g, key, side, picked):
    h = g["add_h"]
    free, spare = free_of(side, key)
    name = C[key][0]
    if side == "them" and THEIRS_P.get(key, {}).get("agreed"):
        return (f'<p style="{PRESS.format(h=h)}margin-bottom:0;color:{SUCC};background:color-mix(in oklab,{SUCC} 10%,transparent)">'
                f'<span aria-hidden="true">✓</span><span aria-hidden="true">Accepted</span>'
                f'<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">{e(name)}: Colin already said yes to you.</span></p>')
    if free == 0:
        who = "Ash" if side == "you" else None
        sr = f"{name} is promised to {who}, so it can’t be added." if who else f"{name} is promised, so it can’t be added."
        return (f'<p style="{PRESS.format(h=h)}margin-bottom:0;color:{MUT};background:color-mix(in oklab,{MUT} 10%,transparent)">'
                f'<span aria-hidden="true" style="display:inline-flex">{I_LOCK}</span><span aria-hidden="true">Promised</span>'
                f'<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">{e(sr)}</span></p>')
    if key in picked:
        return (f'<a href="#" aria-pressed="true" style="{PRESS.format(h=h)}color:{SUCC};background:color-mix(in oklab,{SUCC} 14%,transparent);'
                f'border:1px solid color-mix(in oklab,{SUCC} 40%,transparent)">✓ In the trade</a>')
    extra = f'<span style="font:400 10.5px/1 {MONO};color:{FAINT}">· {free} free</span>' if free is not None else ""
    return (f'<a href="#" aria-pressed="false" style="{PRESS.format(h=h)}color:{FG};border:1px solid {BS}">+ Add{extra}</a>')

def chip_base(tone, inner, press=False, ring=False):
    col = {"wants": FACT, "muted": MUT}[tone]
    pct = 14 if tone == "wants" else 12
    tag = "a href=\"#\"" if press else "span"
    end = "a" if press else "span"
    rg = f"box-shadow:0 0 0 1px {BS};" if ring else ""
    return (f'<{tag} style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 4px;border-radius:4px;'
            f'font:500 11px/1 {SANS};text-decoration:none;color:{col};background:color-mix(in oklab,{col} {pct}%,transparent);{rg}">{inner}</{end}>')

def txt(t): return f'<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{e(t)}</span>'
def gl(s): return f'<span style="display:inline-flex;flex:none">{s}</span>'

def chips_html(g, key, side, pop=None):
    # R2: one glyph per chip; a promise chip only on a FULLY promised card of yours (a part-promised card says "· N free" on Add)
    cs = []
    phone = g is G["phone"]
    if side == "you":
        free, _ = free_of(side, key)
        prom = MINE.get(key, {}).get("promised", []) if free == 0 else []
        also = OFFERED.get(key, [])
        want = key in WANTS
        if prom:
            names = [p[0] for p in prom]
            label = names[0] if len(names) == 1 else f"{len(names)} friends"
            cs.append(chip_base("muted", ("" if (phone and len(names) > 1) else gl(I_LOCK)) + txt(label), press=True, ring=(pop == key)))
            if want:
                cs.append(chip_base("wants", gl(I_PEOPLE) + txt("Colin")))
        elif want:
            cs.append(chip_base("wants", gl(I_PEOPLE) + ("" if (also and phone) else txt("Colin"))))
            if also:
                cs.append(chip_base("muted", (gl(I_OUT) if not phone else "") + txt(f"{len(also)} friends"), press=True))
    if not cs: return ""
    if len(cs) == 1: cs.append('<span style="flex:1;flex-basis:0"></span>')
    popup = popover(key) if pop == key else ""
    return f'<div style="position:relative;margin-top:6px;display:flex;gap:4px;min-width:0">{"".join(cs)}{popup}</div>'

POP_H = (f"margin:0 -4px;padding:6px 8px;border-radius:6px;background:{INSET};border:1px solid {BORDER};"
         f"font:500 9.5px/1.3 {MONO};letter-spacing:.14em;text-transform:uppercase;color:{MUT}")
def pop_row(name, line, first):
    bt = "" if first else f"border-top:1px solid {BORDER};"
    return (f'<div style="display:flex;align-items:center;gap:8px;padding:7px 0;{bt}"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">'
            f'<b style="font:600 13px/1.3 {SANS};color:{FG}">{e(name)}</b><span style="font:400 10.5px/1.4 {MONO};color:{MUT}">{e(line)}</span></span>'
            f'<a href="#" style="flex:none;font:500 12.5px/1 {SANS};color:#E0A15E;text-decoration:none">Open ›</a></div>')

def pop_section(title, rows, first):
    gap = "" if first else "margin-top:10px;"
    return (f'<section style="{gap}display:flex;flex-direction:column"><h4 style="{POP_H}">{e(title)}</h4>'
            f'<div style="padding:2px 0 0">{"".join(rows)}</div></section>')

def popover(key):
    # R2: each list is its own section under an inset heading band, so a heading never reads as a row's line
    m = MINE[key]
    secs = [pop_section("Promised to", [pop_row(nm, "Your yes · " + d, i == 0) for i, (nm, c, d) in enumerate(m["promised"])], True)]
    also = OFFERED.get(key, [])
    if also:
        secs.append(pop_section("Also in your offers to", [pop_row(nm, f"Waiting · {dl} days left", i == 0) for i, (nm, dl) in enumerate(also)], False))
    return (f'<div role="dialog" aria-label="Promised to" style="position:absolute;left:0;top:28px;z-index:10;width:232px;box-sizing:border-box;display:flex;flex-direction:column;'
            f'border-radius:10px;background:{RAISED};padding:10px;box-shadow:0 10px 28px rgba(0,0,0,.5);border:1px solid {BS}">{"".join(secs)}</div>')

def tile2(g, key, side, picked, pop=None, w=None):
    w = w or tile_w(g)
    free, _ = free_of(side, key)
    dim = "opacity:.5;" if free == 0 else ""
    img = card_img(key, round(w, 2), ring=key in picked, tag=True)
    if dim: img = f'<span style="display:block;{dim}">{img}</span>'
    return (f'<li style="list-style:none;min-width:0;display:flex;flex-direction:column;position:relative">{img}{press_html(g, key, side, picked)}{chips_html(g, key, side, pop)}</li>')

def grid2(g, keys, side, picked, pop=None):
    return (f'<ul style="margin:12px 0 0;padding:0;display:grid;grid-template-columns:repeat({g["cols"]}, minmax(0, 1fr));column-gap:{g["gap"]}px;row-gap:{g["gapy"]}px">'
            + "".join(tile2(g, k, side, picked, pop) for k in keys) + "</ul>")

def key_line(items):
    lis = "".join(f'<li style="display:inline-flex;align-items:center;gap:6px"><span style="color:{c};display:inline-flex">{gly}</span>{t}</li>' for gly, c, t in items)
    return f'<ul style="margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;column-gap:14px;row-gap:4px;list-style:none;font:400 10.5px/1.4 {MONO};color:{FAINT}">{lis}</ul>'

def picker2(g, side, picked, keys, pop=None):
    out = [switch(g, side), f'<div style="margin-top:10px">{search_field("")}</div>']
    if side == "you":
        out.append(f'<p style="{MONO11};margin-top:10px">2 are on Colin’s wishlist, listed first.</p>')
        out.append(key_line([(I_PEOPLE, FACT, "wants it"), (I_OUT, MUT, "already offered"), (I_LOCK, MUT, "promised")]))
    else:
        out.append(f'<p style="{MONO11};margin-top:10px">Add from Colin’s spares below.</p>')
    out.append(grid2(g, keys, side, picked, pop))
    return "".join(out)

def body2(dev, side, keys, pop=None):
    g = G[dev]
    them, you = ["ashling"], ["giada"]
    return (trade_box(g, them, you) + f'<div style="margin-top:18px;display:flex;flex-direction:column">{picker2(g, side, set(them) | set(you), keys, pop)}</div>')

YOU_P = ["lathliss", "dina", "zimone", "giada", "doom", "c-ajani-unrelenting", "c-alibou", "c-all-will-be-one", "c-arlinn"]
YOU_D = YOU_P + ["c-assimilation-aegis", "c-atreus", "c-avabruck-caretaker"]
THEM_P = ["ghalta", "miku", "ashling", "sai", "c-avatar-aang", "ool", "gisa", "jace", "killian"]
THEM_D = THEM_P + ["quintorius", "rootha", "tchalla"]

# frames scroll past the box so the picker shows; the box is unchanged (out of scope)
SCROLL = {"phone": 372, "desk": 372}  # the switch's top meets the stuck switch's (measured on the preview)
def fr(dev, side, keys, pop=None, H=None, label=""):
    g = G[dev]
    H = H or (HP if dev == "phone" else HD)
    stuck = switch(g, side) + f'<div style="margin-top:10px">{search_field("")}</div>'
    return frame(dev, H, body2(dev, side, keys, pop), scroll=SCROLL[dev], sticky=stuck, label=label)

def two(capd, capp, fd, fp, noted="", notep=""):
    return col(capd, fd, noted) + col(capp, fp, notep)
