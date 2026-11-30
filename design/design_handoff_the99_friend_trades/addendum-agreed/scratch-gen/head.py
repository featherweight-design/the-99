# Friend trades: picker search + steady box + tile prices, R1 (2026-11-28).
# python3 gen.py <root> [--files]  -> <root>/project/*.dc.html + canvas.json
# Hand-drawn on the default theme's tokens (src/app/globals.css). Geometry measured from the approved R11 renders
# (design_handoff_the99_friend_trades/art/S2,S3t-*.webp) and read from trade-sheet.tsx, trade-tab.tsx, spares-chassis.tsx,
# deck-filter-column.tsx (DeckSearchField), cards/price-tag.tsx (PriceTag), decks/buy-tag.tsx (the tile plate).
# Copy from lib/copy/{trades,social,store,price,collection-browse}.ts. Card art: crops of the R11 renders + strategy_focus art.
# Without --files, images point at the canvas's uploaded blobs (blobs.json); with --files, at art/<name>.jpg.
import sys, os, json, html

ROOT = sys.argv[1]
FILES = "--files" in sys.argv
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOBS = json.load(open(os.path.join(HERE, "blobs.json")))
def src(name): return f"art/{name}.jpg" if FILES else f"/_blob/{BLOBS[name]}"

BG, SURF, RAISED, INSET, SUNK = "#14110E", "#1E1A15", "#211D18", "#1B1712", "#18140F"
BORDER, BS, BDASH = "#2B241B", "#3A3229", "#494037"
FG, BODY, MUT, FAINT, PLACE = "#EDE6D8", "#C0B8A6", "#A59C89", "#948B78", "#8B8270"
ACC, ACCDIM, SUCC, FACT = "#CF8745", "#6B482A", "#6FA368", "#8FA6BE"
SANS, MONO, DISP = "'IBM Plex Sans',sans-serif", "'IBM Plex Mono',monospace", "'Cinzel',serif"
FONT = ('<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&amp;family=IBM+Plex+Mono:wght@400;500'
        '&amp;family=Cinzel:wght@600;700&amp;display=swap" rel="stylesheet">')
e = html.escape

