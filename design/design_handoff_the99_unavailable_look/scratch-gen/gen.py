# Unavailable look (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html
mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"
def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1500px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px;white-space:nowrap">{t}</span>'

def fig(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    sw = show or w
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
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1500px">{sub}</p>' if sub else ""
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
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'
boards, order = {}, []
def emit(name, title, w, h, body, x, y):
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}
    order.append(name)

THEMES = [("amonkhet", "Amonkhet"), ("kamigawa", "Kamigawa"), ("ixalan", "Ixalan"), ("phyrexia", "Phyrexia"), ("eldraine", "Eldraine"), ("kaldheim", "Kaldheim")]


def table(headers, rows, widths):
    th = "".join(f'<th style="text-align:left;padding:10px 12px;font:600 12px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD;border-bottom:1px solid #262A35;width:{w}px">{h}</th>' for h, w in zip(headers, widths))
    trs = ""
    for r in rows:
        trs += "<tr>" + "".join(f'<td style="vertical-align:top;padding:10px 12px;font-size:13.5px;line-height:1.55;color:#C9CDDA;border-bottom:1px solid #1C1F29">{c}</td>' for c in r) + "</tr>"
    return f'<table style="border-collapse:collapse;width:100%;table-layout:fixed"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>'


# ---------------- Unavailable button and checkbox look (R1, 2026-12-08) ----------------
main = head("Unavailable buttons and checkboxes dim",
    "Hugh&#8217;s call, 2026-12-08: the app has one look for &#8220;can&#8217;t press this yet&#8221;, and it is a dim. The dashed outline that shipped in #3791 is retired everywhere: a dim is the convention people already read as off, and a dashed edge already means &#8220;add here&#8221; in this app (the Who&#8217;s playing guest row). Waiting is unchanged: full opacity and the busy edge, never a dim. Every frame is rendered from main at 8406e772 (left) and main with the proposal diff (right), using the real <code>PrimaryButton</code>, <code>GhostButton</code>, <code>Checkbox</code> and <code>OptInCheckbox</code>.")
