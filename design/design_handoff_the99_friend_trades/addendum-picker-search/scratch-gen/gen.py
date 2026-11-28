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

# B1 Large list
add("B1-Large-list.dc.html", "B1 · A large list: 2,926 spares, search under the switch", 1878, 1520, board(
    "B1 · A large list: Colin has 2,926 spares", KICK,
    "Search sits right under the switch: the shipped DeckSearchField at its 44px sheet size, placeholder “Name or type…”, "
    "no Filters, no Sort. Cards you want stay first (wishlist, then a deck needs it), as on the Spares tab. "
    "Every tile carries its single-copy price on the card (B9). The switch counts take thousands separators.",
    col("B1 · DESKTOP 1300 (TALL VIEWPORT)", frame("desk", HD, state_body("desk", rows=3))) +
    col("B1 · PHONE 390 (TALL VIEWPORT)", frame("phone", HP, state_body("phone", rows=3)))))

# B2 Query with results
add("B2-Query.dc.html", "B2 · A query with results: “ally”", 1878, 1600, board(
    "B2 · A query with results: “ally”", KICK,
    "The field takes the accent edge and its ✕ while a query is on (as on the Spares tab). Under it, the chassis’s result line, "
    "“38 of 2,926 spares” (sparesSearchCopy.result), only while a query is on. Search reads name and type line by word prefix, "
    "the Spares tab’s matcher. Fire Lord Zuko just added: the box above keeps its height.",
    col("B2 · DESKTOP", frame("desk", HD, state_body("desk", q="ally", them=["c-fire-lord-zuko"], rows=2))) +
    col("B2 · PHONE", frame("phone", HP, state_body("phone", q="ally", them=["c-fire-lord-zuko"], rows=3)))))

# B3 No results
add("B3-No-results.dc.html", "B3 · No results", 1878, 1500, board(
    "B3 · No results", KICK,
    "The Spares tab’s own empty copy (sparesSearchCopy.none): “No spares match “tarmogoyf”.” and its body. On your side the "
    "body drops “Colin may still have it in a deck.” The ✕ in the field is the way back; no extra press.",
    col("B3 · DESKTOP · COLIN’S SIDE", frame("desk", 1000, state_body("desk", q="tarmogoyf"))) +
    col("B3 · PHONE · YOUR SIDE", frame("phone", 1000, state_body("phone", side="you", q="tarmogoyf")))))

# B4 Picked but hidden
add("B4-Hidden-pick.dc.html", "B4 · A picked card the query hides", 1878, 1600, board(
    "B4 · A picked card the query hides: Ghalta", KICK,
    "Yes, it stays in the trade box: the box is the trade, the query only narrows the picker. One mono line under the result line "
    "says so, in --fg-muted: “Not shown here: Ghalta, in the trade above.” (two or more: “Not shown here: 2 cards in the trade above.”). "
    "To take it out, clear the query and press its ✓ In the trade.",
    col("B4 · DESKTOP", frame("desk", HD, state_body("desk", q="ally", them=["ghalta"], you=["lathliss"], rows=2))) +
    col("B4 · PHONE", frame("phone", HP, state_body("phone", q="ally", them=["ghalta"], you=["lathliss"], rows=3)))))

# B5 Switch while a query is on
p_a = frame("phone", HP, state_body("phone", side="them", q="ally", them=["c-fire-lord-zuko"], rows=3))
p_b = frame("phone", HP, state_body("phone", side="you", q="", them=["c-fire-lord-zuko"], rows=3))
p_c = frame("phone", HP, state_body("phone", side="them", q="ally", them=["c-fire-lord-zuko"], you=["lathliss"], rows=3))
d_a = frame("desk", HD, state_body("desk", side="you", q="", them=["c-fire-lord-zuko"], rows=2))
add("B5-Switch-sides.dc.html", "B5 · The switch while a query is on: each side keeps its own", 3500, 1660, board(
    "B5 · Switching sides while “ally” is on: each side keeps its own query", KICK,
    "Kept per side, not shared and not cleared. You search Colin’s side for what you want and your side for what to give, so one "
    "query carried across would land on no results; a cleared one would lose your place when you come back. ① Colin’s spares, "
    "“ally”, Zuko added. ② Your spares: your own field, empty the first time. ③ Lathliss added, then back on Colin’s: “ally” is there again, list at its top. "
    "The field’s accessible name says whose spares it searches.",
    col("① PHONE · COLIN’S, “ALLY”", p_a) + col("② PHONE · YOUR SPARES", p_b) + col("③ PHONE · LATHLISS ADDED, BACK TO COLIN’S", p_c) +
    col("② DESKTOP · YOUR SPARES", d_a), w=3500))

