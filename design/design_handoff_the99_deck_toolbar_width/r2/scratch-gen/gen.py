import json, html
B = {k: f"art/{k}.jpg" for k in json.load(open("/home/user/canvas2/blobs.json"))}
S = json.load(open("/home/user/canvas2/sizes.json"))
OUT = "design/design_handoff_the99_deck_toolbar_width/r2/"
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



# ---------- R2 · 768 ----------
body = stack("Window 768 · toolbar 654 px (the md floor)", [
  fig("b2-768", "Shipped (#3665) · main’s wrap", "Three lines, 133 px: the tab well; the note and act cluster; the reading cluster. The hairline that divides acting from reading hangs at the end of line 2 after Lock cards.", 768, "Shipped"),
  fig("p2-768", "This round · three lines (N1)", "The 880 band’s own rule carried down: the act cluster keeps the last line, and the reading cluster, which can’t sit beside the well under 692 px, wraps under it. Line 1 tab well 311. Line 2 reading cluster 361. Line 3 note + act cluster 594 of 654. Left-aligned, no hairline. 133 px: 36 px lines (the sort 40), 10 px between.", 768, "New"),
])
board("R2-At-768.dc.html", "5 · The toolbar at 768", "R2: the toolbar under 880 px. The probe’s fixture again: twelve auto cards, a draft at v10, Lock cards, All filter.", body, 900, 1450)

body = stack("Keep all asking and Lock cards at 768", [
  fig("b2-768-ask", "Shipped · Keep all asking", "Note 186 + 8 + the question 460 = 654: 0 px spare at the floor, so a third count digit wraps the question inside the cluster. The hairline starts line 3.", 768, "Shipped"),
  fig("p2-768-ask", "This round · Keep all asking (N3)", "Under 700 px the note stands down with Lock cards while Keep all asks (addendum F3’s rule). The question has 194 px spare; the note comes back with the answer.", 768, "New"),
  fig("p2-768-lock", "This round · Lock cards mode", "Done keeps Lock cards’ 116 px box on line 3. Nothing moves.", 768),
])
board("R2-States.dc.html", "6 · The act cluster’s other states at 768", "Under Shopping, Lock cards and the view well are absent: the reading cluster (277) fits beside the well and the act cluster (470) takes line 2. With no auto cards and no draft, only Lock cards (116) is on line 2.", body, 900, 2050)

body = stack("From 994 down to the phone", [
  fig("p2-994", "Window 994 · toolbar 880 · two lines", "The shipped 880 band, unchanged. 82 px.", 994),
  fig("b2-880", "Window 880 · toolbar 766 · shipped: three lines", "Under #3665’s 880 floor the row falls back to main’s wrap, though the well and the reading cluster (692) fit.", 880, "Shipped"),
  fig("p2-880", "Window 880 · toolbar 766 · this round: two lines (N2)", "The two-line rule runs down to 700 px, so 814 to 993 windows draw like 1024. 82 px.", 880, "New"),
  fig("p2-814", "Window 814 · toolbar 700 · two lines", "The lowest width where line 1 holds well + reading with 8 px for a third count digit.", 814),
  fig("p2-767", "Window 767 · the phone’s rows (N5)", "Below md the app is the phone layout: tab bar for the rail, full-width well, 44 px controls, Keep and Clear take their phone labels, the note leaves the toolbar. Unchanged.", 767),
  fig("p2-640", "Window 640 · the phone’s rows", "Well 608 wide; Keep 12, Clear auto · 12, Lock cards with the view well at the right edge; By type/By role and the sort. 182 px.", 640),
])
board("R2-Range.dc.html", "7 · 994 down to 640", "Where each cluster sits as the window narrows, and where the phone takes over.", body, 1114, 3600)

body = sect("The rule under 880", calls([
 ("N1","654–699 px · three lines","Windows 768 to 813. The 880 band’s rule, unchanged in kind: line 1 the tab well, line 2 the reading cluster (it can’t sit beside the well under 692), line 3 the act cluster with the note at its head. Clusters stay whole and left-aligned. 133 px."),
 ("N2","700–879 px · two lines","Windows 814 to 993. #3665 drew main’s three-line wrap here though line 1 fits: the two-line band’s floor moves from 880 to 700 (692 plus room for a third count digit). Same drawing as 1024: well … reading cluster, then the act cluster. 82 px."),
 ("N3","Keep all asking under 700","The note stands down with Lock cards while the question is open (F3’s rule). 194 px spare at 654 instead of 0."),
 ("N4","Why three lines at 768","No two clusters share a 654 line: well + reading 692, well + act 925, reading + act 965 (without the note 692, 731, 771). Two lines would need shorter labels, which this round keeps. No hairline under 1,180, as the 880 band already does."),
 ("N5","Phone handover","At the md breakpoint, unchanged: 768 is the last desktop width, 767 is the phone’s rows."),
 ("N6","1,180 and up","Unchanged: the 1,320 note line (4 px) and Keep all asking at 1,186 (13 px)."),
])) + sect("Tab order", calls([
 ("All desktop bands","DOM order","All, Shopping, Stats, Notes → Keep all → Clear all auto → Lock cards → By type/By role → sort → view well. The note is text, not a stop."),
 ("Two and three lines","Visual differs","The act cluster draws last (order-last), so Tab goes from the well to the act line and then back up to the reading controls: one line back at 700–1,179 (as #3665 ships), two lines down at 654–699. Keeping DOM order means the act cluster stays reachable straight after the tabs, as on one line."),
 ("Phone","Unchanged","Same DOM order; the view well draws at the right of the act row."),
])) + sect("Sizes", calls([
 ("Tab well","311 × 36","All 65 · Shopping 99 · Stats 60 · Notes 64"),
 ("Act cluster","594 × 32","note 186 · Keep all 12 105 · Clear all auto · 12 163 · Lock cards 116, 8 px gaps"),
 ("Reading","361 × 40","By type/By role 154 · Name · A–Z 113 · view well 74, 10 px gaps"),
 ("Toolbar","654 × 133","at 768; 700 × 82 at 814; 766 × 82 at 880; 880 × 82 at 994; phone 608 × 182 at 640"),
])) + sect("Build", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px"><code>group-toggle.tsx</code> only: <code>ACT_OWN_LINE</code> and <code>HAIRLINE_ONE_LINE</code> lose their 880 lower bound (<code>md:@max-[1180px]/deckbar:…</code>), and the note takes <code>md:@max-[700px]/deckbar:hidden</code> while Keep all asks. Probe: T1b gains 880 (two lines); new T1c at 768: three lines, act cluster last, no hairline.</p>') + sect("Reading of the brief", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px">“640 to 879” read as the toolbar below the 880 line: toolbar widths 654 to 879, windows 768 to 993. A 640 window is under md, so it is the phone layout, drawn on board 7.</p>')
board("R2-Main.dc.html", "R2 · The toolbar under 880", "Hugh’s follow-up: #3665 holds 768 no worse than main, which is three lines with a stray hairline. This round draws everything under 880 on purpose: two lines down to 700, three at 654–699, the phone below 768.", body, 1500, 2200)
print("ok")
