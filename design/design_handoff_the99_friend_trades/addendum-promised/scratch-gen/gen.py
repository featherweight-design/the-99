# Friend trades: a promised (committed) card in the trade picker, R2 (2026-11-28; R1 kept as gen_r1.py).
# python3 gen.py <root> --files  -> <root>/project/*.dc.html + canvas.json (art at <root>/project/art/*.jpg)
# head.py = the approved picker-search generator's tokens, geometry, box, switch, sheet frame (lines 1-366 of
# friend-trades-picker-search/scratch-gen/gen.py), unchanged; everything below draws this addendum on top of it.
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "head.py")).read())

KICK = "PROMISED CARDS · R2 · 2026-11-28"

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
                f'<span aria-hidden="true">✓</span><span aria-hidden="true">Agreed</span>'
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

# ---------------- Y1 your side ----------------
y1 = board("Y1 · Your spares: promised cards beside free ones", KICK,
           "Your side of the picker in a trade with Colin. You said yes to Ash on three cards and to Ash and Ben on a fourth. "
           "A fully promised card keeps its place and its art (at half strength); <b>Promised</b> takes the place of Add, a flat label, not a press, "
           "and one chip, lock + who, takes the chips row’s left half (Wants keeps the right). "
           "<b>R2:</b> a partly promised card gets no chip at all: Add says it, “+ Add · 2 free”. One glyph per chip, always.",
           two("Y1 · DESKTOP 1300 · SCROLLED", "Y1 · PHONE 390 · SCROLLED",
               fr("desk", "you", YOU_D, label="Your spares, desktop"), fr("phone", "you", YOU_P, H=1000, label="Your spares, phone"),
               "Row 1: Lathliss (promised to Ash, Colin wants it, still in your offer to Peter) · Dina (1 of 3 promised: Add · 2 free; Wants and Offered as today) · Zimone (promised to Ash) · Giada (in this trade). Row 2: Doctor Doom, both copies promised, 1 to Ash and 1 to Ben: “2 friends”.",
               "On a phone, names come first (R11): “2 friends” drops the lock glyph so it fits."))
add("Y1-Your-side.dc.html", "Y1 · Your spares: promised beside free", 1878, 1460, y1)

# ---------------- Y2 the promise popover ----------------
y2 = board("Y2 · Who it’s promised to: the chip’s popover, in sections", KICK,
           "The promise chip is a press, like Offered, and opens the same 232px box. <b>R2:</b> each list is its own section under an inset heading band "
           "(--surface-inset, 1px --border, mono 9.5 uppercase --fg-muted), 10px between sections, so a heading never reads as a row’s line. "
           "PROMISED TO lists each friend with “Your yes · Nov 26” and Open › (that yes in Request history, To you). "
           "A promised card still in one of your offers keeps no Offered chip: that offer is a second section, ALSO IN YOUR OFFERS TO.",
           two("Y2 · DESKTOP 1300 · DOCTOR DOOM, 2 FRIENDS", "Y2 · PHONE 390 · LATHLISS, IN AN OFFER",
               fr("desk", "you", YOU_D, pop="doom", label="Promise popover, desktop"), fr("phone", "you", YOU_P, pop="lathliss", H=1000, label="Promise popover, phone")))
add("Y2-Promise-popover.dc.html", "Y2 · Who it’s promised to", 1878, 1460, y2)

# ---------------- T1 their side ----------------
t1 = board("T1 · Colin’s spares: what he promised, never to whom", KICK,
           "Colin’s side of your picker. Colin said yes to someone on Ghalta (his only spare) and on one of his two Miku. You see that it’s promised, never who it’s for: "
           "the label reads <b>Promised</b>; a partly promised card just reads “+ Add · 1 free” (R2: no chip). "
           "The one exception is a yes Colin gave <i>you</i> (Sai): it reads <b>✓ Agreed</b>, the Spares tab’s word, because there it is true.",
           two("T1 · DESKTOP 1300 · SCROLLED", "T1 · PHONE 390 · SCROLLED",
               fr("desk", "them", THEM_D, label="Colin's spares, desktop"), fr("phone", "them", THEM_P, H=1000, label="Colin's spares, phone"),
               "Row 1: Ghalta (promised) · Miku (1 of 2 promised: + Add · 1 free) · Ashling (in this trade) · Sai (Colin’s yes to you).",
               "Their side keeps no chips, as today."))
add("T1-Their-side.dc.html", "T1 · Colin’s spares: promised, never to whom", 1878, 1460, t1)