# B6 End of a page + the sticky switch and search
def end_body(dev):
    g = G[dev]
    keys = THEIRS[12:12 + 3 * g["cols"]]
    return grid(g, keys, "them", []) + (f'<div style="display:flex;justify-content:center;margin-top:18px"><a href="#" style="display:inline-flex;align-items:center;padding:9px 16px;border-radius:8px;'
            f'border:1px solid {BS};color:{FG};font:500 13px/1 {SANS};text-decoration:none">Show more ({n(TOTAL["them"] - PAGE)} more)</a></div>')
def sticky(dev):
    g = G[dev]
    return switch(g, "them") + f'<div style="margin-top:10px">{search_field("")}</div>'
add("B6-Scrolled.dc.html", "B6 · Scrolled deep: switch and search stay; Show more after 60", 1878, 1300, board(
    "B6 · Scrolled past the box: the switch and search stay put; 60 at a time", KICK,
    "Once the picker’s top reaches the sheet’s head, the switch and the field stick under it (--surface-raised, a hairline and a soft "
    "shadow), so a search is one tap away at tile 400. A new query scrolls the list back so its first row sits under them. The picker draws "
    "60 tiles, then Collection’s Show more (“Show more (2,866 more)”), 60 more per press, the same with a query on.",
    col("B6 · DESKTOP 1300×1000", frame("desk", 1000, end_body("desk"), scroll=51, sticky=sticky("desk"))) +
    col("B6 · PHONE 390×844", frame("phone", 844, end_body("phone"), scroll=79, sticky=sticky("phone")))))

# B7 / B8 The box at one height
def box_only(dev, them, you):
    g = G[dev]
    return trade_box(g, them, you) + f'<div style="margin-top:18px;display:flex;flex-direction:column">{switch(g, "them")}<div style="margin-top:10px">{search_field("")}</div></div>'
def mark_line(dev):
    return ""
def box_frames(dev, H):
    states = [("BOTH EMPTY", [], []), ("ONE SIDE: GHALTA", ["ghalta"], []), ("BOTH: GHALTA FOR LATHLISS", ["ghalta"], ["lathliss"]),
              ("THREE FROM COLIN (THE ROW SCROLLS)", ["ghalta", "miku", "sai"], ["lathliss"])]
    out = []
    for capt, t_, y_ in states:
        out.append(col(f"{'PHONE' if dev == 'phone' else 'DESKTOP'} · {capt}", frame(dev, H, box_only(dev, t_, y_))))
    return "".join(out)
add("B7-Box-phone.dc.html", "B7 · The box at one height, phone", 2000, 900, board(
    "B7 · The trade box holds one height (phone)", KICK,
    "Each side always draws the same four rows: the label, one row of cards at the card’s height (the empty slot fills it), the figure line "
    "(“$0.00 · 0 cards” in --fg-faint when empty), and one reserved note line (“2 of 3 priced” when it applies). The store line is always there and "
    "keeps two lines on a phone; with no card yet it names the store, not “these”. The foot is held at 44px, so Send offer appears without a nudge. "
    "“Add from Colin’s spares below.” leaves the empty side: the picker’s line already says it. Past what fits, the card row scrolls sideways under a 20px fade. "
    "The switch’s top is at the same y in all four.",
    box_frames("phone", 640), w=2000))
add("B8-Box-desktop.dc.html", "B8 · The box at one height, desktop", 2900, 1060, board(
    "B8 · The trade box holds one height (desktop)", KICK,
    "Same rows at the desktop sheet’s 640px: cards 78×109, three to a row before it scrolls; the store line is one line here. The switch’s top is at the same y in all four.",
    "".join(col(f"DESKTOP · {c}", f'<div style="width:640px;height:760px;overflow:hidden;border-radius:10px;position:relative">'
                f'<div style="position:absolute;left:-330px;top:-120px">{frame("desk", 880, box_only("desk", t_, y_))}</div></div>')
            for c, t_, y_ in [("BOTH EMPTY", [], []), ("ONE SIDE", ["ghalta"], []), ("BOTH", ["ghalta"], ["lathliss"]),
                              ("FOUR FROM COLIN", ["ghalta", "miku", "sai", "ashling"], ["lathliss"])]), w=2900))

