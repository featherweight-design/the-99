import json, html
import os
B = {f[:-4]: "art/" + f for f in os.listdir(os.path.dirname(os.path.abspath(__file__)) + "/../art")}
S = json.load(open(os.path.dirname(os.path.abspath(__file__)) + "/sizes.json"))
OUT = os.path.dirname(os.path.abspath(__file__)) + "/../"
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

# ---------- desktop ----------
body = stack("Today vs this round at 768", [
  fig("b2-768", "Today (main, R2 as built in #3681) · three lines, 133 px", "The tab well, then the note and the act cluster, then the reading cluster. When the toolbar scrolls under the tab bar, the bar copies the well and overflows (R3).", 768, "Today"),
  fig("r6-768", "This round · one toolbar line, switch in the tab bar", "The switch sits in the tab bar on its own row under the tabs (it doesn’t fit beside them at this width). The toolbar is two clusters on one 40 px line: 12 auto ▾ and Lock cards left, By type, sort and the view well right. The draft note is on the caption line.", 768, "New"),
]) + stack("Wider", [
  fig("r4-1024", "1024 · one line, 314 px spare", "Same two clusters, same line. The bar is one row: tabs left, switch right.", 1024),
  fig("r4-1300", "1300 · one line", "The width R1 started from. Nothing steps out, nothing wraps.", 1300),
  fig("r4-1440", "1440", "", 1440),
])
board("R4-Desktop.dc.html", "11 · Desktop, 1440 down to 768", "Fixture as before: twelve auto cards, a draft at v10 with one change, Lock cards available, All. Every frame is the real page with the proposal applied.", body, 1560, 3300)

# ---------- scrolled ----------
body = stack("Scrolled into the list", [
  fig("r4-768-down", "768 · scrolled", "The bar stays where it was: tabs, then the switch. Nothing appears or grows on scroll, because nothing is copied. The toolbar scrolls away with the list, as it does today.", 768),
  fig("r4-1300-down", "1300 · scrolled", "One row, 59 px, the same as at the top of the page.", 1300),
])
board("R4-Scrolled.dc.html", "12 · The tab bar while scrolling", "The switch’s one home is the tab bar, so the copied well, the scroll-under test and R3’s growing bar are gone.", body, 1420, 1700)

# ---------- menu ----------
body = rowfig("The 12 auto menu at 1024", [
  fig("r4-1024-menu", "Open", "The deck ⋯ menu’s panel and 38 px rows, under the trigger: Keep all 12, then Clear all auto · 12. Same labels as today.", 640),
  fig("r4-1024-ask", "Keep all asks", "The question replaces the rows inside the panel, with Keep them and Cancel. It never needs toolbar width again, and Lock cards stays put.", 640),
]) + rowfig("Lock cards and Shopping", [
  fig("r4-1024-lock", "Lock cards mode", "Done keeps its 116 px box; 12 auto ▾ is disabled in place, as Keep all and Clear all auto are today.", 640),
  fig("r4-1024-shop", "Shopping", "Lock cards and the view well are absent, as shipped; 12 auto ▾ stays left, grouping and sort right.", 640),
])
board("R4-Menu.dc.html", "13 · 12 auto ▾ and the act cluster’s states", "Keep all and Clear all auto move behind one trigger worded like the group headings (7 auto). Clear still acts at once with its receipt; Keep all still asks first.", body, 1440, 1300)

# ---------- phone ----------
body = rowfig("Phone", [
  fig("r4-390", "390 · two toolbar rows", "Tab bar: tabs, then the switch full width (as the phone’s bar already draws it). Toolbar: 12 auto ▾, Lock cards … view well; then By type / By role and the sort. 116 px, a row less than today. The note sits under the caption.", 390),
  fig("r4-390-sheet", "12 auto ▾ opens the deck menu’s sheet", "Head 12 auto, 50 px rows, full labels (the phone’s short Keep 12 / Clear auto · 12 retire).", 390),
  fig("r4-390-ask", "Keep all asks in the sheet", "The full question with 44 px answers. Back or Cancel returns to the rows.", 390),
  fig("r4-390-lock", "Lock cards mode", "", 390),
]) + rowfig("Between phone and desktop", [
  fig("r4-640", "640", "The phone’s rows at a wider window.", 640),
  fig("r4-767", "767", "The last phone width. At 768 the desktop line takes over (board 11).", 767),
])
board("R4-Phone.dc.html", "14 · Phone", "Same switch, same menu, same note placement as desktop: one layout idea at every width.", body, 1880, 2050)