# ---------------- cards ----------------
# key: (name, type line, cents or None)
C = {
 "ghalta": ("Ghalta, Primal Hunger", "Legendary Creature — Elder Dinosaur", 1450),
 "miku": ("Miku, Song of the People", "Legendary Creature — Dryad", 325),
 "ashling": ("Ashling, the Limitless", "Legendary Creature — Elemental Sorcerer", 89),
 "sai": ("Sai, Master Thopterist", "Legendary Creature — Human Artificer", 640),
 "ool": ("Auntie Ool, Cursewretch", "Legendary Creature — Goblin Warlock", 35),
 "gisa": ("Ghoulcaller Gisa", "Legendary Creature — Human Wizard", 110),
 "jace": ("Jace, Multiverse Architect", "Legendary Planeswalker — Jace", None),
 "killian": ("Killian, Decisive Mentor", "Legendary Creature — Human Warlock", 25),
 "quintorius": ("Quintorius, History Chaser", "Legendary Planeswalker — Quintorius", 42),
 "rootha": ("Rootha, Mastering the Moment", "Legendary Creature — Orc Sorcerer", 30),
 "tchalla": ("T’Challa, the Black Panther", "Legendary Creature — Human Noble Hero", None),
 "zada": ("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", 220),
 "c-aang-swift-savior": ("Aang, Swift Savior", "Legendary Creature — Human Avatar Ally", 475),
 "c-appa-loyal": ("Appa, Loyal Sky Bison", "Legendary Creature — Bison Ally", 55),
 "c-appa-steadfast": ("Appa, Steadfast Guardian", "Legendary Creature — Bison Ally", 125),
 "c-avatar-aang": ("Avatar Aang", "Legendary Creature — Human Avatar Ally", 1875),
 "c-fire-lord-zuko": ("Fire Lord Zuko", "Legendary Creature — Human Noble Ally", 520),
 "c-hakoda": ("Hakoda, Selfless Commander", "Legendary Creature — Human Warrior Ally", 90),
 "c-sokka": ("Sokka, Tenacious Tactician", "Legendary Creature — Human Warrior Ally", 165),
 "c-firebending-lesson": ("Firebending Lesson", "Instant — Lesson", 22),
 "c-jasmine-tea-shop": ("Jasmine Dragon Tea Shop", "Land", 15),
 "c-all-is-dust": ("All Is Dust", "Kindred Sorcery — Eldrazi", 780),
 "c-alrund": ("Alrund, God of the Cosmos", "Legendary Creature — God", 340),
 "c-avenger-of-zendikar": ("Avenger of Zendikar", "Creature — Elemental", 295),
 "c-bloodline-keeper": ("Bloodline Keeper", "Creature — Vampire", 360),
 "c-mystical-tutor": ("Mystical Tutor", "Instant", 210),
 "c-heartless-act": ("Heartless Act", "Instant", 140),
 # yours
 "lathliss": ("Lathliss, Dragon Queen", "Legendary Creature — Dragon", 1299),
 "dina": ("Dina, Essence Brewer", "Legendary Creature — Dryad Druid", 48),
 "zimone": ("Zimone, Infinite Analyst", "Legendary Creature — Human Wizard", 190),
 "giada": ("Giada, Font of Hope", "Legendary Creature — Angel", 420),
 "doom": ("Doctor Doom, King of Latveria", "Legendary Creature — Human Noble Villain", 95),
 "c-ajani-unrelenting": ("Ajani, Unrelenting", "Legendary Planeswalker — Ajani", 60),
 "c-alibou": ("Alibou, Ancient Witness", "Legendary Artifact Creature — Golem", 95),
 "c-all-will-be-one": ("All Will Be One", "Enchantment", 915),
 "c-arlinn": ("Arlinn, the Pack’s Hope", "Legendary Planeswalker — Arlinn", 40),
 "c-assimilation-aegis": ("Assimilation Aegis", "Artifact — Equipment", 18),
 "c-atreus": ("Atreus, Impulsive Son", "Legendary Creature — God Archer", 65),
 "c-avabruck-caretaker": ("Avabruck Caretaker", "Creature — Human Werewolf", 50),
 "c-bard-king-of-dale": ("Bard, King of Dale", "Legendary Creature — Human Noble Archer", 33),
 "c-beorn": ("Beorn, Skin-Changer", "Legendary Creature — Human Bear", 27),
 "c-brudiclad": ("Brudiclad, Telchor Engineer", "Legendary Artifact Creature — Phyrexian Artificer", 105),
 "c-cayth": ("Cayth, Famed Mechanist", "Legendary Creature — Dwarf Artificer", 85),
 "c-cemetery-prowler": ("Cemetery Prowler", "Creature — Wolf", 70),
}
# Colin's side: what you want first (Spares tab order), then the rest
THEIRS = ["ghalta", "miku", "ashling", "sai", "c-avatar-aang", "ool", "gisa", "jace", "killian", "quintorius", "rootha", "tchalla",
          "zada", "c-aang-swift-savior", "c-appa-loyal", "c-appa-steadfast", "c-fire-lord-zuko", "c-hakoda", "c-sokka",
          "c-firebending-lesson", "c-jasmine-tea-shop", "c-all-is-dust", "c-alrund", "c-avenger-of-zendikar",
          "c-bloodline-keeper", "c-mystical-tutor", "c-heartless-act"]
# yours: the two Colin wants first (wishlist line), then the rest
YOURS = ["lathliss", "dina", "zimone", "giada", "doom", "c-ajani-unrelenting", "c-alibou", "c-all-will-be-one", "c-arlinn",
         "c-assimilation-aegis", "c-atreus", "c-avabruck-caretaker", "c-bard-king-of-dale", "c-beorn", "c-brudiclad",
         "c-cayth", "c-cemetery-prowler"]
WANTS = {"lathliss": [], "dina": ["Peter", "Chris"]}  # on Colin's wishlist; Dina also offered to 2 friends
TOTAL = {"them": 2926, "you": 412}
PAGE = 60