# B9 tile price
def tile_spec(dev, scale):
    g = G[dev]
    w = tile_w(g)
    items = []
    for key, capt in (("ghalta", "WITH A PRICE"), ("tchalla", "NO PRICE: NOTHING DRAWN")):
        t = tile(g, key, "them", [])
        items.append(f'<div style="display:flex;flex-direction:column;gap:12px">{cap(capt)}<div style="width:{w}px;zoom:{scale}"><ul style="margin:0;padding:0">{t}</ul></div></div>')
    t = tile(g, "dina", "you", ["dina"])
    items.append(f'<div style="display:flex;flex-direction:column;gap:12px">{cap("PICKED, WITH CHIPS")}<div style="width:{w}px;zoom:{scale}"><ul style="margin:0;padding:0">{t}</ul></div></div>')
    return f'<div style="display:flex;gap:56px;align-items:flex-start">{"".join(items)}</div>'
spec = (f'<div style="display:flex;flex-direction:column;gap:14px;max-width:560px;font:400 15px/1.6 {SANS};color:#CFC7B8">'
        f'<h2 style="margin:0;font:700 20px/1.3 {SANS};color:{FG}">The numbers</h2>'
        f'<p style="margin:0">On the card, bottom left: 6px in from the left and bottom edges, over the collector line and the foot of the text box, clear of the P/T box, so Add and the chips row do not move and the tile is no taller than today.</p>'
        f'<p style="margin:0">The shipped PriceTag: IBM Plex Mono 10px/500, tabular figures, --accent ink, 1px --accent-dim edge, 4px radius, 5px side padding, 17px tall. On art it takes the BuyTag tile plate, --bg at 92%, so it reads on a bright frame.</p>'
        f'<p style="margin:0">Width: 0.6em a figure in Plex Mono, so 6px a character at 10px. “$14.50” is 36 + 12 = 48px; “$1,234.56”, the widest we expect, is 66px. The narrowest tile is 105px (phone at 360: three across); the tag takes at most 63% of it and never reaches the mana cost or the P/T box.</p>'
        f'<p style="margin:0">Phone at 390: tile 115×161, tag 48×17 (42% wide). Desktop sheet, four across: tile 141×197 (34%).</p>'
        f'<p style="margin:0">No price: nothing. PriceTag’s rule, “silence is a state”: a dash or $0.00 would claim a figure the feed never gave. The box’s “2 of 3 priced” line says it once the card is in.</p>'
        f'<p style="margin:0">The figure is the side total’s: the reader’s store, single copy (TradePrices.cents). Spoken as part of Add’s name: “Add Ghalta, Primal Hunger, $14.50”.</p></div>')
add("B9-Tile-price.dc.html", "B9 · Each tile’s price", 1878, 1400, board(
    "B9 · Each tile carries its single-copy price", KICK,
    "Both tabs, Colin’s spares and yours. Drawn at 2× below; B1 to B6 show it at size.",
    col("PHONE TILES · 2×", tile_spec("phone", 2)) + col("DESKTOP TILES · 2×", tile_spec("desk", 2)) + spec))

# X1 not taken: Filters and Sort in the sheet
def x1_body():
    g = G["phone"]
    row = (f'<div style="margin-top:10px;display:flex;gap:8px"><div style="flex:1;min-width:0">{search_field("")}</div>'
           f'<a href="#" style="display:flex;align-items:center;height:44px;padding:0 14px;border-radius:10px;border:1px solid {BS};color:{FG};font:500 14px/1 {SANS};text-decoration:none">Filters</a>'
           f'<a href="#" aria-label="Sort" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:10px;border:1px solid {BS};color:{FG};font:500 16px/1 {SANS};text-decoration:none">⇅</a></div>'
           f'<p style="{MONO11};margin-top:10px">No filters on</p>')
    return trade_box(g, [], []) + f'<div style="margin-top:18px;display:flex;flex-direction:column">{switch(g, "them")}{row}' \
           f'<p style="{MONO11};margin-top:10px">Add from Colin’s spares below.</p>{grid(g, THEIRS[:6], "them", [])}</div>'
def x1_overlay():
    return (f'<div style="position:absolute;inset:0;background:rgba(8,6,4,.62)"></div>'
            f'<div style="position:absolute;left:0;right:0;bottom:0;height:560px;background:{RAISED};border-top:1px solid {BS};border-radius:18px 18px 0 0;padding:18px;box-sizing:border-box">'
            f'<p style="margin:0;font:700 18px/1 {SANS};color:{FG}">Filter spares</p>'
            f'<p style="margin:10px 0 0;font:400 13px/1.5 {SANS};color:{MUT}">Wanted · Color identity · Type, as on the Spares tab</p>'
            f'<p style="margin:16px 0 0;font:400 13px/1.5 {MONO};color:{FAINT}">A second sheet over the trade sheet: two scrims, two grabbers, Back closes one.</p></div>')