# ---------------- S1 states + three readers ----------------
SC = 2
def scaled(dev, key, side, picked=(), h=236):
    g = G[dev]; w = tile_w(g)
    t = tile2(g, key, side, set(picked), None, w)
    return (f'<div style="width:{round(w * SC)}px;height:{h * SC}px;flex:none;position:relative">'
            f'<div style="position:absolute;left:0;top:0;width:{w}px;transform:scale({SC});transform-origin:0 0"><ul style="margin:0;padding:0">{t}</ul></div></div>')

def cell(capt, inner, note):
    return (f'<div style="display:flex;flex-direction:column;gap:12px;width:{round(tile_w(G["phone"]) * SC)}px">{cap(capt)}{inner}'
            f'<p style="margin:0;font:400 14px/1.5 {SANS};color:#B9B1A3">{note}</p></div>')

def colin_view():
    # Colin sees Hugh's spares on his "Hugh's spares" side: their side rules, a fully promised card, no name
    THEIRS_P["lathliss"] = dict(spare=1, promised=1)
    h = scaled("phone", "lathliss", "them"); del THEIRS_P["lathliss"]; return h
def ash_view():
    THEIRS_P["lathliss"] = dict(spare=1, agreed=True)
    h = scaled("phone", "lathliss", "them"); del THEIRS_P["lathliss"]
    return h.replace("Colin already said yes to you", "Hugh already said yes to you")

readers = (cell("HUGH · TRADE WITH COLIN", scaled("phone", "lathliss", "you"),
                "Your own side. <b>Promised</b>, and the chip names Ash; press it for when and Open ›.")
           + cell("COLIN · TRADE WITH HUGH", colin_view(),
                  "Colin, on “Hugh’s spares”. <b>Promised</b>, nobody named, no chip: he learns it can’t be added and nothing more.")
           + cell("ASH · TRADE WITH HUGH", ash_view(),
                  "Ash, the friend it’s promised to. <b>✓ Agreed</b>, the word her Spares tab already shows for your yes."))

states = "".join([
    cell("ADD", scaled("phone", "giada", "you"), "Today’s press, unchanged."),
    cell("IN THE TRADE", scaled("phone", "giada", "you", picked=["giada"]), "Unchanged: bordered, accent ring on the card."),
    cell("PART PROMISED", scaled("phone", "dina", "you"), "Add stays a press; “· 2 free” in mono --fg-faint, and no chip. Picked, it reads ✓ In the trade."),
    cell("PROMISED", scaled("phone", "zimone", "you"), "Flat label, no border, art at 50%: nothing to press, so nothing looks pressable."),
])

s1 = (f'<div style="padding:48px 64px 64px;display:flex;flex-direction:column;gap:40px">'
      f'{label_block(KICK, "S1 · The press slot’s four states, and one promise seen three ways", "Phone tiles at 2×. Every state keeps the press’s height (32px phone, 28px desktop), so a promised tile sits level with its row. Below: Lathliss, which you promised to Ash, as each of three readers sees it in their picker.")}'
      f'<div style="display:flex;gap:48px;align-items:flex-start;flex-wrap:wrap">{states}</div>'
      f'<div style="height:1px;background:#2B241B"></div>'
      f'<div style="display:flex;gap:48px;align-items:flex-start;flex-wrap:wrap">{readers}</div></div>')