def money(c): return f"${c // 100:,}.{c % 100:02d}"
def n(x): return f"{x:,}"
def words(q): return [w for w in q.lower().split() if w]
def matches(key, q):
    name, typ, _ = C[key]
    toks = (name + " " + typ).lower().replace(",", " ").replace("—", " ").split()
    return all(any(t.startswith(w) for t in toks) for w in words(q))

# ---------------- icons ----------------
def svg(d, s=20, sw=1.7, color="currentColor"):
    return (f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>')
I_SEARCH = svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 15, 1.8, FAINT)
I_X = svg('<path d="M6 6l12 12M18 6L6 18"/>', 16, 1.8)
I_CLEAR = svg('<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>', 18, 1.6, FAINT)
I_PLUS = svg('<path d="M12 5v14M5 12h14"/>', 20, 1.6, FAINT)
I_PEOPLE = svg('<circle cx="9" cy="9" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5"/><circle cx="17" cy="8" r="2.6"/><path d="M16.5 13.5c2.4.2 4 1.9 4.5 4.5"/>', 12, 2)
I_OUT = svg('<path d="M7 17 17 7"/><path d="M9 7h8v8"/>', 12, 2)
DIAMOND = f'<span aria-hidden="true" style="width:13px;height:13px;background:{ACC};transform:rotate(45deg);flex:none;border-radius:1px"></span>'

def page(title, w, h, body, bg="#0F0D0B", script="", props=None):
    pr = {"$preview": {"width": w, "height": h}}
    if props: pr.update(props)
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{e(title)}</title>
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
<div style="width: {w}px; min-height: {h}px; position: relative; box-sizing: border-box; background: {bg}; font-family: {SANS}; color: {FG}">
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

# ---------------- geometry per device ----------------
G = {
 "phone": dict(W=390, sheet_x=0, sheet_w=390, sheet_top=52, pad=14, pt=12, head_h=65, title=22, eyebrow_top=18,
               box_title=18, box_head=47, cell_px=14, thumb=64, cols=3, gap=8, gapy=12, add_h=32, sw_h=51, seg_fill=True),
 "desk": dict(W=1300, sheet_x=330, sheet_w=640, sheet_top=134, pad=18, pt=14, head_h=65, title=18, eyebrow_top=16,
              box_title=16, box_head=42, cell_px=16, thumb=78, cols=4, gap=12, gapy=14, add_h=28, sw_h=38, seg_fill=False),
}
def thumb_h(g): return round(g["thumb"] * 88 / 63)
def tile_w(g): return (g["sheet_w"] - 2 * g["pad"] - (g["cols"] - 1) * g["gap"]) / g["cols"]

PRICE_TAG = (f"position:absolute;left:6px;bottom:6px;display:flex;align-items:center;height:17px;box-sizing:border-box;padding:0 5px;"
             f"border-radius:4px;font:500 10px/1 {MONO};font-variant-numeric:tabular-nums;color:{ACC};"
             f"background:color-mix(in oklab, {BG} 92%, transparent);border:1px solid {ACCDIM};white-space:nowrap")

def price_tag(key, tag=True):
    c = C[key][2]
    if c is None or not tag: return ""
    return f'<span style="{PRICE_TAG}">{money(c)}</span>'

def card_img(key, w, ring=False, tag=False, extra=""):
    h = round(w * 88 / 63, 1)
    ring_css = f"outline:2px solid {ACC};outline-offset:3px;" if ring else ""
    return (f'<span style="position:relative;display:block;width:{w}px;height:{h}px;border-radius:4.5%/3.2%;overflow:hidden;'
            f'border:1px solid {BORDER};box-sizing:border-box;background:{SUNK};{ring_css}{extra}">'
            f'<img src="{src(key)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block">'
            f'{price_tag(key, tag)}</span>')

# ---------------- the trade box (steady) ----------------
LBL = f"font:500 10px/15px {MONO};letter-spacing:.12em;text-transform:uppercase;color:{FAINT}"
NOTE = f"font:400 11px/16.5px {MONO}"