main += row(panel("The ruling", "".join([
    rule("D1", "<b>Unavailable is one dim: the whole control at 0.5.</b> Fill, border, label and icon fade together, nothing moves, and hover changes nothing. It&#8217;s still native <code>disabled</code>, and any shipped reason line stays beside it."),
    rule("D2", "<b>Colour comes off first.</b> Accent means &#8220;in use&#8221; and danger means &#8220;this destroys&#8221;, and neither is true of a button you can&#8217;t press. An accent or danger fill goes to the bone fill, and accent or danger text goes to --fg, then the dim. Every unavailable control ends up at the same contrast and reads the same."),
    rule("D3", "<b>A checkbox dims with its words.</b> The box and the label beside it both go to 0.5, ticked or not, and the row loses its pointer."),
    rule("D4", "<b>Waiting never dims.</b> A CTA that&#8217;s waiting keeps its look at full opacity with aria-busy and the busy edge (K1), as shipped. A control that is waiting must not use native disabled, or it would dim."),
    rule("D5", "<b>Filter values and tracker controls take the same dim, 0.5</b> (one dim, round 2; they were 0.42 and 35&#8211;60% in #3795). See the One dim board."),
]), w=900), panel("CTA or not", "".join([
    para("<b>A CTA sends or commits something:</b> primary and secondary buttons, accent buttons, text presses, form submits, tag and plate presses, toast actions."),
    para("<b>A non-CTA sets a value or a view:</b> checkboxes and toggles, steppers, filter values (pip, option, chip), life tracker controls."),
    para("Both kinds dim when unavailable. The split only decides which controls can wait: a CTA waits with the busy edge, and a non-CTA is Instant, except a filter value while its rows arrive and the tracker result&#8217;s Undo (#3795)."),
]))) 
main += h2("Unavailable look by control type", "This is the table in <code>docs/agents/pending-pattern.md</code>. Contrast is the worst case across the six themes, on --bg, --surface and --elevated.")
main += table(["Control", "CTA?", "Unavailable", "Label contrast while dim"], [
    ["Primary button (bone fill)", "Yes", "Whole button 0.5; hover holds the rest fill", "3.8:1 on its own fill; fill 3.4:1 on the ground"],
    ["Accent or danger filled button", "Yes", "Goes to the bone fill, then 0.5", "3.8:1 (left in accent it would be 2.0:1)"],
    ["Secondary button (outlined)", "Yes", "Whole button 0.5; border and label hold through hover", "3.4:1"],
    ["Text press", "Yes", "Ink to --fg, underline off, then 0.5", "3.4:1 (accent text left coloured 1.9:1, danger 1.7:1)"],
    ["Checkbox and its label", "No", "Box and label 0.5, ticked or not", "2.97&#8211;3.12:1 on its --fg-body label (under 3:1 in Eldraine and Kaldheim); box edge 2.1&#8211;2.2:1"],
    ["Stepper at a floor or ceiling", "No", "Its pad 0.5", "3.4:1"],
    ["Filter value (pip, option, chip)", "No", "Whole value 0.5 (was 0.42)", "2.97&#8211;3.12:1 on a --fg-body name"],
    ["Life tracker control", "No", "Whole control 0.5 (was 35&#8211;60%)", "3.4:1"],
], [300, 70, 520, 520])
main += row(panel("AA", "".join([
    para("WCAG 2.2 exempts inactive controls from 1.4.3 (text) and 1.4.11 (non-text), so no dim here fails AA. Hugh asked for labels that stay readable rather than ghosted, so 0.5 was picked as the lowest dim where a --fg (bone) label still clears 3:1 on every theme and ground (Kaldheim 3.37:1). A --fg-body label (option and chip names, checkbox labels) lands at 2.97&#8211;3.12:1: just under 3:1 in Eldraine and Kaldheim (2.97:1), visibly the same as its neighbours, and exempt. It is left as is: no new colour, and the words a player must read sit in the reason line, which never dims (4.5:1 or better)."),
    para("D2 exists for contrast too. Left in its own colour at 0.5, an accent fill&#8217;s label falls to 2.0:1 in Phyrexia, accent text to 1.9:1 and danger text to 1.7:1. Taken to bone first, they all match the primary button."),
]), w=900), panel("Q1", rule("Q1", "<b>Settled in round 2:</b> one dim, 0.5, everywhere. See the One dim board.")))
main += h2("At a glance &#183; desktop 1300", "The real primitives on --surface. Main as shipped on the left, proposed on the right. On main, the accent button is a hand-rolled control with no unavailable look of its own, so it&#8217;s drawn with the shipped filled form.")
main += row(fig("ul-base-sp-1300", "Shipped (K5 dashed)", "", show=900), fig("ul-prop-sp-1300", "Proposed (dim)", "", "D1 D2 D3", show=900))
emit("Main.dc.html", "Unavailable look", 2000, 2120, main, 0, 0)

fr = head("Frames", "Phone 390 and desktop 1300. The New folder dialog is a real surface: with no name typed, Create is unavailable (<code>folder-create-dialog.tsx</code>).")
fr += h2("New folder, nothing typed")
fr += row(fig("ul-base-dlg-1300", "Desktop, shipped", "", show=428), fig("ul-prop-dlg-1300", "Desktop, proposed", "Create at 0.5.", "D1", show=428),
          fig("ul-base-dlg-390", "Phone, shipped", "", show=390), fig("ul-prop-dlg-390", "Phone, proposed", "", "D1", show=390))
fr += h2("The primitives &#183; phone 390")
fr += row(fig("ul-base-sp-390", "Shipped", "", show=390), fig("ul-prop-sp-390", "Proposed", "", "D1&#8211;D4", show=390))
fr += h2("All six themes, proposed", "Each theme&#8217;s accent comes off when the control is unavailable (D2).")
fr += row(*[fig(f"ul-prop-th-{k}", n, "", show=300) for k, n in THEMES], gap=24)
emit("Frames.dc.html", "Frames", 2000, 4450, fr, 2080, 0)


