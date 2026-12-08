# I got it pending without dimming (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html
mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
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

# ---------------- Main: the rule ----------------
main = head("&#8220;I got it&#8221; waiting, without dimming",
    "Between the Add press and the server&#8217;s answer, the Shopping row and its buy tag say the card is being added and can&#8217;t be pressed again, with nothing below full opacity. It uses what the app already has: the open wash the tag wears while its confirm is up (A7), the row&#8217;s hover ground (A7), and the busy edge, the app&#8217;s one loader for a waiting control. Every frame is main&#8217;s components with the proposal applied (scratch-gen/proposal.diff).")
main += row(panel("The waiting state (G1&#8211;G6)", "".join([
    rule("G1", "<b>The tag holds its open look and draws the busy edge.</b> From the Add press until the answer, after the confirm closes too: the 24% wash it had while the confirm was up, and the busy edge sweeping along the plate&#8217;s foot. Full opacity. It takes no press (aria-busy, aria-disabled), and loses its hover and press washes, so it never reads as at rest."),
    rule("G2", "<b>The words stay.</b> The plate keeps <i>buy &#183; $2.89</i>; the shipped <i>adding&#8230;</i> swap goes (pending-presses P5). A screen reader hears &#8220;Adding to your collection.&#8221; from the tag."),
    rule("G3", "<b>The row keeps its hover ground</b> until the answer, as it does while the confirm is up. Never dimmed: the name still opens details, the &#10005; and every other row stay live."),
    rule("G4", "<b>Refused after the confirm closed</b>: the edge stops, the tag is at rest and pressable again, and a line goes under the row (error placement W3: the row is back in its place). This replaces the shipped deck toast. The line clears on the row&#8217;s next press. A refusal while the confirm is still up stays in it, on its banner (W1), as shipped."),
    rule("G5", "<b>The answer</b>, as shipped: the row leaves into its held slot and the receipt is the deck toast (closed early) or the modal (still open)."),
    rule("G6", "<b>The cart row</b> draws the same tag. Cart rows have no hover ground, so the tag alone changes. A refusal line runs under the whole row, across every column."),
]), w=1000), panel("Copy, and a question", "".join([
    para("<b>Spoken while waiting</b>, <code>gotItCopy.row.pending</code>: &#8220;Adding to your collection.&#8221; (was the drawn <i>adding&#8230;</i>)."),
    para("<b>The line under the row</b>, new <code>gotItCopy.row.refused</code>, the confirm&#8217;s own words without the card&#8217;s name, since the row names it:<br>failed: &#8220;We couldn&#8217;t confirm that was added. Check your collection before you try again.&#8221;<br>stale: &#8220;This changed while it was open. Nothing was added.&#8221;"),
    para("<code>gotItCopy.away.detail</code> is no longer drawn."),
    rule("Q1", "Out of scope here, but on the same tag: while an Undo of this card is out (A9) the tag still drops to 45% opacity. Want it to take the same G1 look in a follow-up?"),
])))
main += h2("The tag, close up", "Zoomed 2&#215; from the phone frames. Shipped today on the left, the proposal on the right.")
main += row(fig("gp-base-zoom", "Shipped (#3766)", "Row at 60%, tag at 75%, figure swapped for <i>adding&#8230;</i>.", show=560),
            fig("gp-prop-zoom", "Proposed", "Full opacity, open wash, words kept, busy edge along the plate.", "G1 G2", show=560))
main += h2("All six themes", "The waiting row on the phone. The edge is drawn in each theme&#8217;s --busy-ink.")
main += row(*[fig(f"gp-th-{k}", n, "", show=440) for k, n in THEMES], gap=32)
emit("Main.dc.html", "The waiting state", 2000, 1600, main, 0, 0)

# ---------------- Deck Shopping ----------------
STATES = [("rest", "Before", "Ghalta at rest on the Shopping list.", None),
          ("wait", "Waiting", "Add pressed, then the confirm closed early. The row keeps its hover ground; the tag holds its open wash and draws the busy edge, and takes no press.", "G1 G2 G3"),
          ("answered", "Answered", "As shipped: the row leaves into its held slot and the receipt is the deck toast.", "G5"),
          ("refused", "Refused", "The edge stops, the tag is live again, and the line sits under the row.", "G4")]
deck = head("Deck page &#183; Shopping row", "The confirm closed before the answer (Cancel, Esc or the backdrop), so the state lives on the row and the tag.")
deck += h2("Phone &#183; 390")
deck += row(*[fig(f"gp-prop-{k}-390", l, c, t, show=390) for k, l, c, t in STATES])
deck += row(fig("gp-base-wait-390", "For reference: shipped today", "#3766&#8217;s A8 row: dimmed to 60%, tag at 75% reading <i>adding&#8230;</i>.", show=390))
deck += h2("Desktop &#183; 1300", "Cropped to the list; the page around it is unchanged.")
deck += row(*[fig(f"gp-prop-{k}-1300", l, c, t, show=940) for k, l, c, t in STATES if k != "answered"], gap=40)
deck += row(fig("gp-prop-answered-1300", "Answered", "As shipped: the held slot, and the deck toast at the foot of the page.", "G5", show=1300))
emit("Deck.dc.html", "Deck page Shopping row", 2000, 3500, deck, 2080, 0)

# ---------------- Cart ----------------
CART = [("rest", "Before", "The cart, by card.", None),
        ("wait", "Waiting", "The tag holds its open wash and draws the busy edge; it takes no press.", "G1 G6"),
        ("refused", "Refused", "The line runs under the whole row.", "G4 G6")]
cart = head("All-decks cart &#183; line", "The same tag, from cart-got-it. The cart&#8217;s refusal was its toast; it becomes a line under the row too.")
cart += h2("Phone &#183; 390")
cart += row(*[fig(f"gp-cart-{k}-390", l, c, t, show=390) for k, l, c, t in CART], fig("gp-base-cart-wait-390", "For reference: shipped today", "Tag at 75% reading <i>adding&#8230;</i>.", show=390))
cart += h2("Desktop &#183; 1300")
for k, l, c, t in CART:
    cart += row(fig(f"gp-cart-{k}-1300", l, c, t, show=1120))
emit("Cart.dc.html", "All-decks cart line", 2000, 2050, cart, 4160, 0)

idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T02:00:00Z"}, "title": "I got it pending without dimming", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("ok", order)