add("S1-States-and-readers.dc.html", "S1 · Press states, one promise three ways", 1878, 1900, s1)

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
CALLS = [
 ("C1", "<b>Fully promised: a label in Add’s place.</b> “Promised” with a lock glyph, flat (--fg-muted on a 10% wash, no border), the press’s exact height, so the row stays level. Not a press and not a disabled button. The card’s art drops to 50%; the price tag stays."),
 ("C2", "<b>One chip, one glyph (R2).</b> On your side a fully promised card carries one promise chip in the left half: lock + who (“Ash”, or “2 friends”, which drops the lock on a phone). Wants keeps the right half. It never shares a chip with Offered: if the card is also in one of your offers, that offer moves into the chip’s popover."),
 ("C3", "<b>Partly promised: one tile, no chip (R2).</b> Add stays a live press and says it: “+ Add · 2 free”. Wants and Offered sit as today. Picked, it reads ✓ In the trade."),
 ("C4", "<b>Your view names the friend</b> on the chip; its popover (Offered’s box) has one section per list under an inset heading band: PROMISED TO (friend, “Your yes · Nov 26”, Open ›), then ALSO IN YOUR OFFERS TO when it applies."),
 ("C5", "<b>The other friend’s view never names anyone.</b> Fully promised: the same “Promised” label. Partly: “+ Add · 1 free”. No chip, no popover. A yes given to the reader themself reads “✓ Agreed”, the Spares tab’s word (S0w), same flat label in success tone."),
 ("C6", "<b>Order, counts and the box are unchanged.</b> A promised card keeps its place (wanted first holds); the wishlist line still counts it. The key line under your side gains “promised” when a promised card is shown."),
]
QS = [
 ("Q1", "C6: keep promised cards in place, or sink fully promised ones to the end of their group? Recommended: in place (the order matches the Spares tab, and a search result doesn’t reshuffle)."),
 ("Q2", "C3: a partly promised card of yours no longer names who has the promised copy anywhere in the picker; the name shows once the last copy is promised. Recommended: fine, since that copy doesn’t stop you adding the card."),
 ("Q3", "Engineering, not drawn: the friend’s spares read carries a promised count only (no recipient), and your own carries recipients with the request id. A card already in a draft that you then promise is the box’s concern (out of scope here)."),
]
COPY = [
 ("tradeCopy.promised", "Promised", "the label in Add’s place (both sides)"),
 ("tradeCopy.agreed (reuse friendPage.spares.chipYours)", "Agreed", "with ✓: the friend’s yes to you"),
 ("tradeCopy.free(n)", "· 2 free", "after “+ Add”, mono 10.5 --fg-faint"),
 ("tradeCopy.promisedTo(names)", "Ash · 2 friends", "your chip (offeredCount for several)"),
 ("tradeCopy.key.promised", "promised", "key line, your side"),
 ("tradeCopy.promisedPop.title", "Promised to", "popover section heading (uppercase by CSS)"),
 ("tradeCopy.offeredPop.title (existing)", "Also in your offers to", "second section, when it applies"),
 ("tradeCopy.promisedPop.line(day)", "Your yes · Nov 26", "popover row"),
 ("tradeCopy.promisedPop.open", "Open ›", "same as offeredPop.open"),
 ("tradeCopy.promisedAria.yours(card, names)", "Lathliss, Dragon Queen is promised to Ash, so it can’t be added.", "label’s spoken text"),
 ("tradeCopy.promisedAria.theirs(card)", "Ghalta, Primal Hunger is promised, so it can’t be added.", "never names who"),
 ("tradeCopy.agreedAria(card, f)", "Sai, Master Thopterist: Colin already said yes to you.", "label’s spoken text"),
 ("tradeCopy.addAria(card, price, free, of)", "Add Dina, Essence Brewer, $0.48 to the trade. 2 of 3 free.", "Add, part promised"),
 ("tradeCopy.promisedChipAria(names)", "Promised to Ash. Show details", "your chip"),
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 13px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1460px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · R2 · 2026-11-28</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">The trade picker: a promised card shows as promised</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1200px">When a friend asks for a card and you say yes, that copy is promised. '
        f'Today the picker still offers it, in that friend’s trade and every other. Per your ruling it stays shown, reads as committed, and can’t be added. '
        f'Nothing else in the picker, the box, the Spares tab or the askBack box changes. Files: <span style="font-family:{MONO}">design/design_handoff_the99_friend_trades/addendum-promised/</span>.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Calls</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul><h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Open questions, drawn as recommended</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in QS) +
        f'</ul></div><div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">New copy</h2>'
        f'<table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'<h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Boards</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(t) for t in [
            "Y1 your spares, promised beside free (desktop, phone) · Y2 the promise popover",
            "T1 Colin’s spares: promised, never to whom; his yes to you reads ✓ Agreed",
            "R2 (your notes): one glyph per chip; no chip on a partly promised card; popover sections under heading bands",
            "S1 the press slot’s four states at 2×, and one promise as you, Colin and Ash each see it",
        ]) + "</ul></div></div></div>")
add("Main.dc.html", "Main · calls, copy and questions · R2", 1600, 1500, main)

# ---------------- write ----------------
layout = [
 ("Main.dc.html", 0, 0), ("S1-States-and-readers.dc.html", 1680, 0),
 ("Y1-Your-side.dc.html", 0, 2020), ("Y2-Promise-popover.dc.html", 1958, 2020),
 ("T1-Their-side.dc.html", 3916, 2020),
]
boards, order = {}, []
for name, x, y in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}; order.append(name)
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-28T23:30:00Z"}, "title": "Promised cards in the trade picker", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