def side_cell(g, label, keys, first=False, empty_note=""):
    th, tw = thumb_h(g), g["thumb"]
    cells = []
    if keys:
        for k in keys:
            cells.append(f'<li style="flex:none;list-style:none">{card_img(k, tw)}</li>')
        row = (f'<ul style="margin:0;padding:0;display:flex;gap:{8 if g is G["phone"] else 10}px;height:{th}px;overflow:hidden;'
               f'-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 20px),transparent)" aria-label="{e(label)} cards">{"".join(cells)}</ul>')
        priced = [C[k][2] for k in keys if C[k][2] is not None]
        tot = money(sum(priced)) if priced else "No prices"
        fig_c, note = FG, ("1 card" if len(keys) == 1 else f"{len(keys)} cards")
        line2 = f"{len(priced)} of {len(keys)} priced" if 0 < len(priced) < len(keys) else ""
    else:
        row = (f'<div style="height:{th}px"><span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;width:{tw}px;height:{th}px;'
               f'box-sizing:border-box;border-radius:4.5%/3.2%;border:1.5px dashed {BDASH};background:color-mix(in oklab,{ACC} 4%,transparent)">{I_PLUS}</span></div>')
        tot, fig_c, note, line2 = "$0.00", FAINT, "0 cards", empty_note
    left = "" if first else f"border-left:1px solid {BORDER};"
    return (f'<div style="min-width:0;display:flex;flex-direction:column;gap:8px;padding:14px {g["cell_px"]}px 12px;{left}">'
            f'<span style="{LBL}">{e(label)}</span>{row}'
            f'<div style="margin-top:2px;display:flex;flex-direction:column">'
            f'<span style="display:flex;align-items:baseline;gap:8px;height:22px"><span style="font:600 17px/22px {SANS};font-variant-numeric:tabular-nums;color:{fig_c}">{tot}</span>'
            f'<span style="{NOTE};color:{FAINT}">{note}</span></span>'
            f'<span style="{NOTE};height:16.5px;color:{FAINT}">{e(line2) or "&nbsp;"}</span></div></div>')

def trade_box(g, theirs, yours, friend="Colin", measure=False):
    both = bool(theirs) and bool(yours)
    prov = "single-copy prices on Mana Pool · last checked Saturday"
    if both:
        foot = (f'<a href="#" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;box-sizing:border-box;padding:0 16px;border-radius:8px;'
                f'background:{FG};color:{BG};font:500 13px/1 {SANS};text-decoration:none;flex:none">Send offer</a>'
                f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{MUT}">{friend} has 14 days to answer.</p>')
    else:
        foot = f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{MUT}">Pick a card from {friend} and one of yours to send.</p>'
    prov_h = 33 if g is G["phone"] else 16.5
    return (f'<section aria-label="Propose a trade to {friend}" style="position:relative;border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">'
            f'<div style="display:flex;align-items:center;gap:14px;height:{g["box_head"]}px;padding:0 {g["cell_px"] + 4}px;border-bottom:1px solid {BORDER}">{DIAMOND}'
            f'<h3 style="margin:0;font:700 {g["box_title"]}px/1 {DISP};font-variant:small-caps;letter-spacing:.02em;color:{FG}">Propose a trade to {friend}</h3></div>'
            f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr))">'
            f'{side_cell(g, "From " + friend, theirs, True)}{side_cell(g, "From you", yours)}</div>'
            f'<p style="margin:0;padding:0 {g["cell_px"]}px 12px;min-height:{prov_h}px;{NOTE};color:{FAINT}">{prov}</p>'
            f'<div style="display:flex;align-items:center;gap:14px;min-height:44px;padding:12px {g["cell_px"]}px;border-top:1px solid {BORDER}">{foot}</div>'
            f'</section>')

