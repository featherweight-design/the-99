# Colorless pip R1 (2026-12-08): writes the canvas boards (/_blob urls) or the repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SIZES = json.load(open(os.path.join(HERE, "..", "art", "sizes.json")))  # repo: ../art; project files: ../art too
SUPPORT = "./support.js"
def src(k): return BLOB[k] if mode == "canvas" else f"art/cp-{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"

def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="{SUPPORT}"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:32px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

def head(t, sub):
    return f'''<div style="display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{t}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1300px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, label, cap, show_w):
    w, h = SIZES[key]
    sh = round(h * show_w / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:8px;width:{show_w}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{tag(label)}</div>
<img src="{src(key)}" alt="{label}" style="width:{show_w}px;height:{sh}px;display:block;border-radius:12px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.5;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=32):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1300px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def table(rows, hdr):
    th = "".join(f'<th style="text-align:left;font:600 12px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD;padding:8px 10px;border-bottom:1px solid #262A35">{c}</th>' for c in hdr)
    trs = "".join("<tr>" + "".join(f'<td style="vertical-align:top;font-size:13px;line-height:1.5;color:#C9CDDA;padding:8px 10px;border-bottom:1px solid #1B1E27">{c}</td>' for c in r) + "</tr>" for r in rows)
    return f'<table style="border-collapse:collapse;width:100%"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>'

SURF = [
 ("col", "Collection › Cards", "/collection", "filter-bar.tsx (wide), filter-sheet.tsx (phone) via ColourControl", "Cards with an empty colour identity", "Yes", "Colorless (was 1 color)"),
 ("rack", "Commanders (Discover lanes)", "/commanders", "rack/filter-rack.tsx, rack/filter-sheet.tsx via ColourControl", "Colorless commanders (Kozilek, Karn, Traxos…)", "No, as today", "Colorless"),
 ("decks", "Decks", "/decks", "decks-view.tsx (wide), deck-filter-sheet.tsx (phone), ColourPips", "Decks whose commander (and partner) identity is empty", "No, as today", "Colorless"),
 ("precons", "Commander precons", "/decks/precons", "precons/precon-list-view.tsx, ColourPips inline", "Precons whose commanders' union is empty (none ship today)", "No, as today", "Colorless"),
 ("pick", "Precons I own (pick)", "/decks/precons?pick", "precons/precon-pick-view.tsx, ColourPips inline", "Same rule as the list", "No, as today", "none (no chips here)"),
 ("sets", "Set page", "/sets/[code]", "sets/set-grid-view.tsx (wide row + phone sheet) via ColourControl", "The set's colourless cards (artifacts, lands, Eldrazi)", "Yes", "Colorless"),
 ("spares", "A friend's Spares", "/friends/[id] Spares tab", "social/spares-chassis.tsx via ColourControl", "Spares with an empty identity (Sol Ring, Signets)", "Yes", "Colorless (was 1 color)"),
 ("intake", "Help me choose", "/commanders/choose", "intake/intake-form.tsx via ColourControl", "Colorless commanders only", "No, as today", "none (caption instead)"),
]
STATE_CAP = {
 "rest": "Nothing lit. ◇ sits sixth, after Green, same size, same ground, full strength.",
 "on": "◇ lit: the accent ring, as any pip. Any and Exactly grey in place (both mean the same for the empty identity).",
 "swap": "◇ was lit, then White pressed: White lights and ◇ goes out in the same frame. Any/Exactly wake.",
 "dead": "Nothing here is colourless: ◇ takes the .42 disabled dimming and reads “Colorless, no matches”, as the five do.",
 "chip": "The active-filter chip names it: Colorless, with the faint dot the precon rows already use for colourless.",
}
STATE_LABEL = {"rest": "UNSELECTED", "on": "◇ SELECTED", "swap": "◇ THEN A COLOUR", "dead": "ZERO MATCHES", "chip": "ACTIVE CHIP"}

def main():
    zoom = row(*[fig(f"zoom-{s}", STATE_LABEL.get(s, s.upper()), "", 320) for s in ["rest", "on", "swap", "dead"]], gap=20)
    grey = row(*[fig(f"zoomgrey-{s}", STATE_LABEL.get(s, s.upper()) + " · GREY", "", 320) for s in ["rest", "on", "swap", "dead"]], gap=20)
    inv = table([[s[1], s[2], s[3], s[4], s[5], s[6]] for s in SURF], ("Surface", "Route", "Component", "◇ keeps", "Disables at zero", "Chip"))
    body = "\n".join([
        head("Colorless pip in every colour filter · R1b", "Hugh's ask, 12-07: players must be able to filter colorless cards. Every WUBRG pip row in the app gets a sixth pip, ◇ Colorless. Drawn from the real components with the proposal applied (390 and 1300). Desktop and Phone boards show every surface in every state."),
        h2("Calls"),
        rule("P1", "<b>◇ stands alone.</b> Pressing ◇ puts any lit colours out; pressing a colour puts ◇ out. Every surface keeps what carries <i>every</i> lit colour, and nothing carries White and no colour at once, so a mixed selection could only ever empty the list. The swap is local state: it answers in the same frame (press class Instant, nothing to refuse)."),
        rule("P2", "<b>With ◇ lit, Any / Exactly grey in place</b>, exactly as with nothing lit, and keep their value. Both read the same for the empty identity. No Exactly chip while ◇ is on. The rack's box border still lights, because a colour filter is on."),
        rule("P3", "<b>The pip is Scryfall's {C} symbol</b>, already in public/mana and the sprite, and already the app's colourless mark (Tokens handoff rows, precon rows). Sixth after Green, same size, ring and dimming as the five. It reads as colourless without colour: a hollow diamond on a plain ground, where the five are sun, drop, skull, fire, tree (grey row below). Named “Colorless” to a screen reader."),
        rule("P4", "<b>Colorless means an empty colour identity, everywhere.</b> Every one of these filters already reads identity, so identity and card filters agree: a colourless commander, a deck led by one, and a card like Sol Ring, Command Tower or Kozilek's {C} spells. Not included: devoid cards with coloured costs and artifacts with a coloured ability, whose identity has a colour. On card surfaces the ◇ list includes the colourless lands."),
        rule("P5", "<b>Count:</b> the mobile Color ▾ panel was retired by the filter chassis (the pips lead each Filters sheet), so no surface prints a per-colour count. ◇'s count feeds what the five's does: the sheet's “n of N match”, its Show button, the live announcement, and the zero-match dimming where a surface has it (Collection, Set page, Spares)."),
        rule("P6", "<b>Chip:</b> “Colorless”, never “1 color”, with the --fg-faint dot the precon Announced rows already draw for colourless. Surfaces that name a single colour (Commanders, Decks, Precons, Set page) just say Colorless."),
        rule("P7", "<b>Precons phone row:</b> six 44px pips take 314 of 326px, so Sort joins the search row (search · sort · view well), as /decks' phone row has it. Under 390px the pips step to 40 at 8 gaps (280 of 296), the Precons-pick row too."),
        rule("P8", "<b>URL:</b> ◇ is C in each route's colour param (c=C, colour=C, colors=C). A hand-typed mix keeps the colours and drops ◇."),
        rule("P9", "<b>Help me choose</b> caption with ◇ lit: “Only colorless commanders.”"),
        rule("P10", "<b>Selected reads louder (Hugh, 12-08).</b> The lit ring was a 2px accent shadow tight on the pip, so it sat on the pip's own ground, where the theme accents measure only 1.0–2.8:1. It now stands 2px off the pip on the page ground (4.5–9.4:1 in all six themes), and a lit pip carries the app checkbox's accent ✓ badge at four-thirty (11px on desktop, 17px on the sheet). Desktop gap 6→10 so rings don't touch. Same change in ColourPips, so every surface gets it. Before/after in every theme on the Selected board."),
        h2("The pip at 44px", "Phone sheet row, real render. The grey row is the same pixels with colour removed: ◇ is told apart by its glyph, and lit by the ring, not by hue."),
        zoom, grey,
        h2("Surface inventory", "Every mount of ColourPips or ColourControl in src (8). The brief's list plus Precons I own and Help me choose, found by search."),
        inv,
        h2("Gaps for engineering", "Full list in the README. Proposal diff written against main 5c2ac11."),
        rule("G1", "Help me choose ranking: rank.ts filters through filterByColors, which now reads ◇; confirm the read’s pool query does not pre-filter by colour server-side."),
        rule("G2", "Precons Announced group: filterAnnounced reads ◇; its filterEarly and filterSlots (posted lists) still need the same helper."),
        rule("G3", "Tests that count five pips (colour-pips.test, color-filter.test, chips tests) and the parse tests move to six."),
        rule("G4", "No press-registry row covers the colour pips yet: add one (Instant, local state + mirrorUrl)."),
    ])
    return page("Colorless pip · Main", 1560, 3000, body)

THEMES = ["amonkhet", "kamigawa", "ixalan", "phyrexia", "eldraine", "kaldheim"]
def selected():
    parts = [head("Selected · every theme", "Hugh, 12-08: the lit ring is hard to see, in most themes. Same pips lit (White and Red on the sheet; Blue, Red, Green on the desktop row) before and after, in each of the six themes. After: ring held off the pip on the page ground, plus the ✓ badge.")]
    for t in THEMES:
        parts.append(h2(t.capitalize()))
        parts.append(row(fig(f"th-{t}-p-base", "PHONE · TODAY", "", 330), fig(f"th-{t}-p-prop", "PHONE · NEW", "", 330),
                         fig(f"th-{t}-d-base", "DESKTOP · TODAY", "", 340), fig(f"th-{t}-d-prop", "DESKTOP · NEW", "", 340), gap=24))
    return page("Colorless pip · Selected", 1560, 1900, "\n".join(parts))

def desktop():
    parts = [head("Desktop · 1300", "Each surface's real filter row at 1300. Frames run unselected, ◇ selected (with its chip), ◇ then a colour, and zero matches where that surface dims a pip today.")]
    for k, name, route, *_ in SURF:
        states = [s for s in ["rest", "on", "swap", "dead"] if f"{k}-d-{s}" in SIZES]
        parts.append(h2(f"{name}", route))
        parts.append(row(*[fig(f"{k}-d-{s}", STATE_LABEL[s], STATE_CAP[s], 700) for s in states], gap=40))
    return page("Colorless pip · Desktop", 1560, 4400, "\n".join(parts))

def phone():
    parts = [head("Phone · 390", "The page with ◇ on and its chip, then the Filters sheet (or the inline row) unselected, ◇ selected, ◇ then a colour, and zero matches where that surface dims a pip today.")]
    for k, name, route, *_ in SURF:
        states = [s for s in ["chip", "rest", "on", "swap", "dead"] if f"{k}-p-{s}" in SIZES]
        parts.append(h2(f"{name}", route))
        parts.append(row(*[fig(f"{k}-p-{s}", STATE_LABEL[s], STATE_CAP[s], 300) for s in states], gap=32))
    return page("Colorless pip · Phone", 1760, 5800, "\n".join(parts))

os.makedirs(out, exist_ok=True)
files = {"Main.dc.html": main(), "Selected.dc.html": selected(), "Desktop.dc.html": desktop(), "Phone.dc.html": phone()}
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T01:40:00Z"}, "title": "Colorless pip in every colour filter", "launch": {"view": "canvas"}, "pages": [],
       "boards": {"Main.dc.html": {"x": 0, "y": 0, "w": 1560, "h": 3000, "title": "Main · calls, the pip, surface inventory, gaps, selected"},
                  "Selected.dc.html": {"x": 0, "y": 3080, "w": 1560, "h": 1900, "title": "Selected · today vs new in all six themes"},
                  "Desktop.dc.html": {"x": 1640, "y": 0, "w": 1560, "h": 4400, "title": "Desktop 1300 · every surface, every state"},
                  "Phone.dc.html": {"x": 3280, "y": 0, "w": 1760, "h": 5800, "title": "Phone 390 · every surface, every state"}},
       "order": ["Main.dc.html", "Selected.dc.html", "Desktop.dc.html", "Phone.dc.html"], "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