x1 = frame("phone", 1100, x1_body(), overlay=x1_overlay())
add("X1-Filters-in-sheet.dc.html", "X1 · Not taken: Filters and Sort in the sheet", 1100, 1440, board(
    "X1 · Not taken: the Spares tab’s whole row in the sheet", KICK,
    "Filters on a phone opens the Collection sheet, which here would stack a sheet on the trade sheet, and the 640px desktop sheet sits under the chassis’s "
    "1000px wide form, so it would be the compact row on desktop too. Wanted is already the list’s order, color and type read through search "
    "(“goblin”, “artifact”), and the only Sort the picker needs is the one it has. Search alone.",
    col("PHONE · SEARCH, FILTERS AND SORT", x1), w=1100))

# X2 not taken: price in the Add row
def x2_tile(g, key, picked):
    w = tile_w(g)
    inn = key in picked
    lab = "✓ In the trade" if inn else "+ Add"
    col_ = SUCC if inn else FG
    return (f'<li style="list-style:none;min-width:0;display:flex;flex-direction:column">{card_img(key, round(w, 2), ring=inn)}'
            f'<div style="margin-top:10px;display:flex;align-items:center;gap:6px"><span style="font:500 12px/1 {MONO};color:{FG};font-variant-numeric:tabular-nums">{money(C[key][2])}</span>'
            f'<a href="#" style="flex:1;min-width:0;display:flex;align-items:center;justify-content:center;height:32px;border-radius:7px;border:1px solid {BS};color:{col_};'
            f'font:500 12.5px/1 {SANS};text-decoration:none;white-space:nowrap;overflow:hidden">{lab}</a></div></li>')
g = G["phone"]
x2 = (f'<ul style="margin:0;padding:24px 14px;width:390px;box-sizing:border-box;background:{RAISED};border-radius:10px;display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));column-gap:8px">'
      + x2_tile(g, "ghalta", ["ghalta"]) + x2_tile(g, "miku", []) + x2_tile(g, "c-avatar-aang", []) + "</ul>")
add("X2-Price-in-Add-row.dc.html", "X2 · Not taken: the price beside Add", 700, 760, board(
    "X2 · Not taken: the price beside Add", KICK,
    "Zero height too, but Add shrinks to 64px and “✓ In the trade” no longer fits a phone tile; $18.75 and the press fight for 115px.",
    col("PHONE · 390", x2), w=700))

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
CALLS = [
 ("S1", "<b>Search alone.</b> The Spares tab’s DeckSearchField (44px sheet size, magnifier, ✕ while a query is on, accent edge), placeholder “Name or type…”, its matcher (name or type line, word prefix). No Filters, no Sort: X1."),
 ("S2", "<b>Under the switch, full width</b>, on phone and desktop. Order: switch, field, the result line (only while a query is on), then the locked lines (wishlist line, key line) and the tiles."),
 ("S3", "<b>Result line</b>: sparesSearchCopy.result, “38 of 2,926 spares”, mono 11 --fg-faint. Numbers take thousands separators there and on the switch."),
 ("S4", "<b>Wanted first holds inside results</b>: the wishlist line counts the matches (“One is on Colin’s wishlist, listed first.”)."),
 ("S5", "<b>No results</b>: sparesSearchCopy.none heading and body in the picker’s PanelEmpty; your side drops the “may still have it in a deck” clause."),
 ("S6", "<b>A picked card the query hides stays in the box</b>; one line says so: “Not shown here: Ghalta, in the trade above.”"),
 ("S7", "<b>Each side keeps its own query</b> while the sheet is open; both clear when it closes. Show more’s count is per side too."),
 ("S8", "<b>60 tiles, then Show more</b> (Collection’s “Show more (2,866 more)”), 60 per press. Switch and field stick under the sheet’s head once scrolled to; a new query scrolls the list to its top."),
 ("B1", "<b>The box keeps one height.</b> Each side: label, one card row at the card’s height (slot when empty), the figure line (“$0.00 · 0 cards” in --fg-faint when empty), one reserved note line. “Add from X’s spares below.” leaves the empty side."),
 ("B2", "<b>The store line is always drawn</b> (two lines held on a phone, one on desktop); before any card it reads the store’s own line, “single-copy prices on Mana Pool · last checked Saturday”."),
 ("B3", "<b>The foot holds 44px</b> (ACTION_SIZE), so Send offer arrives without moving anything; the line sits centered beside or alone."),
 ("B4", "<b>Past what fits, the card row scrolls sideways</b> under a 20px fade (phone: two cards, desktop: three) instead of wrapping to a second row."),
 ("P1", "<b>Each tile shows its single-copy price on the card</b>, bottom left, 6px in: the shipped PriceTag (Plex Mono 10px, --accent on a 92% --bg plate, --accent-dim edge, 17px tall). Both sides. No price: nothing. Numbers on B9."),
]
QS = [
 ("Q1", "S7: per-side queries. The other readings are one shared query (lands on no results more often than not) or clearing on switch (loses your place). Recommended: per side."),
 ("Q2", "S8: sticking the switch and field under the head. It costs 117px of a phone’s height while scrolled; without it a search at tile 400 means scrolling back past every row. Recommended: stick."),
 ("Q3", "P1: on the art, over the collector line. If you would rather nothing sits on the card, the other zero-height place is beside Add (X2), which breaks “✓ In the trade” on a phone. Recommended: on the art."),
 ("Q4", "Counters (Answer S5, S8) keep their ADDED / TAKEN OUT captions and “was $N”: the same reservation applies there (the caption row and the was line held on both sides for a counter). Drawn only for Propose here; recommended: same rule."),
]
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1460px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · R1 · 2026-11-28</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">The trade picker: search, a steady box, a price on every tile</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1200px">An addendum to the approved friend-trades handoff (#3401). Everything there stays as locked; '
        f'this adds search to the picker (real collections list thousands; the audit account has 2,926 spares), keeps the trade box one height while you pick, '
        f'and puts each card’s single-copy price on its tile. Files: <span style="font-family:{MONO}">design/design_handoff_the99_friend_trades/addendum-picker-search/</span>.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Calls</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul></div><div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Open questions, drawn as recommended</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in QS) +
        f'</ul><h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Boards</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(t) for t in [
            "▶ Prototype: type in the field, switch sides, Add and take out (phone, 27 and 17 cards standing in for 2,926 and 412)",
            "B1 a large list · B2 a query with results · B3 no results · B4 a picked card the query hides · B5 switching sides with a query on · B6 scrolled deep, sticky, Show more",
            "B7, B8 the box at one height (phone, desktop) · B9 the tile price and its numbers",
            "X1 Filters and Sort in the sheet, X2 price beside Add: not taken",
            "Measured on the R11 renders, the switch moves 16px (phone) and 17px (desktop) between S2 and S3; with these rows it moves 0 in every state on B7 and B8.",
        ]) + "</ul></div></div></div>")
