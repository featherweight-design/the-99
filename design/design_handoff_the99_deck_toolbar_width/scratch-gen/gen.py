import json, html
B = {k: f"art/{k}.jpg" for k in json.load(open("/home/user/canvas/blobs.json"))}
S = json.load(open("/home/user/canvas/sizes.json"))
OUT = "design/design_handoff_the99_deck_toolbar_width/"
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

# ---------- 1300 ----------
body = stack("Desktop · 1300 (toolbar 1186 px)", [
  fig("b-1300", "Shipped · wraps", "Tab well 311 + cluster 594 (draft note 186, Keep all 105, Clear all auto 163, Lock cards 116) + reading cluster 361, plus gaps and the hairline: 1,307 px against 1,186. The reading cluster drops to a second line on its own, and the hairline is left dangling at the end of line 1.", 1300, "Shipped"),
  fig("p-1300", "This round · one line (W3)", "The draft note steps out of the toolbar, as it already does on a phone. 1,113 px on one line, 73 px spare. The draft is still said where it is shown: the caption over the list (<i>the brass rule marks the 1 row you have changed</i>) and the group’s <i>1 changed, not yet committed</i>. Nothing shortens and nothing moves into a menu.", 1300, "New"),
])
board("At-1300.dc.html", "1 · The toolbar at 1300", "The probe’s fixture: twelve auto cards, a draft at v10 with one change, Lock cards on, All filter. Every frame is the real page rendered from main with the proposal applied.", body, 1420, 1450)

# ---------- 1024 ----------
body = stack("Desktop · 1024 (toolbar 910 px)", [
  fig("b-1024", "Shipped · wraps", "The same 1,307 px against 910: the reading cluster falls to line 2 and the act cluster to line 3, right-aligned under nothing.", 1024, "Shipped"),
  fig("p-1024", "This round · two lines (W4)", "Broken between the clusters on purpose. Line 1: the tab well, then grouping, sort and the view well pushed right, as on one line. Line 2: the act cluster, left under the well, with the draft note back at its head since the line has room. No hairline: the line break divides acting from reading.", 1024, "New"),
])
board("At-1024.dc.html", "2 · The toolbar at 1024", "Same fixture. Below the 1,180 px toolbar width (about a 1,294 px window) the act cluster takes its own line, down to the phone layout at 768.", body, 1144, 1450)

# ---------- ladder ----------
body = stack("Across the desktop range", [
  fig("p-1440", "1440 · one line with the note (W2)", "Toolbar 1,326 px: the note fits, so it stays, exactly as shipped.", 1300),
  fig("p-1280", "1280 · two lines (W4)", "Toolbar 1,166 px, under 1,180. The probe printed 1280 as about 5 px over; it now draws two lines by rule rather than by accident.", 1280),
  fig("p-1180", "1180 · two lines", "", 1180),
  fig("p-900", "900 · two lines", "Line 1 holds 311 + 361 px at every width down to 768.", 900),
])
board("Range.dc.html", "3 · The three bands", "One rule by the toolbar’s own width: one line with the note from 1,320, one line without it from 1,180, two lines below.", body, 1420, 2560)

# ---------- states ----------
body = stack("Keep all’s question and the Lock cards mode", [
  fig("p-1300-ask", "1300 · Keep all asking", "The question (460 px) replaces Keep all, Clear all auto and Lock cards, as shipped. It still fits one line with 13 px spare, which is why the two-line band starts at 1,180 rather than 1,140.", 1300),
  fig("p-1300-lock", "1300 · Lock cards mode", "Done keeps Lock cards’ 116 px box; Keep all and Clear all auto stay in place, disabled. Same line.", 1300),
  fig("p-1024-ask", "1024 · Keep all asking", "Line 2 holds the note and the question.", 1024),
  fig("p-1024-lock", "1024 · Lock cards mode", "", 1024),
])
board("States.dc.html", "4 · The act cluster’s other states", "Under Shopping, Lock cards and the view well are absent and the same bands apply. With Stats or Notes open every list tool steps aside, unchanged.", body, 1420, 2560)

# ---------- Main ----------
body = sect("The rule", calls([
 ("W1","Fit by the toolbar’s width","A container query on the toolbar (<code>@container/deckbar</code>), the way decklist rows already fold by their own width. Three bands, desktop only; every class is <code>md:</code>-scoped so the phone keeps its rows."),
 ("W2","≥ 1,320 px","One line, draft note in, as shipped. A 1440 window lands here."),
 ("W3","1,180 – 1,319 px","One line; the draft note steps out of the toolbar (the phone’s rule). The caption over the list and the group notes still say the draft. 1300 lands here: 1,113 of 1,186 px."),
 ("W4","< 1,180 px","Two lines, broken between clusters, never inside one. Line 1: tab well … grouping, sort, view well. Line 2: the act cluster, left-aligned, note back at its head. The hairline is not drawn. 1280 and 1024 land here."),
 ("W5","What does not change","No label shortens and nothing moves into a menu. Keep all’s question, the Lock cards mode, Shopping and the Stats/Notes panels keep their shipped behaviour inside these bands (board 4)."),
 ("W6","Probe","T1 keeps asserting one line at 1300. Add T1b: at 1024 and 1280, every act control on line 2 and every reading control on line 1, tops within 6 px per line. Print the band at 1440."),
])) + sect("Widths measured on the render", calls([
 ("Tab well","311 px","All 53 · Shopping 2 | Stats · Notes (your page read 325, likely larger counts)"),
 ("Act cluster","594 px","note 186 · Keep all 12 105 · Clear all auto · 12 163 · Lock cards 116, 8 px gaps"),
 ("Reading cluster","361 px","By type/By role 154 · Name · A–Z 113 · view well 74"),
 ("Toolbar","1,186 / 910","at 1300 / 1024 windows (nav rail and page padding take 114)"),
])) + sect("Copy", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px">No new strings.</p>') + sect("Questions", calls([
 ("Q1","vN in the middle band","Between 1,180 and 1,319 nothing on screen names v10; the caption and group notes say what changed but not against which version (the phone is the same today). Recommend accepting it."),
 ("Q2","The 1,320 line","Your measured row (325 + 587 + 363 + gaps) is 1,316, so a 1440 window keeps the note with 4 px to spare; a three-digit All count could push one deck over at exactly that width. Recommend 1,320 so 1440 keeps the note; 1,340 is the safe number if you prefer 1440 to drop it."),
]))
board("Main.dc.html", "Fit the deck page toolbar on desktop",
  "At 1300 the toolbar wraps to two rows because Stats and Notes joined the tab well and the draft note joined the act cluster, and no handoff said what gives when they don’t fit. This round draws one rule for the desktop range: the draft note steps out first, then the act cluster takes its own line. Phone unchanged.",
  body, 1500, 1900)
print("ok")
