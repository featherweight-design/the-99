# Trade from a friend's wishlist (2026-12-05): canvas boards (/_blob urls) or repo copies (art/).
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


ANSWER = "<b>Yes to all three.</b> The Wishlist tab is the other half of a trade: it's where you see what Colin wants that you can give, so it should start one, the same way the Spares tab's call-out and the spares sheet already do. Both new presses reuse what's shipped: the call-out's <i>Trade</i> is the Spares tab's Wanted call-out press, and <i>Trade</i> beside <i>Offer</i> is <i>Trade</i> beside <i>Ask</i> on the spares sheet, with the trade sheet opening in place (as on a deck page). And Spares belongs in the middle: it's where trades live (the diamond, the Trades box), so Decks, Spares, Wishlist reads browse, trade, give."
CALLS = [
 ("W1", "<b>Trade on the Your spares call-out.</b> The Spares tab's Wanted call-out press (addendum-agreed C7) on the Wishlist tab's <i>You have N to spare</i> row. It opens a new trade in place, on <i>Your spares</i>, Colin's wishlist cards listed first (the picker's shipped <i>4 are on Colin's wishlist, listed first.</i>). No press while your offer to Colin waits unanswered (Q10), as on the Spares tab. Body per W4."),
 ("W2", "<b>Trade beside Offer on You have this.</b> The spares sheet's quiet Trade press, Offer stays the accent and last. Trade closes the sheet and opens the trade sheet in place with the card already on your side and the picker on <i>Colin's spares</i>, for what to ask back; its back reads <i>&#8249; You have this</i> and reopens the sheet. Your offer waiting (Q10): <i>Offer waiting</i> in Trade's place. The card already in a live trade with Colin: <i>Open the trade &#8250;</i> is the one action (Shopping marks C5). Asked, Offered, Accepted and under-threshold rows are as shipped (an ask keeps Yes and No, and <i>Make it a trade</i> after a yes)."),
 ("W4", "<b>The call-out names no cards (R1b, Hugh: 10+ spares).</b> Today it lists up to four, or three and <i>N more</i>, and full names carry their own commas (<i>Lathliss, Dragon Queen, Zimone, Infinite Analyst</i> reads as four cards), so on a phone it runs three or four lines and grows with the names. Now the row is the count and one short line at any count: <i>You have 12 to spare</i> / <i>Offer one from its tile, or trade.</i> The cards are already listed twice right under it: the marked tiles and the <i>You can spare · 12</i> filter, which shows only them. Under-threshold spares keep their extra sentence (<i>2 more are under your threshold.</i>), and the all-under row drops its names the same way."),
 ("W3", "<b>Tabs: Decks, Spares, Wishlist.</b> Decks stays first and the default. The friend page tour plays its stops in the new strip order (Decks, Spares, Wishlist); the one catch-up per open keeps Decks, then Spares. Nothing else moves."),
]
COPY = [
 ("haveItCopy.callout.body (no names, W4)", "Offer one from its tile, or trade."),
 ("haveItCopy.under.body (no names, W4)", "You offer a card from 2 spare copies; change it in Settings › Spares."),
 ("haveItCopy.foot.offer", "Offer it and Colin answers yes or no. Trade to ask for one of Colin’s spares back."),
 ("haveItCopy.foot.inTrade (new)", "It’s in your trade with Colin. Open it to change what’s in it."),
 ("tradeCopy.sheet.backHave (new)", "You have this"),
 ("friendPageTourCopy.steps.wishlist.body", "The cards Colin wants. A mark shows the ones you can spare, so you can offer one or trade it."),
 ("reused as shipped", "Trade · Offer waiting · Open the trade ›"),
]
ENG = [
 ("E1", "The Wishlist tab mounts <code>TradeSheetHost</code> (as deck pages do) and reads this friend's <code>TradePressFacts</code> once a visit (<code>tradePressesAction</code>, the spares sheet's read). Until it lands, or if it fails, the tab draws as shipped."),
 ("E2", "<code>TradeOpen</code> new: <code>mine</code> (the card on the reader's side, picker on the friend's) and <code>side: \"you\"</code> (W1). <code>HostFrom</code> takes a back label."),
 ("E3", "NEW read: <code>TradePressFacts.yoursLive</code>, the reader's live trade with this friend carrying each card on the READER's side; <code>loadTradeMarks</code> reads the friend's side only."),
 ("E5", "W4: <code>HaveCallout</code> drops its <code>names</code> prop; <code>haveItCopy.callout.names</code> stays for the Spares tab's call-out. <code>friend-wishlist-have.test.tsx</code> asserts the old body and needs the new one."),
 ("E4", "Copy through /copy-review. Proposal: <code>wishlist-trade/scratch-gen/proposal.diff</code> on main a10b50a; every frame is the app's own components built from it, Amonkhet theme."),
]
QS = [
 ("Q2", "<b>Same rule on the Spares tab's Wanted call-out?</b> Its rows list names too (<i>Ghalta, Miku, Sai and 9 more. Ask from its tile, or trade for it.</i>) and will hit the same wall. Recommend yes, as a follow-up: count title, one short line, no names."),
 ("Q1", "<b>A spare under your Offer threshold</b> (Settings › Spares) draws no Offer today. Drawn: no Trade either, since the threshold reads as \"I only part with a card from N copies\". Say if a trade should ignore it."),
]
main = head("Trade from a friend&#8217;s wishlist (R1b)",
  "Three small changes on a friend's page: Trade on the Wishlist tab's call-out, Trade beside Offer on <i>You have this</i>, and the tabs reordered to Decks, Spares, Wishlist. R1b (W4): the call-out with many spares. Drawn on the shipped friend page, phone 390 and desktop 1300.")
