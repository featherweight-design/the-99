# What's what at every seat count (2026-12-04): writes the boards for the canvas (/_blob urls) or the repo (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys

mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js" if mode == "canvas" else "../support.js"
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1100px">{sub}</p>
</div>'''

def fig(key, w, h, label, cap, show_w=None):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{sw}px;flex:none">
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:18px;border:1px solid #262A35">
<figcaption style="display:flex;flex-direction:column;gap:6px">
<p style="margin:0;font:600 15px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{label}</p>
<p style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</p>
</figcaption>
</figure>'''

def row(*figs):
    return '<div style="display:flex;gap:48px;align-items:flex-start">' + "\n".join(figs) + "</div>"

def para(t, c="#B1B6C7", size=15):
    return f'<p style="margin:0;font-size:{size}px;line-height:1.6;color:{c}">{t}</p>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w):
    return f'''<section style="width:{w}px;box-sizing:border-box;flex:none;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''

files = {}

# ---- Main
main_left = row(
    fig("was-s3-p664", 390, 664, "Shipped · 3 seats, 390 × 664", "Safari's bars leave a 664 px board, so the canvas scales to 0.79 but the labels keep their size. Eleven labels and the header card pile up in the two 120 px sides, leaders cross, and the header lands on Your sheet and the badges."),
    fig("ww-s3-p664", 390, 664, "This round · the same board", "The strip's seven buttons carry pins 1–7. Rows 1–6 sit in the left card, and 7–10 in the right card with the intro at its foot. Life keeps its callout. End turn (8), Your sheet (9) and What's on you (10) didn't have room for a callout, so they're pinned."),
)
why = panel("The pick: one list card and numbered pins", "\n".join([
    para("Chosen over a layout that scales. Beside a phone's 56 px strip there's about 140 px of width, whether you put a label there or a card. Labels also have to sit at their control's height: seven of them in slots 46 to 60 px apart. A card needs one free run, so it holds the same words without crowding."),
    para("A pin sits on its control's own ring, so it needs no leader. At most four leaders are left, all on your panel, and on a phone usually only Life's."),
    para("The same rule places the card above a tablet's row strip and beside a phone's or an upright tablet's column. Phone and tablet ship together."),
    para("No new copy. Each row is the control's name plus its shipped line (short on a phone, long on a tablet). The intro moves to the card's foot. Copy review needs nothing new, though the strings stay placeholders, as Q3 said.", "#959AAD", 14),
]), 560)
rules = panel("Placement rule (replaces call 6)", "\n".join([
    rule("G1", "Nothing overlaps. No label, card or pin covers a cutout that isn't its own, another label, a card or a pin. No leader crosses a cutout that isn't its own, a label or another leader."),
    rule("G2", "The strip's zone: the strip plus a pin's width either side. No callout or card goes in it."),
    rule("G3", "Callouts first, in the order Life, End turn, Your sheet, What's on you, inside your panel. A callout that can't meet G1 there is pinned and joins the list after the strip."),
    rule("G4", "The card takes the free run beside the strip, on the side away from your panel first. The first of these that fits is used: one card with the intro (1, 2, then 3 columns); one without; two cards split across the strip (rows 1–k left or above); the same with dense rows (the name runs into its line); one card per free run, in reading order; last, one dense card whose list scrolls (phones under about 600 px tall)."),
    rule("G5", "A pin sits on its control's ring, facing its card. Off the strip, it takes the nearest of eight points on the ring that's clear of every other ring, pin, card and callout."),
    para("Type: names 15 px phone and 16 px tablet; lines 13 and 14 px; pins 22 and 26 px (accent fill, ink digits, as End turn). Callouts go up to the same sizes (were 13 / 12 on a phone). The guide may use the whole board, letterbox bars included. Calls 1–5 and Q1–Q3 are unchanged.", "#959AAD", 14),
]), 560)
audit = panel("Audit · all 18 layouts, real build, mid-game", "\n".join([
    para("Phones at 390 × 844, 740 and 664, and 375 × 560. Tablets at 1180 × 820, 1024 × 768 and upright 820 × 1180. G1 held on every one."),
    para("Phones at 844 and 740: two cards (3-side: one two-column card). At 664: two dense cards, and 5 seats flow into three or four. At 560: 3-end fits two dense cards, and the other eight get the scrolling card. Tablets: one card, three columns landscape and one column upright.", "#959AAD", 14),
]), 560)
main = head("What's what at every seat count", "Hugh's report: the phone guide is unreadable at three seats. This round replaces the eleven labels with one list card and numbered pins, and replaces call 6 with a rule that keeps every label, card, pin and leader clear of every other. Each frame here is the real tracker with the proposed guide built in (proposal.diff), measured and placed live.") + \
    '<div style="display:flex;gap:56px;align-items:flex-start">' + main_left + '<div style="display:flex;flex-direction:column;gap:24px">' + why + rules + audit + "</div></div>"
files["Main.dc.html"] = (page("What's what at every seat count", 1600, 1560, main), 1600, 1560, "Main · the pick and the rule")

# ---- Seats boards
CAPS = {
    2: ("Face to face. Rows 1–7 on the left beside their pins and 8–10 on the right. End turn (8) is on Colin's panel, so it's pinned.",
        "Dense rows: the name runs into its line. Same two cards.",
        "One card above the strip in three columns. Every callout fits in your panel. End turn on Colin's panel is pin 8."),
    3: ("One at the end. Two cards, five rows each. The intro sits at the second card's foot. Life keeps its callout; End turn (8), Your sheet (9) and What's on you (10) are pinned.",
        "The board Hugh reported. Rows 1–6 on the left, 7–10 on the right. Nothing touches.",
        "End turn on your panel has no room for a callout, so it's pinned (8). The rest keep their callouts."),
    4: ("Two and two (setup's default for four). Your panel is the lower left, so its pins face the cards and Life keeps its callout.",
        "Too tight for Life's callout, so Life, Your sheet and What's on you are pinned (9–11) after End turn (8, on Max's panel), and the rows go dense.",
        "Two and two. One three-column card over the far pair."),
    5: ("Three and two. End turn on Max's panel cuts the right side short, so the rows go dense: 1–6 left, 7–10 right.",
        "The tightest board: four short cards flow down the left, then the right, in reading order (G4.5). Still nothing touches.",
        "Three and two. The same card as four seats."),
    6: ("Three and three. Two cards, five rows each.",
        "Dense rows. Rows 1–6 left, 7–11 right. Your panel's callouts don't fit, so they're pinned too (9–11).",
        "Three and three. What's on you doesn't fit beside 380 px panels, so it's pinned (9)."),
}
LAY = {2: ("Face to face", "Face to face"), 3: ("One at the end", "One at the end"), 4: ("Two and two", "Two and two"), 5: ("Three and two", "Three and two"), 6: ("Three and three", "Three and three")}
x = 0
y0 = 1680
for i, n in enumerate([2, 3, 4, 5, 6]):
    c844, c664, ct = CAPS[n]
    body = head(f"{n} seats", f"Default layouts: phone {LAY[n][0]}, tablet {LAY[n][1]}. Mid-game from the Menu: you (Chris, Sai) carry commander damage and poison, so What's on you shows. 390 × 664 is the board Safari leaves on a 390 × 844 phone.") + row(
        fig(f"ww-s{n}-p844", 390, 844, "Phone · 390 × 844", c844),
        fig(f"ww-s{n}-p664", 390, 664, "Phone · 390 × 664", c664),
        fig(f"ww-s{n}-t", 1180, 820, "Tablet · 1180 × 820", ct),
    )
    files[f"Seats-{n}.dc.html"] = (page(f"What's what · {n} seats", 2180, 1200, body), 2180, 1200, f"{n} seats · phone 844, phone 664, tablet")

edges = head("Edges", "The same rule on the boards the seat counts don't reach.") + row(
    fig("ww-e-up4", 820, 1180, "Upright tablet · 820 × 1180, 4 seats", "The strip becomes a column, and one one-column card sits beside it, away from your panel. Every callout fits.", 560),
    fig("ww-e-se4", 375, 560, "Small phone · 375 × 560, 4 seats", "An iPhone SE with Safari's bars. Nothing fits whole, so one dense card takes the tallest free run and its list scrolls (G4.6). The only board that scrolls."),
    fig("ww-e-side3", 390, 844, "Phone · 3 along one side", "The strip runs down the right edge, so the card takes the wide left side in two columns."),
)
files["Edges.dc.html"] = (page("What's what · edges", 1600, 1220, edges), 1600, 1220, "Edges · upright tablet, small phone, 3 along one side")

os.makedirs(out, exist_ok=True)
for name, (html, w, h, t) in files.items():
    open(os.path.join(out, name), "w").write(html)

# canvas.json: Main, then the seat boards in a row under it, then Edges.
boards = {}
boards["Main.dc.html"] = {"x": 0, "y": 0, "w": 1600, "h": 1560, "title": files["Main.dc.html"][3]}
boards["Edges.dc.html"] = {"x": 1680, "y": 0, "w": 1600, "h": 1220, "title": files["Edges.dc.html"][3]}
yy = 1680
xx = 0
for i, n in enumerate([2, 3, 4, 5, 6]):
    k = f"Seats-{n}.dc.html"
    boards[k] = {"x": (i % 2) * 2260, "y": 1680 + (i // 2) * 1320, "w": 2180, "h": 1200, "title": files[k][3]}
order = ["Main.dc.html", "Seats-2.dc.html", "Seats-3.dc.html", "Seats-4.dc.html", "Seats-5.dc.html", "Seats-6.dc.html", "Edges.dc.html"]
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T15:00:00Z"}, "title": "Life tracker · What's what at every seat count", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", len(files), "boards to", out)
