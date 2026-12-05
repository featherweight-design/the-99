# D5 synopsis modal heads (2026-12-05): writes the canvas boards (/_blob urls) or the repo copies (art/).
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1300px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, w, h, label, cap, show_w=None, t=None):
    sw = show_w or w
    sh = round(h * sw / w)
    lab = (tag(t) if t else "") + f'<p style="margin:0;font:600 14px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p>'
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{lab}</div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1300px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;min-width:30px;text-align:center;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''

def para(t):
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA;max-width:1400px">{t}</p>'

ANSWER = "<b>All three modals share one drawn head, and the commander art stays on all three.</b> The head is the Overview modal's (8.5): the kicker, the Overview title and the close, then the commander's art band fading into the sheet. Each modal keeps its own shipped kicker line; nothing else about the head differs."
CALLS = [
 ("H1", "<b>One head, the Overview modal's atoms.</b> ModalChrome's eyebrow head (accent mono kicker over the Overview title, close at right) and the same ArtBand under it (150px desktop, 112px phone, fading into the sheet). No new head is drawn."),
 ("H2", "<b>Each kicker is its modal's shipped line.</b> Versions: <i>version 3 &#183; committed Nov 18, 2026</i>. Precon: <i>Mutant Menace &#183; written for the precon list</i>. It moves into the head at both widths, so the desktop header aside and the phone's faint line at the top of the body both go, as 8.5 did for the Overview."),
 ("H3", "<b>Versions draws the version's own commander</b>: the one it was committed with, not the deck's current one, so an old version opened after a commander change shows the commander that list was built on."),
 ("H4", "<b>Precon draws the box's face commander, from the precon's own printing</b> (the edition the page shows, Collector's when that is open). It is the catalog's art, never the reader's copy, so a box commander that is not in the collection changes nothing: the band draws the same. The precon page's head thumbs already work this way."),
 ("H5", "<b>No art: the band is left out.</b> If the face commander's printing has no art crop, the next head commander's is used (a pair); if none has one, the head is the kicker and title alone and the body starts under it, exactly as the Overview modal does today without art. No placeholder, no box art, no reserved space. The commander card beside the paragraph also drops, as shipped."),
 ("H6", "<b>Below the head, nothing changes.</b> The Versions record line stays the body's first line, under the band. Section headings and order are the walkthrough follow-ups' (closed), untouched."),
 ("H7", "<b>The landing's precon card opens the same modal</b>, so it gets the head too, from the crop that card already draws. Its teaser footer is unchanged."),
]
ENG = [
 ("E1", "fetchVersionSynopsis / readVersionSynopsis return the version commander's art crop (commanderArtCropUri) beside commanderOracleId; VersionOverviewLink passes it as commanderArt."),
 ("E2", "Precon page: PreconOverview takes commanderArt; open-precon-view hands it the art crop of the first head commander that has one, in the shown edition's printing. row.commanders and OpenPreconCard carry imageUri only today, so the read adds artCropUri."),
 ("E3", "VersionSynopsisModal and PreconSynopsisModal take commanderArt and pass the kicker as eyebrow; the data-testid synopsis-aside span goes (no test reads it)."),
 ("E4", "A partner pair draws the first commander's art, as the Overview modal and the deck header do."),
]
GAPS = "Not drawn, as shipped or covered above: a partner pair (E4), the Collector's Edition (same rule, its printing), the landing's precon modal (same component, H7), the version modal's states (it has only present). Body text in the fixtures was written for the drawing with cards we have art for; the precon's name and commander are real, its body is not its real Overview."

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)

SZ = {('sm-'+k): tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}
main = head("Synopsis modals &#183; the head (D5)",
  "The Versions and precon synopsis modals take the Overview modal's head. Every frame is the shipped modal built from main 4d8b6fa with the proposal patched in (scratch-gen/proposal.diff), Amonkhet theme. Section headings and order are closed (walkthrough follow-ups 8.5); this round calls only the head.")
main += panel("The answer", para(ANSWER))
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 900),
  panel("The Overview modal today (the head all three share)", row(
    fig2("sm-prop-ov-390", "Phone 390", "Shipped, unchanged.", show=250),
    fig2("sm-prop-ov-1300", "Desktop 1300", "Shipped, unchanged.", show=500), gap=20)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 900), panel("Gap report", para(GAPS)), gap=32)
files["Main.dc.html"] = ("Synopsis heads: the calls", 1900, 2000, main)

v = head("Versions &#183; Overview for this version", "Opened from a version's expanded row on the Versions tab. Fixture: HD - Ghalta stomps, version 3.")
v += row(fig2("sm-prop-ver-390", "Phone 390", "Kicker in the head, the version's commander art under it, then the record line.", t="H1&#8211;H3"),
         fig2("sm-prop-ver-1300", "Desktop 1300", "The same head in the 700 sheet.", t="H1&#8211;H3"))
v += h2("Shipped today, for reference", "Title alone in the head; the version line sits in the header aside on desktop and as a faint line at the top of the body on a phone. No art.")
v += row(fig2("sm-base-ver-390", "Phone 390, shipped", "", show=260), fig2("sm-base-ver-1300", "Desktop 1300, shipped", "", show=520))
files["Versions.dc.html"] = ("Versions synopsis modal", 1900, 2050, v)

p = head("Precon &#183; Overview", "Opened from the precon's page (View full overview) and from the landing's precon card. Fixture: Mutant Menace, face commander The Wise Mothman, not in the reader's collection.")
p += row(fig2("sm-prop-pre-390", "Phone 390", "Box commander not owned: the band still draws, from the box's printing.", t="H4"),
         fig2("sm-prop-pre-1300", "Desktop 1300", "The same head as the Overview and Versions modals.", t="H4"))
p += h2("No commander art", "The face commander's printing has no art crop and no other head commander has one: the band is left out, the head is the kicker and title. The card beside the paragraph drops too, as shipped.")
p += row(fig2("sm-prop-prena-390", "Phone 390, no art", "Head without the band; the body starts under it.", t="H5"),
         fig2("sm-prop-prena-1300", "Desktop 1300, no art", "Same rule in the 700 sheet.", t="H5"))
p += h2("Shipped today, for reference")
p += row(fig2("sm-base-pre-390", "Phone 390, shipped", "", show=260), fig2("sm-base-pre-1300", "Desktop 1300, shipped", "", show=520))
files["Precon.dc.html"] = ("Precon synopsis modal", 1900, 3050, p)


os.makedirs(out, exist_ok=True)
x = 0; boards = {}; order = []
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}; order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T01:30:00Z"}, "title": "Synopsis modal heads (D5)", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", list(files))
