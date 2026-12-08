# Collection export R5 (2026-12-08): writes the canvas boards (/_blob urls) or the repo copies (art/).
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

def fig(key, w, h, label, cap, after=True, show_w=None, t=None):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{tag(t or ("AFTER" if after else "BEFORE"), after)}<p style="margin:0;font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{label}</p></div>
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

files = {}
CALLS = [
 ("X1", "<b>Desktop: Update · Export · Add cards in the head.</b> The deck header&#39;s Update · Export, &#34;collection&#34; dropped from both for room. Update is the shipped Update collection button, renamed; Export is new, with the deck Export&#39;s download mark."),
 ("X2", "<b>Phone: a ⋯ at the end of the Cards toolbar</b>, after Filters, Sort and the count (it fits at 360). The tab strip has no room. It opens the deck menu sheet with two rows, <b>Update collection</b> and <b>Export collection</b>. Phones only: from md the head&#39;s buttons show, so the ⋯ isn&#39;t drawn."),
 ("X3", "<b>Both open Export collection</b>, the deck Export dialog&#39;s chrome (560 px modal at md, bottom sheet on the phone). Counts, the file&#39;s columns, one press: <b>Download CSV</b>. Opened from the phone ⋯ with a filter or search on, it adds that the file is still the whole collection."),
 ("X4", "<b>Download CSV is a Waits press.</b> Busy edge at once, label kept, nothing dims; a second press is ignored. Past 2 s, a quiet line."),
 ("X5", "<b>Saved:</b> the line names the file. <b>Refused:</b> a MutationError line under the press, in the dialog (W1)."),
 ("X6", "<b>One file, cards and tokens together</b>, a Type column on every row."),
 ("X7", "<b>Empty collection: no door.</b> No head buttons and no toolbar, as shipped; the empty page&#39;s Upload a file is its door."),
 ("X8", "<b>The count is the one the app shows.</b> A hand-edited token count exports over the upload&#39;s, unmarked."),
]
main = head("Collection export: cards and tokens · R5",
  "R5 takes your notes on R4: desktop gets dedicated Update and Export buttons in the head; the ⋯ stays on the phone only, and its Export row loses the CSV hint. Every frame is the real Collection page, rendered from main 52e0ab5 with scratch-gen/proposal.diff. The fixture holds 14 cards and 10 tokens. Copy is DRAFT for copy-review.")
main += row(panel("Calls", "\n".join(rule(c, t) for c, t in CALLS), 700),
  panel("The doors", col(
    fig("ex5-rest-1300", 1300, 860, "Desktop head", "Update, Export, Add cards.", show_w=740),
    row(fig("ex5-rest-390", 390, 844, "Cards, phone", "⋯ at the end of row B.", show_w=230),
        fig("ex5-menu-390", 390, 844, "⋯ pressed", "The deck menu sheet, two rows.", show_w=230),
        fig("ex5-open-390", 390, 844, "Export collection", "The export sheet.", show_w=230), gap=16), gap=24)), gap=32)
main += h2("Open questions")
main += '<p style="margin:0;font-size:14px;line-height:1.7;color:#C9CDDA;max-width:1400px"><b>Q1.</b> The phone ⋯ shows on Cards only, not Sets, Proxies, History or Wishlist. Recommend accept: Cards is the collection itself. <b>Q2.</b> A Copy to clipboard press beside Download, like the deck dialog? Recommend no. <b>Q3.</b> Set codes in capitals? Recommend yes; the upload reads either.</p>'
files["Main.dc.html"] = page("Collection export", 1640, 2000, main)

P390 = [("rest", "At rest", "⋯ after the count."), ("menu", "⋯ pressed", "Update collection, Export collection."), ("open", "Export collection", "The export sheet."), ("filtered", "With a search on", "The file is still everything."), ("busy", "Download pressed", "Busy edge, label kept."), ("slow", "Past 2 s", "The big-collection line."), ("saved", "File saved", "The line names the file."), ("refused", "Refused", "MutationError under the press."), ("empty", "Empty collection", "As shipped: no toolbar, no ⋯.")]
D1300 = [("rest", "At rest", "Update, Export, Add cards."), ("open", "Export pressed", "The export modal."), ("busy", "Download pressed", "Busy edge, label kept."), ("slow", "Past 2 s", "The big-collection line."), ("saved", "File saved", "The line names the file."), ("refused", "Refused", "MutationError under the press."), ("empty", "Empty collection", "As shipped: no head buttons.")]
st = head("Every state, phone and desktop", "The real Collection page at 390, 1300 and 360.")
st += h2("Phone, 390")
st += row(*[fig(f"ex5-{k}-390", 390, 844, l, c, show_w=300) for k, l, c in P390], gap=28)
st += h2("Desktop, 1300")
st += row(*[fig(f"ex5-{k}-1300", 1300, 860, l, c, show_w=640) for k, l, c in D1300], gap=28)
st += h2("Phone, 360")
st += row(fig("ex5-rest-360", 360, 780, "Row B at 360", "Filters, Sort, count and ⋯ fit.", show_w=300), fig("ex5-menu-360", 360, 780, "⋯ pressed at 360", "The same sheet.", show_w=300), gap=28)
files["States.dc.html"] = page("Export states", 2900, 4000, st)

COLS = [("Type", "Card or Token. New: the upload ignores it."), ("Name", "The card's or token's name, as Cards shows it."), ("Set code", "In capitals, as printed (Q3)."), ("Collector number", "As stored: 31, 12a, &#9733;."), ("Quantity", "The count Cards shows. A hand-edited token count wins over its upload's (X8)."), ("Foil", "normal, foil or etched: the words the upload reads. Tokens are always normal (the app keeps no token finish)."), ("Condition", "Only when the upload had one; blank otherwise."), ("Scryfall ID", "The exact printing. Every token row has one: the upload knows a token only by it (G3).")]
fl = head("What the file holds", "One row per holding: cards first, then tokens, each by name. Headers are ones the upload already reads, so the file uploads back as it is. Drawn as a spreadsheet opens it; column order is engineering&#39;s call.")
fl += row(fig("ex-file-1100", 1100, 420, "the-99-collection-2026-12-08.csv", "Two Treasure rows: two printings held. Sol Ring twice: a normal and an etched copy.", show_w=1100, t="FILE"),
  panel("Each column, in player terms", "\n".join(rule(a, b) for a, b in COLS), 820), gap=32)
fl += row(fig("ex-file-hand-1100", 1100, 420, "A hand-edited count", "Zombie: uploaded as 10, set to 12 in Edit copies. The file says 12, as the Cards tile does, with nothing marking it.", show_w=1100, t="FILE"),
  panel("Not in the file", '<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">Wishlist, proxies, decks, History, prices and spares. The file is what you own, which is what the upload makes. Emblems and art-series cards are never in the collection, so never here.</p>', 820), gap=32)
files["File.dc.html"] = page("Export file", 2100, 1400, fl)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1640, "h": 2000, "title": "Main · calls and placement"},
 "States.dc.html": {"x": 1720, "y": 0, "w": 2900, "h": 4000, "title": "States · 390 and 1300"},
 "File.dc.html": {"x": 0, "y": 4120, "w": 2100, "h": 1400, "title": "The file"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T16:30:00Z"}, "title": "Collection export", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
