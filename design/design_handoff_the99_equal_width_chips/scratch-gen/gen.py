# Equal-width filter chips (2026-12-04): writes the canvas boards (/_blob urls) or the repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys

mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js"
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"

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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1200px">{sub}</p>
</div>'''

def tag(t, on):
    c = ("#0A0B0F", A) if on else ("#C9CDDA", "#262A35")
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:{c[0]};background:{c[1]};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, w, h, label, cap, after=True, show_w=None):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{tag("AFTER" if after else "BEFORE", after)}<p style="margin:0;font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{label}</p></div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def col(*xs, gap=28):
    return f'<div style="display:flex;flex-direction:column;gap:{gap}px">' + "\n".join(xs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1200px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''

def table(rows, hdr=("Row", "Where", "Today", "With the rule")):
    th = "".join(f'<th style="text-align:left;font:600 12px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD;padding:8px 10px;border-bottom:1px solid #262A35">{c}</th>' for c in hdr)
    trs = ""
    for r in rows:
        trs += "<tr>" + "".join(f'<td style="vertical-align:top;font-size:13px;line-height:1.5;color:#C9CDDA;padding:8px 10px;border-bottom:1px solid #1B1E27">{c}</td>' for c in r) + "</tr>"
    return f'<table style="border-collapse:collapse;width:100%"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>'

CHANGED = [
    ["Type", "Collection drawer", "2 columns from 360 px, 1 column below", "2 columns at every width"],
    ["Availability", "Collection drawer", "Wraps, sized to label and count", "2 columns, count pinned right"],
    ["Set list, one per line", "Collection Set, Commanders Printed in, All themes", "Sized to the label", "Fills the column. Code and count pinned right"],
    ["Wanted, Type", "A friend's Spares drawer", "2 columns from 360 px, 1 below", "2 columns at every width"],
    ["Rarity, Ownership", "Set page drawer", "Wrap, sized to label and count", "2 columns, count pinned right (the 3.6 grid)"],
    ["Color match: Any of these, Exactly these", "Drawers on Collection, Commanders, Set page, Spares", "Sized to the label", "2 columns"],
    ["Theme match: Any of these, All of these", "Commanders drawer", "Sized to the label", "2 columns"],
    ["Availability: All, Free to build", "Commanders drawer", "Sized to the label", "2 columns"],
    ["Status, Deck state, Last played", "Decks drawer", "Wrap, sized to the label", "2 columns. Deck state has one chip, so it spans the row"],
]
SAME = [
    ["Themes", "Commanders drawer", "Already 2 columns with the count pinned right. This is where the rule comes from"],
    ["Friends, Owned", "Cart drawer", "Already 2 columns, and the Owned segments are already equal"],
    ["Quick filters, applied filter chips", "Every page", "Stay sized to their text (Hugh)"],
    ["Desktop filters", "Every page", "Desktop uses dropdown panels, not chips"],
    ["Trades", "Trade sheet, trade tab, trade rows", "No filter drawer"],
]

files = {}

# ---- Main
rules = "\n".join([
    rule("EW1", "<b>Width comes from the drawer, never from the label or the count.</b> Every chip group in a phone Filters drawer is <b>two equal columns at every phone width</b>, gap 8, each chip filling its cell. A group with one chip spans the row. A one-per-line list (Sets, Printed in, All themes) fills the column."),
    rule("EW2", "<b>Count.</b> IBM Plex Mono 11, tabular figures, pinned to the chip's right edge, so the label always starts in the same place and a count change never moves anything. A value with no matches keeps its cell, dimmed, as it does today."),
    rule("EW3", "<b>Long labels.</b> The label gives way first and truncates with an ellipsis. A count or set code never truncates. The full name stays in the chip's accessible name."),
    rule("EW4", "<b>Wrap.</b> Groups wrap two to a row, so a group of four is always two rows, whatever its counts."),
    rule("EW5", "<b>Selected.</b> Pressing a chip never changes its width. Each family keeps its on state: an accent edge on the value chips, an accent tint on the Commanders pills, the status's own color on the Decks status chips."),
    rule("EW6", "<b>Alignment.</b> Value chips start the label at the left. Two-way choices (Any of these / Exactly these) center the label, because the pair reads as one control."),
])
main = head("Equal-width chips in the Filters drawer",
            "Chips in the phone Filters drawer were sized to their label and count, so groups jagged and shifted as counts changed. This round makes one rule from the grid Collection's Type chips and the Set page's 3.6 drawing already use, and applies it to every drawer. Quick filters and applied chips on the page stay as they are. Every frame here is the real app built from main with the rule applied (proposal.diff).")
main += row(panel("The rule", rules, 760), panel("What it looks like", row(
    fig("base-col-ps", 390, 844, "Today", "Availability wraps by label and count.", after=False, show_w=300),
    fig("prop-col-ps", 390, 844, "With the rule", "Availability takes Type's grid; Color match too.", show_w=300),
    gap=24)), gap=32)
main += h2("Every row it changes", "9 drawer groups across Collection, Commanders, Decks, the Set page and a friend's Spares.")
main += table(CHANGED)
main += h2("Rows it leaves alone")
main += table(SAME, ("Row", "Where", "Why it stays"))
files["Main.dc.html"] = page("Equal-width chips in the Filters drawer", 1600, 2000, main)

# ---- Sheets (phone)
sh = head("Filters drawers", "Each phone Filters drawer at 390 px, today and with the rule. Two columns at every width, counts pinned right, long labels truncate.")
sh += h2("Collection")
sh += row(
    fig("base-col-ps", 390, 844, "Today", "Type is already two columns. Availability wraps by label, so its rows are ragged.", after=False),
    fig("prop-col-ps", 390, 844, "With the rule", "Availability takes Type's grid. Color match is two columns too."),
    fig("prop-col-ps2", 390, 844, "Counts drop to one digit", "After other filters narrow the list, every chip stays where it was. Zero-count values keep their cells, dimmed."),
    fig("prop-col-ps360", 360, 800, "At 360 px", "Two columns hold below 360 too. Today Type drops to one column there."),
)
sh += h2("Set page")
sh += row(
    fig("base-sets-p2", 390, 472, "Today, Rare on", "Rarity wraps four chips into a row of three and a row of one.", after=False),
    fig("prop-sets-p2", 390, 472, "With the rule, Rare on", "The 3.6 grid: two columns of Rarity, two of Ownership."),
    fig("prop-sets-p", 390, 472, "Rare and Missing on", "Counts change under both groups and nothing moves."),
)
sh += h2("Decks and Commanders")
sh += row(
    fig("base-decks", 390, 544, "Decks today", "Status wraps by label, Deck state is one long chip, Last played is two short ones.", after=False),
    fig("prop-decks", 390, 544, "Decks with the rule", "Two columns. Deck state has one chip, so it spans the row. Status keeps its own colors."),
    fig("base-rack", 390, 664, "Commanders today", "Themes are already two columns. Color match and Theme match are sized to their labels.", after=False),
    fig("prop-rack", 390, 664, "Commanders with the rule", "Both match pairs are two columns. A long theme name truncates and its count stays."),
)
sh += h2("One per line: Sets, Printed in, All themes")
sh += row(
    fig("base-col-sets", 390, 844, "Today", "Each row is as wide as its set name, so codes and counts land anywhere.", after=False),
    fig("prop-col-sets", 390, 844, "With the rule", "Every row fills the column. Code and count line up at the right edge."),
)
files["Sheets.dc.html"] = page("Phone sheets", 1840, 3900, sh)

boards = {
    "Main.dc.html": {"x": 0, "y": 0, "w": 1600, "h": 2000, "title": "Main · the rule and every drawer it changes"},
    "Sheets.dc.html": {"x": 1680, "y": 0, "w": 1840, "h": 3900, "title": "Filters drawers · before and after"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T15:20:00Z"}, "title": "Equal-width filter chips", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