main += panel("The answer", para(ANSWER))
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 1000),
  panel("Copy strings", "\n".join(f'<p style="margin:0;font:500 13px \'IBM Plex Mono\',monospace;color:#959AAD">{k}</p><p style="margin:0 0 8px;font-size:14.5px;color:#E6E8F0">{v}</p>' for k, v in COPY)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 1000), panel("For Hugh", "\n".join(rule(c, t) for c, t in QS)), gap=32)
files["Main.dc.html"] = ("The calls", 1900, 2400, main)

def board(sfx, show, title, sub, tall):
    b = head(title, sub)
    b += h2("Tabs", "Today, then proposed.")
    b += row(fig2(f"wt-strip-base-{sfx}", "Today", "Decks, Wishlist, Spares.", show=show), fig2(f"wt-strip-prop-{sfx}", "Proposed", "Decks, Spares, Wishlist.", t="W3", show=show), gap=32)
    b += h2("Wishlist tab with many spares (W4)", "Colin wants 15 cards; you can spare 12.")
    b += row(*( [fig2("wt2-manytoday-390", "Today", "Three names, then 9 more; the commas inside names blur where one card ends.", show=show)] if sfx == "390" else [] ),
             fig2(f"wt2-many-{sfx}", "Proposed", "The count and one line at any count; the tiles and the filter list them.", t="W4", show=show), gap=32)
    b += h2("Wishlist tab", "")
    b += row(fig2(f"wt2-wl-{sfx}", "Trade on the call-out", "The Spares tab's call-out press, on the Your spares row.", t="W1 W3", show=show),
             fig2(f"wt-propose-{sfx}", "Trade pressed", "A new trade in place, on Your spares: Colin's wishlist cards first.", t="W1", show=show),
             fig2(f"wt2-heldwl-{sfx}", "Your offer to Colin waits", "No Trade press, as on the Spares tab (Q10).", t="W1", show=show), gap=32)
    b += h2("You have this", "")
    b += row(fig2(f"wt-sheet-{sfx}", "Trade beside Offer", "The spares sheet's quiet Trade; Offer stays the accent.", t="W2", show=show),
             fig2(f"wt-trade-{sfx}", "Trade pressed", "Lathliss on your side, the picker on Colin's spares. Back reopens You have this.", t="W2", show=show),
             fig2(f"wt-held-{sfx}", "Your offer to Colin waits", "Offer waiting in Trade's place.", t="W2", show=show),
             fig2(f"wt-live-{sfx}", "Already in a trade with Colin", "Open the trade › is the one action.", t="W2", show=show), gap=32)
    return b
files["Phone.dc.html"] = ("Phone · 390", 1900, 4300, board("390", 390, "Phone &#183; 390", "The shipped friend page and sheets, 390 wide.", 0))
files["Desktop.dc.html"] = ("Desktop · 1300", 2350, 2450, board("1300", 520, "Desktop &#183; 1300", "The same at 1300, shown at 40%.", 0))
os.makedirs(out, exist_ok=True)
x = 0; boards = {}; order = []
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}; order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T18:00:00Z"}, "title": "Trade from a friend's wishlist", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", list(files))