# ---------------- the picker ----------------
def switch(g, side, friend="Colin"):
    segs = []
    for val, label, cnt in (("them", f"{friend}’s spares", TOTAL["them"]), ("you", "Your spares", TOTAL["you"])):
        on = val == side
        bgc = "#2A2520" if on else "transparent"
        col = FG if on else MUT
        fs = 15 if g is G["phone"] else 13.5
        flex = "flex:1;" if g["seg_fill"] else ""
        segs.append(f'<a href="#" role="tab" aria-selected="{"true" if on else "false"}" style="{flex}display:flex;align-items:center;justify-content:center;gap:6px;'
                    f'padding:0 {16 if g is G["phone"] else 16}px;border-radius:7px;background:{bgc};color:{col};text-decoration:none;font:{600 if on else 500} {fs}px/1 {SANS};white-space:nowrap">'
                    f'{e(label)}<span style="font:400 11px/1 {MONO};color:{FAINT}">{n(cnt)}</span></a>')
    disp = "flex" if g["seg_fill"] else "inline-flex"
    return (f'<div role="tablist" aria-label="Spares to trade" style="display:{disp};height:{g["sw_h"]}px;box-sizing:border-box;padding:4px;gap:4px;'
            f'border:1px solid {BS};border-radius:10px;align-self:{"stretch" if g["seg_fill"] else "flex-start"}">{"".join(segs)}</div>')

def search_field(q, label="Search spares by name or type"):
    border = ACC if q else BS
    txt = (f'<span style="flex:1;min-width:0;font:400 16px/1 {SANS};color:{FG};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(q)}</span>'
           f'<span aria-label="Clear search" style="display:flex;width:24px;height:24px;align-items:center;justify-content:center;flex:none">{I_CLEAR}</span>') if q else \
          f'<span style="flex:1;min-width:0;font:400 16px/1 {SANS};color:{PLACE}">Name or type…</span>'
    return (f'<label style="display:flex;align-items:center;gap:8px;height:44px;box-sizing:border-box;padding:0 11px;border-radius:10px;'
            f'border:1px solid {border};background:{SUNK}" aria-label="{label}">{I_SEARCH}{txt}</label>')

def chip(kind, text, glyph=True):
    if kind == "wants":
        st = f"color:{FACT};background:color-mix(in oklab,{FACT} 14%,transparent)"
        g = I_PEOPLE
    else:
        st = f"color:{MUT};background:color-mix(in oklab,{MUT} 12%,transparent)"
        g = I_OUT
    return (f'<span style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 4px;border-radius:4px;'
            f'font:500 11px/1 {SANS};{st}">{g if glyph else ""}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{text}</span></span>')

def tile(g, key, side, picked, tags=True):
    w = tile_w(g)
    inn = key in picked
    if inn:
        btn = (f'<a href="#" aria-pressed="true" style="margin-top:10px;display:flex;align-items:center;justify-content:center;gap:5px;height:{g["add_h"]}px;box-sizing:border-box;'
               f'border-radius:7px;font:500 12.5px/1 {SANS};text-decoration:none;color:{SUCC};background:color-mix(in oklab,{SUCC} 14%,transparent);'
               f'border:1px solid color-mix(in oklab,{SUCC} 40%,transparent)">✓ In the trade</a>')
    else:
        btn = (f'<a href="#" aria-pressed="false" style="margin-top:10px;display:flex;align-items:center;justify-content:center;gap:5px;height:{g["add_h"]}px;box-sizing:border-box;'
               f'border-radius:7px;font:500 12.5px/1 {SANS};text-decoration:none;color:{FG};border:1px solid {BS}">+ Add</a>')
    chips = ""
    if side == "you" and key in WANTS:
        also = WANTS[key]
        cs = [chip("wants", "Colin" if not also or g is G["desk"] else "", True)]
        if also:
            cs.append(chip("off", f"{len(also)} friends", g is G["desk"]))
        else:
            cs.append('<span style="flex:1;flex-basis:0"></span>')
        chips = f'<div style="margin-top:6px;display:flex;gap:4px;min-width:0">{"".join(cs)}</div>'
    return (f'<li style="list-style:none;min-width:0;display:flex;flex-direction:column">{card_img(key, round(w, 2), ring=inn, tag=tags)}{btn}{chips}</li>')

def grid(g, keys, side, picked, tags=True):
    return (f'<ul style="margin:12px 0 0;padding:0;display:grid;grid-template-columns:repeat({g["cols"]}, minmax(0, 1fr));column-gap:{g["gap"]}px;row-gap:{g["gapy"]}px">'
            + "".join(tile(g, k, side, picked, tags) for k in keys) + "</ul>")

