# Pending pattern (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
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

# ---------------- Undim chassis + tracker (R2, 2026-12-08: dims kept) ----------------
def pair(kb, kp, lb, lp, cap, t, show, gap=24):
    return row(fig(kb, lb, "", show=show), fig(kp, lp, cap, t, show=show), gap=gap)

main = head("Filter chassis and life tracker: waiting only",
    "Round 2. Hugh&#8217;s call (2026-12-08): a dimmed filter value or tracker control reads as &#8220;off&#8221; more plainly than a dashed outline, so unavailable ones dim. Later the same day the app settled on <b>one dim, 0.5</b> (<code>design_handoff_the99_unavailable_look/</code>), so these move from 0.42 and 35&#8211;60% to 0.5; see SURFACES.md. What this handoff draws is the waiting state: nothing that is waiting on an answer dims. Every proposed frame is main at 2f62ebf6 with the proposal diff applied, beside main as it ships.")
main += row(panel("The narrowed rule", "".join([
    rule("W", "<b>Waiting never dims.</b> A control waiting on an answer keeps its look at full opacity, takes aria-busy and draws the busy edge (K1). This is unchanged from the pending pattern."),
    rule("U", "<b>Unavailable dims, to one value: 0.5.</b> Every control that can&#8217;t be pressed, filter values and tracker controls included: 0.42 on the chassis and 35&#8211;60% in the tracker move to 0.5 (<code>design_handoff_the99_unavailable_look/</code>, rounds 1 and 2). The dashed outline is retired."),
    rule("Why", "A dim reads as &#8220;off&#8221; at a glance, and one value keeps a 0.42 option from sitting beside a 0.5 button on the same panel. AGENTS.md and <code>docs/agents/pending-pattern.md</code> carry the rule."),
]), w=900), panel("What the diff changes", "".join([
    rule("F5", "<b>A filter value pressed while Collection&#8217;s rows are still arriving.</b> The value lights at the press (Instant, as shipped). While the rows it reaches are still loading (about one round trip), that one value draws the busy edge until they land: under a pip, since a pip is a circle (4px down on desktop, 6px in the phone sheet); along the foot of a panel option or sheet chip. The list keeps its drawn rows at full ink, aria-busy (K7). Everything stays pressable; a press the cache answers at once draws nothing. Commanders has the same wait and takes the same <code>busy</code> prop; the diff wires Collection only."),
    rule("T6", "<b>The result&#8217;s &#8220;Undo the last change&#8221;</b> while the result saves or the Undo is out: full opacity, aria-busy and the busy edge along its foot (was 60%). The result&#8217;s other waiting control, &#8220;Log this game&#8221; while the result saves, does the same (T6b, Tracker board). Every other tracker state is unavailable and dims to 0.5."),
    rule("Q1", "<b>A pip&#8217;s edge sits under it</b>, not along the whole colour well, so it names the hue that was pressed. My recommendation: keep it there."),
])))
main += row(panel("Found along the way", "".join([
    para("<b>The global busy strip hides under an inset hairline.</b> <code>aria-busy</code>&#8217;s strip is a background, and a control ringed with an inset box-shadow (the tracker&#8217;s result row) paints the ring over it, so at 1.5px it disappears. The result row draws <code>BusyEdge</code> as a child instead, and the pattern doc now says so."),
    para("<b>A correction to the pattern&#8217;s README:</b> it said the chassis had no opacity. It does (0.42 on a dead pip and a zero-count option). Those move to the one dim, 0.5."),
])))
main += h2("At a glance", "Collection &#8250; Cards at 1300. Planeswalker pressed while its rows load; Colorless and the zero-count types are drawn at the shipped 0.42; they move to the one dim, 0.5, in the sweep.")
main += row(fig("ch-base-cd-1300", "Shipped", "Nothing says the list is catching up.", show=900), fig("ch-prop-cb-opt-1300-r2", "Proposed", "The busy edge along Planeswalker&#8217;s foot. Dims unchanged.", "F5", show=900))
emit("Main.dc.html", "Waiting only", 2000, 1600, main, 0, 0)

