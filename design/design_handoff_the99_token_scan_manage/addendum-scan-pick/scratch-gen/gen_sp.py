# Token scan pick addendum (2026-12-11): ScanPick board. python3 gen_sp.py canvas|repo <outdir>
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


SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()} if os.path.exists(os.path.join(HERE, "..", "art", "sizes.json")) else {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, "sizes.json"))).items()}
def pair(k, label, cap, t=None):
    return row(fig2(f"sp-{k}-390", label + " · phone 390", cap, t, 390), fig2(f"sp-{k}-1300", label + " · desktop 1300 (the sheet)", "The Add cards sheet's webcam panel, same panel.", t, 480))
b = head("Scan a token: it asks, every time",
  "Addendum to the approved token handoff (R2, R3), rendered from current main (cac05b76) plus <code>proposal.diff</code>: the real Add cards sheet and the real ScannerView, only the camera stood in. "
  "Today a scanned token reaches the card add, finds no card printings, and says <i>We couldn’t load that card’s printings</i> on every token. Hugh’s ruling: a scanned token never adds by itself. "
  "So a token read shows the shipped Not sure panel, its tiles tagged TOKEN, in Auto and Normal alike. A tap puts one copy on the list. Nothing else is new but two words.")
b += h2("1 · The pick, Normal", "Best guess is a token: the read asks, sure or not. Up to three of the answer’s tokens, best first. A tap is one copy on the list, no printing step.")
b += pair("pick-n", "Pick, Normal", "Elemental read; Elemental, Goblin, Thopter offered. None of these opens the search; Skip turns this read down and the camera reads on.", "P1 P2 P4")
b += h2("2 · Auto never adds a token", "Auto’s cards still go on as they read. A token stops on the same pick: the tap is the confirmation.")
b += pair("pick-a", "Pick, Auto", "Treasure read in Auto: same panel, same tap. Ghalta and Sai, scanned before it, went on by themselves.", "P1 P5")
b += h2("3 · One guess only", "Only one token among the answer’s guesses: the same pick with one tile. Still a tap, never Add to the list or an auto add.")
b += pair("one", "One guess", "Thopter alone. None of these and Skip as before.", "P3")
b += h2("4 · Added", "The shipped Added panel and the tray’s flip, count +1. The line is a token line (tag, no Foil, no printing).")
b += pair("added", "Added, Auto", "Goblin is on the list. Next card. Tray 5.", "P2")
b += h2("5 · Duplicates", "Already on this list: the tile says ✓ ×1 and a tap adds another (the line folds to ×2, shipped). Already in your collection: the Added panel and the line say the count it lands at, in the line’s own words.")
b += pair("listed", "On the list already", "Treasure scanned a second time this session: ✓ ×1 under its tag (wraps under it in the desktop’s narrower tile).", "P6")
b += pair("addedheld", "You hold it already", "Treasure, 3 in your collection: you own ×3 → ×4, then Next card.", "P7")
b += h2("6 · Not found", "The token isn’t among the guesses: None of these (shipped) closes the camera into the sheet’s search, which already lists tokens after cards, tagged.")
b += pair("none", "None of these → search", "Typed Thopter: Sai, then the Thopter token with its tag and you own ×4.", "P4")
b += h2("7 · Review, receipt, refusal", "Scanned tokens ride the same list, Save and History entry. Save stays Waits (shipped).")
b += pair("review", "Review", "Goblin (new to you), Zimone, Treasure (you own ×3 → ×4), Sai, Ghalta. Foot: Save 3 copies and 2 tokens.", "P8")
b += pair("saved", "Receipt", "3 cards and 2 tokens added (shipped string).", "P8")
b += pair("failed", "Save refused", "Pressed in the sheet, so the answer is in it: the shipped banner and Try again, list kept (error placement W1).", "P9")
b += h2("The calls")
b += "\n".join(rule(c, t) for c, t in [
 ("P1", "<b>When.</b> A read whose best guess is a token shows the pick, whether the read was sure or not, in Auto and Normal. Its tiles are the answer’s tokens, best first, at most three; a card among the guesses is left to None of these. A read led by a card is the shipped flow, untouched."),
 ("P2", "<b>The tap.</b> One copy on the list as the search’s token add does (<code>addTokenLine</code>): no printing step, no printings read. Then the shipped Added panel, flip and tray. <b>Instant</b>: the list is local until Save, so the tile lights and the line is there in the same frame; there is nothing to refuse."),
 ("P3", "<b>One guess</b> keeps the tile, not the sure panel’s button: the pick looks the same at any count."),
 ("P4", "<b>Dismiss.</b> <i>Skip</i> (new, muted link under None of these) turns this read down with the hook’s shipped <code>dismiss</code>; the camera reads on, and the same token is not offered again until it leaves the frame. <i>None of these</i> is shipped: the sheet’s search takes over. Both <b>Instant</b>."),
 ("P5", "<b>Auto.</b> No auto add for a token, ever. Auto’s mode line is unchanged (Q1)."),
 ("P6", "<b>On the list already.</b> The tile adds <i>✓ ×1</i> in success mono after the tag (screen readers: <i>On the list ×1</i>, shipped words). A tap adds one more; the line folds and the sheet’s shipped <i>was already on the list · now ×2</i> notice says so."),
 ("P7", "<b>Held already.</b> The Added panel draws the Add cards line’s <code>owned</code> string, <i>you own ×3 → ×4</i>, between the heading and Next card. Needs the owned count in the answer (E2)."),
 ("P8", "<b>Save and receipt</b> are shipped: <b>Waits</b>, busy edge on Save, nothing dims; <i>3 cards and 2 tokens added</i>."),
 ("P9", "<b>Refusals.</b> A tap can’t be refused (local). The Save’s refusal is the sheet’s banner + Try again (W1, pressed in the sheet). The scanner closes as Save begins, so no pick is ever on screen mid-save. No control in the pick is unavailable; nothing in it dims."),
])
b += h2("Engineering: data the scanner doesn’t return today")
b += "\n".join(rule(c, t) for c, t in [
 ("E1", "<b>Kind.</b> <code>lookupGuesses</code> already joins <code>tokens</code> when <code>cards</code> has no row, but the answer doesn’t say which: <code>Guess.kind</code> (“token” when <code>c.oracle_id</code> is null) through the match route to <code>ScanGuess.kind</code>. Without it no pick can be drawn."),
 ("E2", "<b>Owned.</b> The reader’s copies of each token guess (<code>token_ownership</code>, the figure <code>searchCollectionTokenNames</code> returns) as <code>Guess.owned</code>, for P7 and the line’s <i>you own ×3 → ×4</i>. Absent, the line says <i>new to you</i> for a held token."),
 ("E3", "<b>Photos.</b> <code>photo-list</code>’s <i>Add the sure ones</i> must skip token rows the same way (they stay Pick below). Not drawn."),
])
b += h2("Open questions")
b += "\n".join(rule(c, t) for c, t in [
 ("Q1", "Auto’s mode line says <i>each card goes on the list as soon as it reads</i>. Leave it (drawn), or add <i>Tokens ask first.</i>?"),
 ("Q2", "A read led by a card with a token in second or third place: drawn as shipped (Not sure with that token tagged). OK?"),
])
files = {"ScanPick.dc.html": page("Scan a token: it asks", 1900, 13600, b)}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