MONO11 = f"margin:0;font:400 11px/1.5 {MONO};color:{FAINT}"

def picker(g, side, q, picked_them, picked_you, rows=3, tags=True, sticky_only=False, show_more=False, keys_override=None, friend="Colin"):
    out = [switch(g, side), f'<div style="margin-top:10px">{search_field(q)}</div>']
    lst = THEIRS if side == "them" else YOURS
    res = [k for k in lst if matches(k, q)] if q else lst
    picked = picked_them if side == "them" else picked_you
    if q:
        shown = {"ally": 38, "dragon": 21}.get(q, len(res))
        lines = [f'<p style="{MONO11};margin-top:10px">{n(shown) if res else 0} of {n(TOTAL[side])} spares</p>']
        hidden = [k for k in picked if k not in res]
        if hidden:
            nm = C[hidden[0]][0].split(",")[0] if len(hidden) == 1 else None
            t = f"Not shown here: {nm}, in the trade above." if nm else f"Not shown here: {len(hidden)} cards in the trade above."
            lines.append(f'<p style="{MONO11};color:{MUT}">{t}</p>')
        out += lines
    if q and not res:
        body = ("Search looks at each card’s name and type line, so “wizard” or “saga” works. " + (f"{friend} may still have it in a deck." if side == "them" else ""))
        out.append(f'<div style="margin-top:14px;padding:26px 20px;border:1px dashed {BDASH};border-radius:12px;text-align:center;display:flex;flex-direction:column;gap:6px">'
                   f'<p style="margin:0;font:600 15px/1.4 {SANS};color:{FG}">No spares match “{e(q)}”.</p>'
                   f'<p style="margin:0;font:400 13px/1.55 {SANS};color:{MUT}">{body.strip()}</p></div>')
        return "".join(out)
    if side == "you":
        wanted = len([k for k in res if k in WANTS])
        out.append(f'<p style="{MONO11};margin-top:10px">{"One is" if wanted == 1 else f"{wanted} are"} on {friend}’s wishlist, listed first.</p>' if wanted
                   else f'<p style="{MONO11};margin-top:10px">Add from your spares below.</p>')
        if wanted:
            out.append(f'<ul style="margin:8px 0 0;padding:0;display:flex;gap:14px;list-style:none;font:400 10.5px/1.4 {MONO};color:{FAINT}">'
                       f'<li style="display:inline-flex;align-items:center;gap:6px"><span style="color:{FACT};display:inline-flex">{I_PEOPLE}</span>wants it</li>'
                       f'<li style="display:inline-flex;align-items:center;gap:6px"><span style="color:{MUT};display:inline-flex">{I_OUT}</span>already offered</li></ul>')
    else:
        out.append(f'<p style="{MONO11};margin-top:10px">Add from {friend}’s spares below.</p>')
    keys = keys_override if keys_override is not None else res[: rows * g["cols"]]
    out.append(grid(g, keys, side, picked, tags))
    if show_more:
        out.append(f'<div style="display:flex;justify-content:center;margin-top:18px"><a href="#" style="display:inline-flex;align-items:center;padding:9px 16px;border-radius:8px;'
                   f'border:1px solid {BS};color:{FG};font:500 13px/1 {SANS};text-decoration:none">Show more ({n(TOTAL[side] - PAGE)} more)</a></div>')
    return "".join(out)

# ---------------- frames ----------------
def sheet_head(g, friend="Colin"):
    return (f'<div style="position:relative;height:{g["head_h"]}px;box-sizing:border-box;padding:{g["eyebrow_top"]}px {g["pad"] + 6}px 0;border-bottom:1px solid {BORDER};flex:none">'
            f'<p style="margin:0;font:500 10.5px/1 {MONO};letter-spacing:.14em;color:{ACC}">TRADE</p>'
            f'<h2 style="margin:8px 0 0;font:700 {g["title"]}px/1.1 {DISP};font-variant:small-caps;letter-spacing:.02em;color:{FG}">Trade with {friend}</h2>'
            f'<a href="#" aria-label="Close" style="position:absolute;right:{g["pad"]}px;top:{14 if g is G["phone"] else 12}px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:{MUT}">{I_X}</a></div>')