add("Main.dc.html", "Main · calls and questions · R1", 1600, 1500, main)

# ---------------- Play (interactive phone) ----------------
def js_cards(keys):
    return json.dumps([{"k": k, "name": C[k][0], "type": C[k][1], "cents": C[k][2], "src": src(k), "wants": k in WANTS, "also": len(WANTS.get(k, []))} for k in keys])
play_script = r'''
constructor(props) { super(props); this.state = { side: "them", q: { them: "", you: "" }, picked: { them: [], you: [] } }; }
renderVals() {
  const THEIRS = __THEIRS__, YOURS = __YOURS__;
  const s = this.state, side = s.side, q = s.q[side];
  const money = (c) => "$" + Math.floor(c / 100).toLocaleString("en-US") + "." + String(c % 100).padStart(2, "0");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (c) => { const toks = (c.name + " " + c.type).toLowerCase().replace(/[,—]/g, " ").split(/\s+/); return words.every((w) => toks.some((t) => t.startsWith(w))); };
  const list = side === "them" ? THEIRS : YOURS;
  const res = q ? list.filter(hit) : list;
  const picked = s.picked[side];
  const byKey = {}; THEIRS.concat(YOURS).forEach((c) => { byKey[c.k] = c; });
  const toggle = (k) => { const p = s.picked[side]; const next = p.includes(k) ? p.filter((x) => x !== k) : p.concat([k]); this.setState({ picked: Object.assign({}, s.picked, { [side]: next }) }); };
  const tiles = res.map((c) => { const inn = picked.includes(c.k); return {
    src: c.src, name: c.name, inn: inn, out: !inn, hasPrice: c.cents !== null, price: c.cents !== null ? money(c.cents) : "",
    ring: inn ? "outline:2px solid #CF8745;outline-offset:3px;" : "", wants: side === "you" && c.wants, also: side === "you" && c.also > 0, alsoText: c.also + " friends",
    aria: (inn ? "In the trade: " : "Add ") + c.name + (c.cents !== null ? ", " + money(c.cents) : ""), press: () => toggle(c.k) }; });
  const sideBox = (keys) => { const cards = keys.map((k) => byKey[k]); const pr = cards.filter((c) => c.cents !== null);
    return { cards: cards.map((c) => ({ src: c.src, name: c.name })), any: cards.length > 0, none: cards.length === 0,
      total: cards.length ? (pr.length ? money(pr.reduce((a, c) => a + c.cents, 0)) : "No prices") : "$0.00",
      totalStyle: cards.length ? "color:#EDE6D8" : "color:#948B78", count: cards.length === 1 ? "1 card" : cards.length + " cards",
      note: pr.length > 0 && pr.length < cards.length ? pr.length + " of " + cards.length + " priced" : " " }; };
  const them = sideBox(s.picked.them), you = sideBox(s.picked.you);
  const hidden = picked.filter((k) => !res.some((c) => c.k === k));
  const hiddenText = hidden.length === 1 ? "Not shown here: " + byKey[hidden[0]].name.split(",")[0] + ", in the trade above." : hidden.length + " cards in the trade above.";
  const wanted = side === "you" ? res.filter((c) => c.wants).length : 0;
  const total = side === "them" ? 2926 : 412;
  const shown = Math.round(res.length * total / list.length);
  return {
    them: them, you: you, both: them.any && you.any, notBoth: !(them.any && you.any),
    q: q, hasQ: q !== "", noQ: q === "", fieldBorder: q ? "#CF8745" : "#3A3229",
    resultLine: (res.length ? shown.toLocaleString("en-US") : "0") + " of " + total.toLocaleString("en-US") + " spares",
    hidden: q !== "" && hidden.length > 0, hiddenText: hidden.length === 1 ? hiddenText : "Not shown here: " + hiddenText,
    none: q !== "" && res.length === 0, some: res.length > 0, noneTitle: "No spares match “" + q + "”.",
    noneBody: "Search looks at each card’s name and type line, so “wizard” or “saga” works." + (side === "them" ? " Colin may still have it in a deck." : ""),
    line: side === "you" ? (wanted ? (wanted === 1 ? "One is" : wanted + " are") + " on Colin’s wishlist, listed first." : "Add from your spares below.") : "Add from Colin’s spares below.",
    keyLine: side === "you" && wanted > 0, tiles: tiles,
    themSeg: side === "them" ? "background:#2A2520;color:#EDE6D8;font-weight:600" : "background:transparent;color:#A59C89;font-weight:500",
    youSeg: side === "you" ? "background:#2A2520;color:#EDE6D8;font-weight:600" : "background:transparent;color:#A59C89;font-weight:500",
    themSel: side === "them" ? "true" : "false", youSel: side === "you" ? "true" : "false",
    fieldLabel: side === "them" ? "Search Colin’s spares by name or type" : "Search your spares by name or type",
    toThem: () => this.setState({ side: "them" }), toYou: () => this.setState({ side: "you" }),
    onQuery: (ev) => this.setState({ q: Object.assign({}, s.q, { [side]: ev.target.value }) }),
    clear: () => this.setState({ q: Object.assign({}, s.q, { [side]: "" }) }),
  };
}
'''.replace("__THEIRS__", js_cards(THEIRS)).replace("__YOURS__", js_cards(YOURS))

