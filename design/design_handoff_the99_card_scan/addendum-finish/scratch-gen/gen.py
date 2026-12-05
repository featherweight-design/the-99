# Scan review finish picker (2026-12-05): canvas boards (/_blob urls) or repo copies (art/).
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

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)

SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}

ANSWER = "<b>The list already has a Foil chip on every line.</b> What it couldn't do is hold two copies of one card in different finishes: a second scan of the same card folds into one ×2 line, and Foil flipped both copies. Now, on a line of two or more copies, the Foil chip is the app's own dropdown (Sort's single-choice panel): <i>Foil &#9662;</i> opens <i>How many are foil?</i> with a row per count, 1 to N, so any number of copies works. Picking fewer than all moves those copies onto their own foil line right under the first. Foil lines draw the app's foil glint after the name, so the two lines read apart. To change it back, press Foil on the foil line: it rejoins the non-foil line. The scanner only recognises the card; the player says it's foil."
CALLS = [
 ("F1", "<b>One copy lands non-foil.</b> As shipped: the Foil chip is off. A line holding foil or etched draws <code>FoilMark</code> (the 12px glint the collection rows draw) after its name, in the full line and the one-line row."),
 ("F2", "<b>Same finish folds.</b> A second copy in the same finish is one line ×2, as R3/R4 draw it today."),
 ("F3", "<b>Foil &#9662;: how many are foil?</b> On a line of ×2 or more, the unlit Foil chip is the app's dropdown trigger, the same single-choice <code>FilterPanel</code> as Sort &#9662;: a chip with &#9662; that opens a popover on desktop (180 wide, 28px trigger) and a bottom sheet titled <i>How many are foil?</i> on a phone. The rows are bare counts, 1 to N. Picking applies at once: N changes the line whole; fewer moves that many to a foil line directly under it, or into the foil line already on the list. A ×1 line keeps the plain toggle chip, and a lit chip turns the line off, as shipped. Every line, scanned or searched."),
 ("F4", "<b>No guessing foil.</b> The scanner recognises the card only, foil or not, and every copy lands non-foil. The player says which are foil (F3)."),
 ("F5", "<b>No foil printing: the chip stays, inert.</b> The shipped chip at 50% with <i>no foil printing</i> as its title and in its name. A foil-only printing (a Secret Lair, say) is the reverse: the chip is lit and locked, and the line draws the glint."),
 ("F6", "<b>Edit any time before Save.</b> Every line's chip stays live, and the one-line rows (Normal's printing step open on another line) keep the glint so the copies still read apart. A re-chosen printing keeps the line's finish when the new printing has it (today it falls back to non-foil)."),
 ("F7", "<b>Changing back is the same chip.</b> No Undo row: Foil pressed on the foil line turns it off, and it rejoins the non-foil line (the shipped fold). A ×1 line toggles."),
 ("F8", "<b>The printing step says less.</b> <i>Foil and how many come next, once it&#8217;s chosen.</i> is gone from a line still choosing its printing; Foil and the stepper simply appear once it's picked."),
]
COPY = [
 ("howManyFoil(finish)", "How many are {finish}?"),
 ("options", "1 · 2 · 3 … N (bare counts, no copy)"),
 ("afterPrinting (removed)", "Foil and how many come next, once it’s chosen."),
]
ENG = [
 ("E1", "<code>setFinish(lines, id, finish, cap, count?)</code> in <code>add-lines.ts</code>: a <code>count</code> under the line's quantity moves that many to a new line (id <code>{id}~{finish}</code>) right after it, or into the twin holding; no count, or all of them, is the shipped whole-line change and fold. <code>edit-lines.ts</code>'s call is unchanged."),
 ("E2", "<code>choosePrinting</code> keeps <code>finish</code> when the new printing lists it (F6)."),
 ("E3", "<code>AddLine</code>: <code>onFinish(finish, count?)</code>. The dropdown is <code>FilterPanel</code> with <code>selectionMode=\"single\"</code>, <code>showCounts={false}</code>, <code>searchable={false}</code> and copy built on Sort's block (<code>finishCountCopy</code>). It renders in place rather than through <code>portalSheet</code>: the Add cards sheet is itself prepended to <code>&lt;main&gt;</code> at z-50, so a portalled phone sheet would sit under it."),
 ("E4", "Copy under <code>collectionEditCopy.add</code>, through /copy-review; <code>afterPrinting</code> retires. The proposal is <code>scratch-gen/proposal.diff</code> on main 88e8ab4; frames are the app's own <code>AddLine</code> built from it, Amonkhet theme."),
]
QS = [
 ("Q1", "<b>The holdings note on the foil line</b> reads <i>you own ×1 in other printings</i> when the player holds the same printing non-foil. That is shipped wording; a later pass could say <i>you own ×1 non-foil</i>. Not changed here."),
]
main = head("Scan review &#183; foil or non-foil for each copy (R4)",
  "R4: the Foil chip is the app's own dropdown (Sort &#9662;'s), rows are bare counts. From R2: no Undo row, no foil guess, the printing step's extra line gone. Drawn on the shipped Add cards line, phone 390 and the desktop's 480 sheet.")
