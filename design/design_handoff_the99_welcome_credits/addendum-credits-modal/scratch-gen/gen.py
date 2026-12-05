# D9 credits modal (2026-12-05): writes the canvas boards (/_blob urls) or the repo copies (art/).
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

ANSWER = "<b>One modal, not two.</b> Nothing about the two jobs needs a second surface: both say what spends a credit and what doesn't. The reconciled modal takes the cleaner sheet's frame (the 520 ModalChrome sheet, the bordered <i>With credits</i> card with its chip, the &#9432; on each row, one cost column, a <i>Free, always</i> group) and carries the older sheet's places into it: every row keeps its where-it-lives line, and that line is now the press (option B, picked by Hugh 2026-12-05). Every entry point opens it, with the same content; only the reader's facts change it."
CALLS = [
 ("C1", "<b>One component replaces both.</b> <code>WhereCreditsWork</code> (SocialModal 440) and <code>WhatUsesCreditsSheet</code> (ModalChrome 520) become one modal on ModalChrome, width 520, <code>fit</code>: a phone sheet sized to its rows, a 520 dialog on desktop."),
 ("C2", "<b>Title: Where credits work.</b> The shipped welcome title, since the rows now say where. The link phrases stay as shipped: <i>What uses credits?</i> on every credit line, <i>Where they work</i> on the Home strip and the Welcome cell."),
 ("C3", "<b>Order:</b> the status line (C8), the <i>With credits</i> card, the <i>Free, always</i> group, then the foot (C9)."),
 ("C4", "<b>A row is two lines (option B, Hugh 2026-12-05).</b> Line 1: the name with its &#9432;, and the cost at the right, as the cleaner sheet draws it, so costs read as one column. Line 2: the where line, and it IS the Try it: <i>A deck&#8217;s Tuning tab &#8250;</i> in accent mono with an --accent-dim underline, a 24px-tall target (44px on a phone by its padded hit area), linking to the tool's landing. No separate Try it word and nothing stacked at the right. A row with no landing keeps a plain faint where line. Accessible name of the link: Try {tool name}, {where}. Reading order: name, cost, where. This supersedes the welcome sheet's Try-it-above-the-pill layout (R1b 2026-11-12)."),
 ("C5", "<b>Words.</b> Names and where lines are the in-app rows' (<code>writtenForYouCopy</code>); each &#9432; opens the landing's tip for that tool, as today. Costs are full units in Hugh's form: <i>1 credit</i>, <i>1&#8211;2 credits</i> (Suggested changes), <i>2 credits</i> (Upgrade this precon); the card's chip stays <i>1&#8211;2 per run</i>. The public landing keeps its own column (it has no places to send a reader)."),
 ("C6", "<b>Try it follows the reader's decks, from every entry point</b> (the shipped welcome-sheet rule). Before a collection: no where line is a link, the lock line <i>Opens once your cards are in</i> once. Cards, no deck: Help me choose and Upgrade this precon lead with their where lines as links, then the needs-a-deck line once over the rest. With a deck: the where line links wherever a tool has a landing; Which deck needs it most? has none, so its where line stays plain."),
 ("C7", "<b>Free, always</b> (heading, with <i>No credits needed.</i> beside it) replaces both the <i>No credit needed</i> line and the one-line footer. Its rows are the free tools with a landing: Consider, Mana Balance (new row) and Find a deck, each with its where line as the link and no cost text, since the heading already says free. The shipped list of everything else that is free follows as one quiet line."),
 ("C8", "<b>The status line</b>, at the top, says where the reader stands. A live welcome lot: the shipped grant line (<i>You have 15 welcome credits until January 4. Your free credit each day is spent first.</i>), in --warning when expiring. No credits left: the shipped standing line, <i>0 of 1 left &#183; reset at 2:01 AM</i>. Otherwise none. The long <i>Managing your collection and decks&#8230;</i> line leaves this modal; /credits and the landing keep it."),
 ("C9", "<b>Foot: Get more credits &#8594;</b> (the shipped L4 link) while payments are on, from every entry point except /credits, where the reader already is. It replaces the teaser <i>See packs and the monthly plan</i> here. Payments off: no foot."),
 ("C10", "<b>Entry points, all one modal:</b> Home's strip (<i>Where they work</i>), the /credits Welcome cell (<i>Where they work</i>), and every <i>What uses credits?</i> link (the credit lines under each press, the Analysis note, the Credits page head). Same rows, same order everywhere. Signed out (the public landing, a public precon) the phrase stays plain text, as shipped."),
 ("C11", "<b>No credits left changes only the top and foot.</b> The rows keep their costs and links: looking at a tool is free, and the tool's own press already says it is out and when it comes back."),
 ("C12", "<b>The &#9432; behaves as shipped</b> (CreditTips): a tooltip floating over the rows below from 768, opening in the list's flow under its row on a phone (A4). It sits right after the name, so it never meets the cost."),
]
ENG = [
 ("E1", "The credit-uses loader (<code>CreditUsesContext</code>) returns what the modal needs beyond <code>suggestedTwo</code>/<code>upgradeUnits</code>: the welcome-sheet shape and rows (<code>welcomeSheet</code>), the welcome facts, the standing line, and whether payments are on, so a credit line opens the full modal."),
 ("E2", "One component in <code>src/components/credits/</code>; welcome-strip, balance and credits-text open it. The rows reuse CreditTips' &#9432; and tip with one new slot (the where line, a link when the row has a landing) rather than a second copy."),
 ("E3", "Copy: <code>welcomeFreeCopy</code> gains Mana Balance (<code>tuningHubCopy.mana.name</code>, where <i>A deck&#8217;s Tuning tab</i>, lands on Tuning) and its <i>free</i> pills and line retire; the sheet teaser string leaves this surface; <code>landingCopy.credits.suggestedV2</code> reads <i>1&#8211;2 credits</i>. Through /copy-review."),
 ("E4", "The first-run tour's Credits stop (<code>tourCreditsFor</code>) and its chips are unchanged."),
 ("E5", "Tests that read <code>data-welcome-*</code> on the old sheet move to the new one; <code>credit-gates.test.ts</code> is untouched (the modal reads standing, never compares used and limit)."),
]
GAPS = "Not drawn, covered by the calls: partly spent (C8, the shipped partly line), a paid reader with credits (no status line), payments off (no foot, C9), Upgrade off or Suggested changes v2 off (row gone, chip and cost fall back to <i>1 per run</i> / <i>1 credit</i>), the Low Sun and First Frost themes (tokens only). Fixtures: one deck, Upgrade on, v2 on. Prices, buying and the allowance rule are out of scope."

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)

SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}
main = head("Where credits work &#183; one modal (D9)",
  "The Home sheet and the What uses credits? sheet, reconciled. Every frame is the app's own components built from main 4d8b6fa with the proposal patched in (scratch-gen/credits-modal.tsx), Amonkhet theme.")
main += panel("The answer", para(ANSWER))
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 1000),
  panel("Today, for reference: the two that drifted", row(
    fig2("cm-bwhere-390", "Where credits work (Home)", "Try it, where lines, cost pills, two free groups.", show=300),
    fig2("cm-bwhat-390", "What uses credits? (any credit line)", "Bordered card, &#9432;, one cost column, Free, always footer.", show=300), gap=20)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 1000), panel("Not drawn", para(GAPS)), gap=32)
files["Main.dc.html"] = ("The calls", 1900, 2500, main)

p = head("Phone &#183; 390 sheet", "The same sheet from every entry point. Full length first (the sheet scrolls past the fold), then the states.")
p += row(fig2("cm-held-390", "With a deck, welcome credits held", "Status line, With credits card, Free, always, foot.", t="C3&#8211;C9"),
         fig2("cm-held-390-fold", "At the fold, 390 &#215; 844", "What a reader sees on open: the status line and the first four paid rows.", t="C1"),
         fig2("cm-out-390", "No credits left", "Opened from a spent credit line: the standing line on top, rows unchanged, Get more credits at the foot.", t="C11"),
         fig2("cm-tip-390", "&#9432; open", "Suggested changes' tip opens in the list under its row, as shipped.", t="C12"))
p += row(fig2("cm-locked-390", "Before a collection", "No where line links; the lock line once over the paid rows.", t="C6"),
         fig2("cm-nodeck-390", "Cards, no deck", "Help me choose and Upgrade lead with live links, then the needs-a-deck line.", t="C6"))
files["Phone.dc.html"] = ("Phone sheet", 1900, 2750, p)

d = head("Desktop &#183; 520 dialog", "Same modal, same order; the cost holds the right edge of the name line, the where line is the link.")
d += row(fig2("cm-held-1300", "With a deck, welcome credits held", "From Home's strip.", t="C4", show=520),
         fig2("cm-out-1300", "No credits left", "From a spent credit line.", t="C11", show=520),
         fig2("cm-tip-1300", "&#9432; open", "The tip floats over the rows below, as shipped.", t="C12", show=520))
d += row(fig2("cm-expiring-1300", "From /credits, welcome expiring", "Grant line in --warning; no foot on /credits.", t="C8 C9", show=520))
d += h2("Today, for reference")
d += row(fig2("cm-bwhere-1300", "Where credits work, shipped (440)", "", show=440), fig2("cm-bwhat-1300", "What uses credits?, shipped (520)", "", show=520))
files["Desktop.dc.html"] = ("Desktop dialog", 1900, 3150, d)

OPTS = [
 ("A", "Try it on its own, cost in the where line", "One action at the right, centred on the row. The cost moves into the where line in accent: <i>A deck&#8217;s Tuning tab &#183; 1&#8211;2 credits</i>. Costs no longer line up in a column."),
 ("B", "The where line is the link, cost at the right", "The cleaner sheet's row kept whole (name and &#9432;, cost at the right of the name line), and the where line itself becomes the press, in accent with &#8250;. No separate Try it word. Which deck needs it most? has no landing, so its where line stays plain. Costs keep one column."),
 ("C", "Cost beside the name, Try it on its own", "The cost follows the &#9432; on the name line; Try it alone at the right, centred on the row. The where line stays quiet. Costs no longer line up in a column."),
]
o = head("Options &#183; Try it and the cost without the stack", "Hugh's note on R1: Try it stacked over the cost looks awkward. Hugh picked B (2026-12-05); the Phone and Desktop boards are drawn in B. Three row layouts, everything else in the modal unchanged. Phone 390 above, desktop 520 below.")
cols = []
for k, t, cap in OPTS:
    l = k.lower()
    cols.append(panel(f"{k} &#183; {t}", para(cap) + fig2(f"cm-opt{l}-390", "Phone 390", "", t=k) + fig2(f"cm-opt{l}-1300", "Desktop 520", "", t=k, show=500), 568))
o += row(*cols, gap=24)
files["Options.dc.html"] = ("Options: Try it and the cost", 1900, 2600, o)

os.makedirs(out, exist_ok=True)
x = 0; boards = {}; order = []
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}; order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T00:50:00Z"}, "title": "One credits modal (D9)", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", list(files))