def play_side(label, var, first):
    left = "" if first else f"border-left:1px solid {BORDER};"
    return (f'<div style="min-width:0;display:flex;flex-direction:column;gap:8px;padding:14px 14px 12px;{left}">'
            f'<span style="{LBL}">{label}</span>'
            f'<sc-if value="{{{{ {var}.any }}}}" hint-placeholder-val="{{{{ false }}}}"><ul style="margin:0;padding:0;display:flex;gap:8px;height:89px;overflow-x:auto;list-style:none">'
            f'<sc-for list="{{{{ {var}.cards }}}}" as="c" hint-placeholder-count="1"><li style="flex:none"><img src="{{{{ c.src }}}}" alt="{{{{ c.name }}}}" style="display:block;width:64px;height:89px;border-radius:3px;border:1px solid {BORDER};object-fit:cover"></li></sc-for></ul></sc-if>'
            f'<sc-if value="{{{{ {var}.none }}}}" hint-placeholder-val="{{{{ true }}}}"><span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;width:64px;height:89px;box-sizing:border-box;border-radius:3px;border:1.5px dashed {BDASH}">{I_PLUS}</span></sc-if>'
            f'<div style="margin-top:2px;display:flex;flex-direction:column"><span style="display:flex;align-items:baseline;gap:8px;height:22px">'
            f'<span style="font:600 17px/22px {SANS};font-variant-numeric:tabular-nums;{{{{ {var}.totalStyle }}}}">{{{{ {var}.total }}}}</span>'
            f'<span style="{NOTE};color:{FAINT}">{{{{ {var}.count }}}}</span></span><span style="{NOTE};height:16.5px;color:{FAINT}">{{{{ {var}.note }}}}</span></div></div>')