# ---------- main ----------
body = sect("The redesign", calls([
 ("D1","The switch lives in the tab bar","All · Shopping · Stats · Notes sits in the tab bar on Your deck, right of the tabs, on one row wherever the two fit. Only when they don’t does the switch take its own row, left-aligned under the tabs like the phone’s (bar 59 px, or 103 px stacked; board 15). Phone: its own full-width row under the tabs, as today (119 px). It is always there, so it is never copied: <code>PinnedDeckWell</code> becomes the switch itself (it takes the tablist ids), and the toolbar’s <code>SegmentedSwitch</code>, <code>useToolbarScrolledUnderBar</code> and <code>data-toolbar-group</code> go."),
 ("D2","The toolbar is two clusters on one line","Left: 12 auto ▾ and Lock cards (215 px). Right: By type / By role, sort, view well (361 px). 596 px needed, 654 available at 768, so it is one line at every desktop width. The W and N bands, the hairline and every <code>@container/deckbar</code> rule retire."),
 ("D3","12 auto ▾","The group headings’ own words (<code>auto.groupCount</code>). Desktop: the deck ⋯ menu’s anchored panel, 38 px rows. Phone: the deck ⋯ menu’s bottom sheet (<code>DeckMenuSheet</code>), 50 px rows. Rows: Keep all 12, Clear all auto · 12. Clear acts at once with its receipt; Keep all asks inside the panel or sheet. Absent at 0; disabled in Lock cards mode and while a write runs, as today."),
 ("D4","The draft note moves to the caption line","“1 of these differs from v10” sits right-aligned on the line that says “the brass rule marks the 1 row you have changed”, at every width (the phone wraps it under). vN is always on screen, which settles R1’s Q1."),
 ("D5","Tab order","Tabs, switch, 12 auto ▾, Lock cards, grouping, sort, view well. The DOM order is the visual order at both widths."),
 ("D6","What this replaces","R1 W2–W4, R2 N1–N3 (built in #3681) and R3’s mirrored well, which was never built. Every <code>@container/deckbar</code> band, the hairline and <code>NOTE_WHILE_ASKING</code> come out."),
])) + sect("Measured on the render", calls([
 ("Act cluster","215 px","12 auto ▾ 91 · Lock cards 116 · 8 px gap"),
 ("Reading cluster","361 px","unchanged"),
 ("Toolbar","40 px tall","one line from 1440 down to 768; phone 116 px (two rows)"),
 ("Tab bar","59 / 103 / 119","one row / switch on its own row / phone. Your widths (tabs 468 + switch 325) take two rows below a ~937 window"),
])) + sect("Copy", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px">No new strings. The phone-only <code>keepAllMobile</code>, <code>clearAllMobile</code> and <code>keepAllConfirmMobile</code> fall out of use, because the sheet has room for the full labels.</p>') + sect("Questions", calls([
 ("Q1","The bar changes height between tabs","Under the fit width, Your deck’s bar is 103 px and the other tabs’ is 59, so switching tabs moves the page by 44 px. Recommend accepting it: it is the switch’s own row, and the phone already does the same."),
 ("Q2","The trigger’s words","12 auto ▾ reuses the heading clause (7 · 7 auto) and needs no new copy. Recommend it over a new label such as Auto cards."),
]))
board("R4-Main.dc.html", "R4 · Redesign the deck toolbar", "Hugh: three rounds of fitting widths kept running into the next problem. This round takes the switch out of the toolbar for good and folds Keep all and Clear all auto behind one trigger, so what’s left fits on one line at every desktop width.", body, 1500, 2300)

body = sect("What changed after your notes", calls([
 ("E1","One row wherever it fits; stacked, left-aligned, only when it can’t","The bar’s row is <code>justify-between</code> and wraps: tabs left, switch right on one row; when they don’t fit, the switch drops to its own row and starts under “Your deck” (a lone item on a justify-between line sits at the start). No breakpoint, so it holds one row as long as the real widths allow: the fixture (369 + 22 + 311) down to an ~824 window, your account (468 + 22 + 325) down to ~937. Below that, and on every phone, the tabs alone fill the row, so one row can’t happen there without dropping or shrinking labels. Bar 59 px, 103 px stacked."),
 ("E2","Phone: only the app’s tab bar stays while you read (approved)","Scrolling down, the header, the deck tab bar and now the Add a card bar all step away; only the 74 px app tab bar stays, so the list gets 770 of 844 px. Today the Add a card bar stays too and the list gets 703. Scrolling up brings all three back (header 79, deck bar 119, Add a card 67), as today. Focus inside the Add a card bar keeps it up while you type. Same hook and 6 px slack as the deck tab bar."),
])) + stack("Desktop", [
  fig("r6-768", "768 · the switch under the tabs", "Tabs, then the switch on its own row, both from the same left edge. Toolbar unchanged, one line.", 768, "New"),
  fig("r6-830", "830 · one row", "Tabs 369 + 22 + switch 311 = 702 fit the 708 px row.", 830),
  fig("r6-820", "820 · stacked", "6 px short, so the switch takes its own row under the tabs.", 820),
]) + row("Phone, scrolled into the list", [
  fig("r5-390-away", "Scrolling down · reading", "Only the app tab bar. The Add a card bar slides down behind it.", 390, "New"),
  fig("r5-390-up", "First scroll up", "The deck tab bar and the Add a card bar come back (the app header comes back above them on a real phone; this render has no header).", 390),
], 40)
board("R4b-Notes.dc.html", "15 · After review: 768 and phone height", "Hugh’s two notes: the stacked bars at 768 looked off, and on a phone the sticky chrome left too little room for cards.", body, 1100, 4500)
print("ok")