def frame(dev, H, body, scroll=0, sticky="", label="", overlay=""):
    g = G[dev]
    W = g["W"]
    if dev == "phone":
        bgimg = f'<img src="{src("bg-phone")}" alt="" style="position:absolute;left:0;top:0;width:390px;height:500px;display:block">'
        sheet_css = f"left:0;right:0;top:{g['sheet_top']}px;bottom:0;border-radius:18px 18px 0 0;border-top:1px solid {BS}"
    else:
        bgimg = f'<img src="{src("bg-desk")}" alt="" style="position:absolute;left:0;top:0;width:1300px;height:1000px;display:block">'
        sheet_css = f"left:{g['sheet_x']}px;width:{g['sheet_w']}px;top:{g['sheet_top']}px;bottom:28px;border-radius:14px;border:1px solid {BS}"
    sticky_html = ""
    if sticky:
        sticky_html = (f'<div style="position:absolute;left:0;right:0;top:{g["head_h"]}px;z-index:2;background:{RAISED};padding:10px {g["pad"]}px 12px;'
                       f'border-bottom:1px solid {BORDER};box-shadow:0 8px 16px -10px rgba(0,0,0,.7);display:flex;flex-direction:column">{sticky}</div>')
    return (f'<div aria-label="{e(label)}" style="position:relative;width:{W}px;height:{H}px;overflow:hidden;border-radius:10px;background:{BG};flex:none">{bgimg}'
            f'<div style="position:absolute;inset:0;background:rgba(8,6,4,.62)"></div>'
            f'<div role="dialog" aria-label="Trade with Colin" style="position:absolute;{sheet_css};background:{RAISED};overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box">'
            f'{sheet_head(g)}{sticky_html}<div style="flex:1;min-height:0;overflow:hidden"><div style="padding:{g["pt"]}px {g["pad"]}px 24px;display:flex;flex-direction:column;margin-top:{-scroll}px">{body}</div></div></div>{overlay}</div>')

def state_body(dev, side="them", q="", them=(), you=(), rows=3, tags=True, show_more=False, keys_override=None):
    g = G[dev]
    return (trade_box(g, list(them), list(you)) +
            f'<div style="margin-top:18px;display:flex;flex-direction:column">{picker(g, side, q, list(them), list(you), rows, tags, show_more=show_more, keys_override=keys_override)}</div>')

# ---------------- board chrome ----------------
def label_block(kicker, title, sub):
    return (f'<div style="display:flex;flex-direction:column;gap:10px;max-width:1640px">'
            f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">{e(kicker)}</p>'
            f'<h1 style="margin:0;font:700 30px/1.2 {SANS}">{e(title)}</h1>'
            f'<p style="margin:0;font:400 16px/1.6 {SANS};color:#CFC7B8">{sub}</p></div>')

def cap(t): return f'<p style="margin:0;font:500 12px/1 {MONO};letter-spacing:.1em;color:#9A917F">{e(t)}</p>'

def col(capt, fr, note=""):
    nt = f'<p style="margin:0;font:400 14px/1.55 {SANS};color:#B9B1A3;max-width:{1300 if "DESKTOP" in capt else 390}px">{note}</p>' if note else ""
    return f'<div style="display:flex;flex-direction:column;gap:10px">{cap(capt)}{fr}{nt}</div>'

def board(title, kicker, sub, cols_html, w=1878):
    body = (f'<div style="padding:48px 64px 64px;display:flex;flex-direction:column;gap:36px">{label_block(kicker, title, sub)}'
            f'<div style="display:flex;gap:60px;align-items:flex-start;flex-wrap:wrap">{cols_html}</div></div>')
    return body

BOARDS = {}  # name -> (title, w, h, html, interactive)
def add(name, title, w, h, html_, inter=False):
    BOARDS[name] = (title, w, h, html_, inter)

KICK = "PICKER SEARCH · R1 · 2026-11-28"
HD, HP = 1180, 1240  # desktop and phone frame heights (tall viewports so the picker shows whole rows)

