import json, html
B = json.load(open("/home/user/canvas5/blobs.json")); B = {k: v for k, v in B.items()}
S = json.load(open("/home/user/canvas5/sizes.json"))
OUT = "/home/user/canvas5/project/"
FONTS = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
E = html.escape

def fig(key, title, cap, w, tag=None):
    sw, sh = S[key + ".jpg"]; h = round(sh * w / sw)
    t = f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:{"#E0A86A" if tag=="NEW" else "#959AAD"};text-transform:uppercase">{tag}</span>' if tag else ""
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{w}px;flex:none">
<img src="{B[key]}" alt="{E(title)}" style="width:{w}px;height:{h}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="display:flex;flex-direction:column;gap:6px">{t}
<p style="margin:0;font:600 15px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{E(title)}</p>
<p style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</p>
</figcaption></figure>'''

def row(label, figs, gap=40):
    return f'''<div style="display:flex;flex-direction:column;gap:16px"><h2 style="margin:0;font:700 19px 'Chakra Petch',sans-serif;color:#C9CDDA;letter-spacing:.02em">{label}</h2>
<div style="display:flex;gap:{gap}px;align-items:flex-start">{"".join(figs)}</div></div>'''

def board(name, title, lede, body, w, h):
    src = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{E(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:36px">
<div style="display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{E(title)}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1200px">{lede}</p>
</div>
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
    open(OUT + name, "w").write(src)

def calls(rows):
    tr="".join(f'<tr><td style="padding:10px 14px 10px 0;vertical-align:top;font:600 13px \'IBM Plex Mono\',monospace;color:#E0A86A;white-space:nowrap">{a}</td><td style="padding:10px 14px 10px 0;vertical-align:top;font-weight:600;color:#E6E8F0;width:260px">{b}</td><td style="padding:10px 0;vertical-align:top;color:#B1B6C7;line-height:1.55">{c}</td></tr>' for a,b,c in rows)
    return f'<table style="border-collapse:collapse;font-size:14px;width:100%">{tr}</table>'
def sect(t, inner):
    return f'<div style="display:flex;flex-direction:column;gap:12px;padding:22px 26px;border:1px solid #262A35;border-radius:14px;background:#0F1116"><h2 style="margin:0;font:700 20px \'Chakra Petch\',sans-serif;color:#E6E8F0">{t}</h2>{inner}</div>'

def stack(label, figs): return row(label, figs, 40).replace("display:flex;gap:40px;align-items:flex-start","display:flex;flex-direction:column;gap:36px;align-items:flex-start")

def rowfig(label, figs): return row(label, figs, 40)

body = stack("Stats open", [
  fig("g-stats-1440", "1440", "The switch shows Stats in the tab bar. The toolbar row keeps one thing: the provenance line, now left-aligned at the page’s content edge (it hung right beside the well before).", 1440, "New"),
  fig("g-stats-1024", "1024", "", 1024),
  fig("g-stats-768", "768", "The tab bar stacks (R4); the row below is the same single line.", 768),
]) + stack("Notes open, with notes", [
  fig("g-notesn-1440", "1440", "“2 open · newest first”, the same treatment.", 1440, "New"),
  fig("g-notesn-1024", "1024", "", 1024),
  fig("g-notesn-768", "768", "", 768),
]) + rowfig("Notes open, no notes · the row goes away", [
  fig("g-notes-1024", "1024", "Notes draws no provenance line with nothing open, so the toolbar row isn’t drawn at all: the panel starts under the tab bar.", 1024, "New"),
])
board("A-Panels.dc.html", "16 · Stats and Notes open (G1)", "Addendum to R4. Fixture as before: twelve auto cards, a draft at v10, two open notes where noted.", body, 1560, 4200)

body = rowfig("Phone · 390", [
  fig("g-stats-390", "Stats", "The provenance line keeps its row (it wraps to two lines), with the toolbar’s 16 px sides and its hairline below.", 390, "New"),
  fig("g-notesn-390", "Notes, with notes", "", 390),
  fig("g-notes-390", "Notes, none", "No row: no empty strip between two hairlines (today’s render draws one).", 390, "New"),
])
board("A-Phone.dc.html", "17 · Stats and Notes on the phone", "Same rule as desktop: the provenance line is the row, or there is no row.", body, 1440, 1900)

body = rowfig("Shopping", [
  fig("g-shop-1024", "Shopping with a changed row in it · 1024", "The note joins Shopping’s caption line, right-aligned, as on All. It counts the changed rows Shopping shows (the caption’s own figure), so “these” is true of this list.", 1024, "New"),
  fig("g-shop-390", "390", "The phone wraps it under the caption, as on All.", 390, "New"),
]) + rowfig("Shopping with no changed row in it", [
  fig("g-shop0-1024", "1024 · no caption, no note", "The draft changed Polyraptor, which isn’t on Shopping: neither line draws. Saying “1 of these differs” over a list that holds none would be false.", 1024),
]) + rowfig("The stale frame (gap 3)", [
  fig("g-768-down", "768 scrolled · reshot", "Left-aligned, as r6-768 and the README say. The R4 board’s r4-768-down was rendered before board 15’s fix and is replaced.", 768),
])
board("A-Note.dc.html", "18 · The draft note outside All (G2) and the 768 frame (G3)", "Stats and Notes don’t show the note: it was part of the list tools that step aside for a panel (as shipped), and neither panel lists rows that could differ.", body, 1560, 2400)

body = sect("The calls", calls([
 ("G1","Stats or Notes open: the row keeps the provenance line","With the switch in the tab bar, the toolbar row holds only the panel’s provenance line (<code>deckStatsCopy.segment.provenance</code>, <code>deckNotesCopy.head.provenance</code>). It stays, left-aligned at every width (<code>md:ml-auto</code> comes off), at its shipped size. With no line to show (Notes with no open notes) <code>GroupToggle</code> returns nothing, so there is no empty strip. Boards 16–17."),
 ("G2","The draft note","All: R4’s caption line, unchanged. Shopping: on Shopping’s caption line, right-aligned, counting the changed rows on Shopping (<code>toolbarNote(markedOnScreen, pendingVersion)</code>); with none on it, no caption and no note. Stats and Notes: no note, as today (it stepped aside with the list tools). Phone wraps it under the caption. Board 18."),
 ("G3","768 stacked switch: left-aligned","Your build is right. <code>r4-768-down.jpg</code> predates the fix; replaced by <code>g-768-down.jpg</code>."),
])) + sect("Copy", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px">No new strings: existing provenance keys and <code>pending.toolbarNote</code> / <code>changeListCaption</code>.</p>')
board("A-Main.dc.html", "R4 addendum · two undrawn states", "Hugh’s gaps in PR #3684: the toolbar row with Stats or Notes open, where the draft note shows outside All, and one stale frame.", body, 1500, 1100)
print("ok")
