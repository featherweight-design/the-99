# Phone Update collection door (2026-12-04): writes the canvas boards (/_blob urls) or the repo copies (art/).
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
 ("U1", "<b>The icon leaves the strip.</b> The phone strip is the five tabs and <b>Add +</b>, alone at its trailing edge. Today the strip is 403 px wide at 390, so it scrolls sideways and Add + is cut off at 360."),
 ("U2", "<b>The door is the Add cards sheet's first row</b>, where the phone's upload row has lived since 2026-10-09 (&quot;the strip has no room for the upload, so it lives here&quot;). With cards in, the row reads <b>Update collection</b>: the desktop head's name, and the row's whole accessible name. Refresh icon, accent text, &#8250;, 52 px tall, full sheet width. It opens /collection/replace as it does today."),
 ("U3", "<b>Tabs stay equal.</b> The phone floor of a filled strip's tab drops from 7 px a side to 2 px; the shares, not the padding, space the tabs. Measured: five tabs at 63 px each at 390 and 57 px at 360, Add + 54, no sideways scroll. Today they run 42 to 65 px. Every tab is 47 px tall, over the 44 floor. Commanders (4 tabs) and About (not filled) are unchanged."),
 ("U4", "<b>No collection, or emptied to zero.</b> The strip draws no trailing control, as built (desktop draws none either). The page's Upload a file tile is the door. Opened from there, the sheet's row keeps <b>Have a file? Upload it instead</b>, because there is nothing yet to update."),
 ("U5", "<b>As built elsewhere.</b> The row shows while the sheet's list is empty; once a card is on the list, or a search shows results, it gives way, as today. Desktop head keeps its Update collection and Add cards buttons."),
]
main = head("Phone door into Update collection",
  "The bare refresh icon in the phone Collection strip goes. The door becomes the Add cards sheet's first row, named Update collection. Every frame is the real app built from main 782e51e with scratch-gen/proposal.diff applied.")
calls = "\n".join(rule(c, t) for c, t in CALLS)
main += row(panel("Recommended: a row in the Add cards sheet", calls, 760), panel("390 px, today and after", row(
  fig("base-cards-390", 390, 560, "Today", "Icon between Wishlist and Add +. The strip scrolls; tabs 42 to 65 px.", after=False, show_w=300),
  fig("prop-cards-390", 390, 560, "After", "Five equal tabs, Add + at the end.", show_w=300), gap=24)), gap=32)
main += row(panel("The sheet, today and after", row(
  fig("base-sheet-390", 390, 844, "Today", "The same row reads Have a file? Upload it instead.", after=False, show_w=300),
  fig("prop-sheet-390", 390, 844, "After", "It reads Update collection, over the precon row.", show_w=300), gap=24), 760),
  panel("Other candidates, briefly", "\n".join([
  '<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA"><b>B. A line in the page head.</b> The phone has no head line today; this adds one (counts, updated date, Update collection) above the strip: one tap, but 44 px more chrome on every Collection tab and a second place for figures the Cards list already shows.</p>',
  '<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA"><b>C. A control in the app header.</b> The header is the shell&#39;s, the same on every page; a Collection-only icon there is a new pattern, sits among search, ? and the avatar, and is still a bare icon.</p>',
  row(fig("prop-candB-390", 390, 560, "B", "Head line, dashed: the door.", show_w=250, t="CANDIDATE"),
      fig("prop-candC-390", 390, 560, "C", "Header icon, dashed.", show_w=250, t="CANDIDATE"), gap=20),
  '<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA"><b>Why A.</b> It is the shipped pattern (Hugh, 2026-10-09), the sheet is where a phone reader changes their collection, it adds no chrome, and the door gets its name in words rather than an icon.</p>'])), gap=32)
main += h2("Open questions")
main += '<p style="margin:0;font-size:14px;line-height:1.7;color:#C9CDDA;max-width:1400px"><b>Q1.</b> The door is one press further away than today&#39;s icon (Add +, then the row). Recommend accept: the icon was unnamed and off-screen at 360. <b>Q2.</b> The Collection tour&#39;s Add cards stop says nothing about updating from a file. Recommend leave the tour copy as is.</p>'
main += h2("Desktop, as built")
main += fig("prop-desk-1280", 1280, 420, "1280 px", "Unchanged: Update collection and Add cards in the head.", show_w=1100)
files["Main.dc.html"] = page("Phone Update collection door", 1600, 3000, main)

def phone(wd):
  h = 844 if wd == 390 else 780
  sh = head(f"Phone at {wd} px", "With cards in, no collection, and emptied to zero.")
  sh += h2("With cards in")
  sh += row(fig(f"prop-cards-{wd}", wd, 560, "Cards tab", "Five equal tabs, Add + at the trailing edge."),
            fig(f"prop-sheet-{wd}", wd, h, "Add + pressed", "Update collection is the sheet's first row; Precons under it."),
            *( [fig("prop-wish-390", 390, 560, "Wishlist tab", "The strip is the same on every tab.")] if wd == 390 else [fig("base-cards-360", 360, 560, "Today at 360", "Add + is cut off and the strip scrolls.", after=False)] ))
  sh += h2("No collection, and emptied to zero")
  sh += row(fig(f"prop-none-{wd}", wd, h, "No collection", "Cards, Proxies, Wishlist; no trailing control. Upload a file is the door."),
            fig(f"prop-emptied-{wd}", wd, h, "Emptied, History kept", "History shows; same body, same door."),
            fig(f"prop-nonesheet-{wd}", wd, h, "Add cards from the empty page", "The row keeps Have a file? Upload it instead."))
  return page(f"Phone {wd}", 1500, 2300, sh)
files["Phone-390.dc.html"] = phone(390)
files["Phone-360.dc.html"] = phone(360)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1600, "h": 3000, "title": "Main · recommendation, candidates, desktop"},
 "Phone-390.dc.html": {"x": 1680, "y": 0, "w": 1500, "h": 2300, "title": "Phone 390"},
 "Phone-360.dc.html": {"x": 3260, "y": 0, "w": 1500, "h": 2300, "title": "Phone 360"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T22:50:00Z"}, "title": "Phone Update collection door", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