# ---------------- One dim value (R2, 2026-12-08) ----------------
CT = [("Amonkhet","3.39","4.20","3.04","1.91","2.17","5.65"),("Kamigawa","3.46","4.31","3.03","1.89","2.15","5.67"),("Ixalan","3.31","4.08","3.12","1.93","2.20","5.79"),
      ("Phyrexia","3.41","4.26","3.03","1.85","2.12","5.83"),("Eldraine","3.28","4.04","2.97","1.91","2.17","5.35"),("Kaldheim","2.81","3.37","2.97","1.96","2.22","5.24")]
od = head("One dim: 0.5, everywhere",
    "Round 2. The filter panel put a 0.42 option beside a 0.5 control on one surface (#3798 Q1). Ruling: the app has <b>one</b> unavailable dim, 0.5, on every control that dims: buttons and checkboxes (#3798), and filter values and life tracker controls (#3795), which move from 0.42 and 35&#8211;60%. Two values would only read as intentional if they meant different things, and they don&#8217;t: both say &#8220;can&#8217;t press this now&#8221;. 0.42 vs 0.5 is too close to see as a signal, but far enough to look like a mistake side by side. Frames are main with #3798&#8217;s diff (left, two values) and with this round&#8217;s diff on top (right, one value).")
od += row(panel("Why 0.5 and not 0.42", "".join([
    rule("O1", "<b>0.5 keeps every dimmed --fg label at 3:1 or better.</b> At 0.42 Kaldheim&#8217;s falls to 2.81:1. Dimmed text is an inactive component, so 4.5:1 doesn&#8217;t apply, but 3:1 keeps it readable rather than ghosted."),
    rule("O2", "<b>Still clearly off.</b> At 0.5 a zero-count option sits well below the live ones (Creature reads 13&#8211;15:1 at full ink)."),
    rule("O3", "<b>The chassis&#8217; other greyed controls take the same dim.</b> The panel&#8217;s Clear with nothing picked (drawn in --border-dashed ink, 1.3&#8211;1.6:1), Clear all filters with nothing on, Any / Exactly with no colour lit, and a panel trigger on an empty collection (--fg-locked, 2.5&#8211;2.8:1) all keep their rest look at 0.5. The picked match mode still shows, as it did."),
    rule("O4", "<b>A reason line never dims.</b> The words beside an unavailable control that say why (&#8220;no cards match your other filters&#8221;, a group&#8217;s note) stay at full ink in --fg-muted: 5.2:1 or better in every theme."),
]), w=900), panel("Contrast at 0.5, all six themes", table(["Theme", "--fg label .42", "--fg label .50", "--fg-body label .50", "Box edge .42", "Box edge .50", "Reason line (full)"],
    [[a,b,f"<b>{c}</b>",d,e,f"<b>{f}</b>",g] for a,b,c,d,e,f,g in CT], [110,90,90,100,80,80,100]) + para("Worst of --bg, --surface and --elevated. Kaldheim is the worst case: label 3.37:1, checkbox edge 2.22:1. The box edge is a non-text part of an inactive control, so it is exempt from 1.4.11; the tick or the label carries the state. A --fg-body label (chip and option names) sits at 2.97&#8211;3.12:1 at 0.5.")))
od += h2("Filter panel &#183; desktop 1300", "Collection &#8250; Cards, Set filter STX, Type open: five types with no cards, Colorless with none, nothing picked, so Clear is unavailable.")
od += row(fig("od-two-1300", "Two values (main + #3798)", "Options at 0.42; Clear drawn in --border-dashed, nearly invisible; Any / Exactly greyed on a sunken fill.", show=830), fig("od-one-1300", "One value", "Options, Clear and Any / Exactly all at 0.5 on their rest look.", "O1&#8211;O3", show=830))
od += h2("Filter sheet &#183; phone 390")
od += row(fig("od-two-390", "Two values", "", show=390), fig("od-one-390", "One value", "Chips, Colorless and Any / Exactly at 0.5.", "O1 O3", show=390))
od += h2("All six themes, one value")
od += row(*[fig(f"od-th-{k}", n, "", show=560) for k, n in THEMES], gap=24)
emit("OneDim.dc.html", "One dim", 2000, 3060, od, 4160, 0)

idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T22:10:00Z"}, "title": "Unavailable button and checkbox look", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("ok", order)