play_body = (
 f'<div style="position:relative;width:390px;height:844px;overflow:hidden;background:{BG}">'
 f'<img src="{src("bg-phone")}" alt="" style="position:absolute;left:0;top:0;width:390px;height:500px">'
 f'<div style="position:absolute;inset:0;background:rgba(8,6,4,.62)"></div>'
 f'<div role="dialog" aria-label="Trade with Colin" style="position:absolute;left:0;right:0;top:52px;bottom:0;background:{RAISED};border-radius:18px 18px 0 0;border-top:1px solid {BS};display:flex;flex-direction:column">'
 + sheet_head(G["phone"]) +
 f'<div style="flex:1;overflow-y:auto;padding:12px 14px 24px">'
 f'<section style="border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">'
 f'<div style="display:flex;align-items:center;gap:14px;height:47px;padding:0 18px;border-bottom:1px solid {BORDER}">{DIAMOND}<h3 style="margin:0;font:700 18px/1 {DISP};font-variant:small-caps;color:{FG}">Propose a trade to Colin</h3></div>'
 f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr))">{play_side("From Colin", "them", True)}{play_side("From you", "you", False)}</div>'
 f'<p style="margin:0;padding:0 14px 12px;min-height:33px;{NOTE};color:{FAINT}">single-copy prices on Mana Pool · last checked Saturday</p>'
 f'<div style="display:flex;align-items:center;gap:14px;min-height:44px;padding:12px 14px;border-top:1px solid {BORDER}">'
 f'<sc-if value="{{{{ both }}}}" hint-placeholder-val="{{{{ false }}}}"><a href="#" style="display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:8px;background:{FG};color:{BG};font:500 13px/1 {SANS};text-decoration:none;flex:none">Send offer</a>'
 f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{MUT}">Colin has 14 days to answer.</p></sc-if>'
 f'<sc-if value="{{{{ notBoth }}}}" hint-placeholder-val="{{{{ true }}}}"><p style="margin:0;font:400 12.5px/1.5 {SANS};color:{MUT}">Pick a card from Colin and one of yours to send.</p></sc-if></div></section>'
 f'<div style="position:sticky;top:-12px;z-index:2;background:{RAISED};margin:18px -14px 0;padding:0 14px 2px">'
 f'<div role="tablist" aria-label="Spares to trade" style="display:flex;height:51px;box-sizing:border-box;padding:4px;gap:4px;border:1px solid {BS};border-radius:10px">'
 f'<button type="button" role="tab" aria-selected="{{{{ themSel }}}}" onClick="{{{{ toThem }}}}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:7px;cursor:pointer;font:15px/1 {SANS};{{{{ themSeg }}}}">Colin’s spares<span style="font:400 11px/1 {MONO};color:{FAINT}">2,926</span></button>'
 f'<button type="button" role="tab" aria-selected="{{{{ youSel }}}}" onClick="{{{{ toYou }}}}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:7px;cursor:pointer;font:15px/1 {SANS};{{{{ youSeg }}}}">Your spares<span style="font:400 11px/1 {MONO};color:{FAINT}">412</span></button></div>'
 f'<label style="margin-top:10px;display:flex;align-items:center;gap:8px;height:44px;box-sizing:border-box;padding:0 11px;border-radius:10px;border:1px solid {{{{ fieldBorder }}}};background:{SUNK}">{I_SEARCH}'
 f'<input type="search" value="{{{{ q }}}}" onChange="{{{{ onQuery }}}}" placeholder="Name or type…" aria-label="{{{{ fieldLabel }}}}" style="flex:1;min-width:0;background:transparent;border:0;outline:none;color:{FG};font:400 16px/1 {SANS}">'
 f'<sc-if value="{{{{ hasQ }}}}" hint-placeholder-val="{{{{ false }}}}"><button type="button" aria-label="Clear search" onClick="{{{{ clear }}}}" style="display:flex;width:24px;height:24px;align-items:center;justify-content:center;border:0;background:transparent;padding:0;cursor:pointer">{I_CLEAR}</button></sc-if></label>'
 f'<div style="height:8px"></div></div>'
 f'<sc-if value="{{{{ hasQ }}}}" hint-placeholder-val="{{{{ false }}}}"><p style="{MONO11};margin-top:2px">{{{{ resultLine }}}}</p></sc-if>'
 f'<sc-if value="{{{{ hidden }}}}" hint-placeholder-val="{{{{ false }}}}"><p style="{MONO11};color:{MUT}">{{{{ hiddenText }}}}</p></sc-if>'
 f'<sc-if value="{{{{ none }}}}" hint-placeholder-val="{{{{ false }}}}"><div style="margin-top:14px;padding:26px 20px;border:1px dashed {BDASH};border-radius:12px;text-align:center">'
 f'<p style="margin:0;font:600 15px/1.4 {SANS};color:{FG}">{{{{ noneTitle }}}}</p><p style="margin:6px 0 0;font:400 13px/1.55 {SANS};color:{MUT}">{{{{ noneBody }}}}</p></div></sc-if>'
 f'<sc-if value="{{{{ some }}}}" hint-placeholder-val="{{{{ true }}}}"><p style="{MONO11};margin-top:10px">{{{{ line }}}}</p>'
 f'<sc-if value="{{{{ keyLine }}}}" hint-placeholder-val="{{{{ false }}}}"><p style="margin:8px 0 0;font:400 10.5px/1.4 {MONO};color:{FAINT};display:flex;gap:14px"><span style="display:inline-flex;gap:6px;align-items:center"><span style="color:{FACT};display:inline-flex">{I_PEOPLE}</span>wants it</span><span style="display:inline-flex;gap:6px;align-items:center"><span style="display:inline-flex">{I_OUT}</span>already offered</span></p></sc-if>'
 f'<ul style="margin:12px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));column-gap:8px;row-gap:12px">'
 f'<sc-for list="{{{{ tiles }}}}" as="t" hint-placeholder-count="6"><li style="min-width:0;display:flex;flex-direction:column">'
 f'<span style="position:relative;display:block;aspect-ratio:63/88;border-radius:4.5%/3.2%;overflow:hidden;border:1px solid {BORDER};background:{SUNK};{{{{ t.ring }}}}">'
 f'<img src="{{{{ t.src }}}}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">'
 f'<sc-if value="{{{{ t.hasPrice }}}}" hint-placeholder-val="{{{{ true }}}}"><span style="{PRICE_TAG}">{{{{ t.price }}}}</span></sc-if></span>'
 f'<sc-if value="{{{{ t.out }}}}" hint-placeholder-val="{{{{ true }}}}"><button type="button" aria-pressed="false" aria-label="{{{{ t.aria }}}}" onClick="{{{{ t.press }}}}" style="margin-top:10px;height:32px;border-radius:7px;border:1px solid {BS};background:transparent;color:{FG};font:500 12.5px/1 {SANS};cursor:pointer">+ Add</button></sc-if>'
 f'<sc-if value="{{{{ t.inn }}}}" hint-placeholder-val="{{{{ false }}}}"><button type="button" aria-pressed="true" aria-label="{{{{ t.aria }}}}" onClick="{{{{ t.press }}}}" style="margin-top:10px;height:32px;border-radius:7px;border:1px solid color-mix(in oklab,{SUCC} 40%,transparent);background:color-mix(in oklab,{SUCC} 14%,transparent);color:{SUCC};font:500 12.5px/1 {SANS};cursor:pointer">✓ In the trade</button></sc-if>'
 f'<sc-if value="{{{{ t.wants }}}}" hint-placeholder-val="{{{{ false }}}}"><div style="margin-top:6px;display:flex;gap:4px">{chip("wants", "Colin")}'
 f'<sc-if value="{{{{ t.also }}}}" hint-placeholder-val="{{{{ false }}}}">{chip("off", "{{ t.alsoText }}", False)}</sc-if></div></sc-if>'
 f'</li></sc-for></ul></sc-if>'
 f'</div></div></div>')