ch = head("Filter chassis &#183; waiting", "Collection &#8250; Cards, the chassis&#8217;s busiest mount. Close-ups at 2&#215;; full frames at 1&#215;. The dead pip and zero-count options in these frames are at the shipped 0.42; they move to 0.5 (one dim).")
ch += h2("Desktop 1300", "The press lights at once. While the rows it reached are still arriving, that value draws the edge. Shipped draws nothing here (aria-busy only).")
ch += row(fig("ch-base-busy-pips", "Pips, shipped", "Blue just turned off.", show=420), fig("ch-prop-busy-pips-r2", "Pips, proposed", "The edge under Blue, 4px down, inside the well.", "F5", show=420),
          fig("ch-base-busy-panel", "Type panel, shipped", "", show=322), fig("ch-prop-busy-panel-r2", "Type panel, proposed", "Planeswalker pressed: the edge along its foot.", "F5", show=322))
ch += h2("Phone 390", "The Filters sheet.")
ch += row(fig("ch-base-busy-pips-390", "Sheet pips, shipped", "", show=386), fig("ch-prop-busy-pips-390-r2", "Sheet pips, proposed", "6px under the pip, clear of the ring.", "F5", show=386),
          fig("ch-base-busy-chips-390", "Sheet chips, shipped", "", show=382), fig("ch-prop-busy-chips-390-r2", "Sheet chips, proposed", "The global busy strip along the chip&#8217;s foot.", "F5", show=382))
ch += h2("Full frames, proposed")
ch += row(fig("ch-prop-cb-pip-1300-r2", "Desktop, pip waiting", "", show=900), fig("ch-prop-cb-opt-1300-r2", "Desktop, option waiting", "", show=900))
ch += row(fig("ch-base-cd-390", "Phone, shipped", "", show=300), fig("ch-prop-cb-pip-390-r2", "Phone, pip waiting", "", show=300), fig("ch-prop-cb-chip-390-r2", "Phone, chip waiting", "", show=300))
ch += h2("All six themes", "The phone sheet with Planeswalker waiting.")
ch += row(*[fig(f"ch-th-{k}-r2", n, "", show=300) for k, n in THEMES], gap=24)
emit("Chassis.dc.html", "Filter chassis", 2000, 4030, ch, 2080, 0)

tr = head("Life tracker &#183; T6", "The tracker&#8217;s waiting controls. Strip Undo, steppers, Clear all, Undo last change, Concede, Who&#8217;s playing and a counter back at 0 are unavailable, not waiting: they dim to the one value, 0.5, and aren&#8217;t drawn.")
tr += h2("The result&#8217;s Undo while the result saves")
tr += row(fig("tr-base-t-result-1300", "Desktop, shipped", "60%.", show=702), fig("tr-prop-t-result-1300-r2", "Desktop, proposed", "Full opacity, the edge along its foot.", "T6", show=702))
tr += row(fig("tr-base-t-result-390", "Phone, shipped", "", show=579), fig("tr-prop-t-result-390-r2", "Phone, proposed", "", "T6", show=579))
tr += h2("T6b &#183; Log this game while the result saves", "It was the one waiting control still at 60%. Now its look is kept at full opacity, aria-busy, and the busy edge along its foot (a <code>BusyEdge</code> child, since it is a span, not a button).")
tr += row(fig("tr-two-log-1300", "Desktop, shipped", "60%.", show=488), fig("tr-one-log-1300", "Desktop, proposed", "", "T6b", show=488), fig("tr-two-log-390", "Phone, shipped", "", show=390), fig("tr-one-log-390", "Phone, proposed", "", "T6b", show=390))
tr += h2("Full frames, proposed")
tr += row(fig("tr-prop-t-result-1300-full-r2", "Tablet 1300", "", show=900), fig("tr-prop-t-result-390-full-r2", "Phone 390", "", show=300))
emit("Tracker.dc.html", "Life tracker", 2000, 1820, tr, 4160, 0)

idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T22:30:00Z"}, "title": "Undim filter chassis and life tracker", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("ok", order)