main += panel("The answer", para(ANSWER))
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 1000),
  panel("Copy strings", "\n".join(f'<p style="margin:0;font:500 13px \'IBM Plex Mono\',monospace;color:#959AAD">{k}</p><p style="margin:0 0 8px;font-size:14.5px;color:#E6E8F0">{v}</p>' for k, v in COPY)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 1000), panel("For Hugh", "\n".join(rule(c, t) for c, t in QS)), gap=32)
files["Main.dc.html"] = ("The calls", 1900, 2400, main)

def board(sfx, show, title, sub):
    b = head(title, sub)
    b += row(fig2(f"sf2-single-{sfx}", "One copy", "Lands non-foil; a single copy keeps the plain Foil toggle.", t="F1 F4", show=show),
             fig2(f"sf4-same-{sfx}", "Two copies, same finish", "One line ×2. Its Foil chip is now a dropdown.", t="F2 F3", show=show),
             fig2(f"sf4-askopen-{sfx}", "Foil &#9662; open on a ×4 line", "How many are foil? 1 to 4, Sort's own panel.", t="F3", show=show),
             fig2(f"sf4-diff-{sfx}", "Picked 2", "Two copies move to their own foil line, with the glint; two stay non-foil.", t="F3", show=show), gap=32)
    b += row(fig2(f"sf4-back-{sfx}", "Foil off on the foil line", "It rejoins the non-foil line: ×4 non-foil again.", t="F7", show=show),
             fig2(f"sf2-edit-{sfx}", "A ×1 line toggled to foil", "No dropdown for one copy; the glint follows.", t="F6", show=show),
             fig2(f"sf2-nofoil-{sfx}", "No foil printing, foil-only", "Sai: chip inert. Jace (foil-only): chip locked on, glint.", t="F5", show=show),
             fig2(f"sf3-diffcollapsed-{sfx}", "One-line rows, Normal mode", "Another card's printing step is open; the glint tells the two Ghalta rows apart.", t="F6 F8", show=show), gap=32)
    return b
files["Phone.dc.html"] = ("Phone · 390", 1900, 2150, board("390", 390, "Phone &#183; 390", "The full-height Add cards sheet after Review. Each frame is the top of the sheet, 390 &#215; 844."))
files["Desktop.dc.html"] = ("Desktop · 480 sheet", 2350, 2200, board("1300", 480, "Desktop &#183; the 480 side sheet at 1300", "The same list in the desktop sheet (the webcam panel closed). Same rules."))

os.makedirs(out, exist_ok=True)
x = 0; boards = {}; order = []
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}; order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T18:00:00Z"}, "title": "Scan review finish picker", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", list(files))