add("Play.dc.html", "▶ Prototype · type, switch sides, Add", 390, 844, play_body, inter=True)
BOARDS["Play.dc.html"] = BOARDS["Play.dc.html"] + (play_script,)

# ---------------- write ----------------
layout = [
 ("Main.dc.html", 0, 0), ("Play.dc.html", 1680, 0), ("B7-Box-phone.dc.html", 2150, 0), ("B8-Box-desktop.dc.html", 4230, 0),
 ("B9-Tile-price.dc.html", 0, 1620), ("B1-Large-list.dc.html", 1958, 1620), ("B2-Query.dc.html", 3916, 1620),
 ("B3-No-results.dc.html", 0, 3340), ("B4-Hidden-pick.dc.html", 1958, 3340), ("B6-Scrolled.dc.html", 3916, 3340),
 ("B5-Switch-sides.dc.html", 0, 5060), ("X1-Filters-in-sheet.dc.html", 3580, 5060), ("X2-Price-in-Add-row.dc.html", 4760, 5060),
]
boards, order = {}, []
for name, x, y in layout:
    b = BOARDS[name]
    title, w, h, body, inter = b[:5]
    script = b[5] if len(b) > 5 else ""
    open(os.path.join(P, name), "w").write(page(title, w, h, body, script=script))
    ent = {"x": x, "y": y, "w": w, "h": h, "title": title}
    if inter: ent["is_interactive"] = True
    boards[name] = ent; order.append(name)
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-28T19:40:00Z"}, "title": "Trade picker search", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
