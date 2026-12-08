# Store choice on set pages (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html

mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art", "sizes.json"))).items()}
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

def code(t): return f'<code style="font:500 13px \'IBM Plex Mono\',monospace;color:#E8C9A0">{t}</code>'

# ---------------- Main ----------------
main = head("Store choice on set pages · R1",
    "Addendum to the store choice handoff. The set page already prices in your store today: its grid reads the chosen store&#8217;s table and its cache is keyed on it. What it never does is say which store, or offer a way to buy from TCGplayer or Card Kingdom: the Send button simply disappears. These calls fix that with parts that already ship on the deck Shopping strip, so the store reads the same everywhere. Every frame is main&#8217;s own set page (Commander Masters fixture, 30 cards, 13 missing) with the change applied.")
main += row(panel("Calls", "".join([
    rule("V1", "<b>The store is named once, on the cost strip</b>, in the Shopping strip&#8217;s exact words: " + code("single-copy prices on Card Kingdom") + ", or " + code("TCGplayer market prices · averages of recent sales, so a listing can differ") + ". Mono 10, locked ink, right under the figure line and above the caveats. Same strings, same function (" + code("storeCopy.provenance") + "), so the label can&#8217;t drift. Cells stay bare figures, as everywhere else (store choice call 3)."),
    rule("V2", "<b>Changed in Settings only.</b> The line ends with the shipped " + code("· Change store") + " link to Settings&#8217; Store section, which washes on arrival. No switch on the set page: one setting, one place, the same door as the Shopping strip and the cart. (Today the set page never draws this link: its provider is not told the reader may change store.)"),
    rule("V3", "<b>Phone, folded</b>: the row stays " + code("$81.67 to finish · 13 of 13") + ". A store name doesn&#8217;t fit at 390 (Card Kingdom pushes it past what the row holds and the count truncates). <b>Unfolded</b>, the store line is the fold&#8217;s first line. The row&#8217;s spoken name gains the store: " + code("$81.67 at Card Kingdom. Show the full cost&#8230;") + ". Desktop&#8217;s strip is always open."),
    rule("V4", "<b>Sending the list.</b> Mana Pool keeps " + code("Send 13 to Mana Pool") + " (and " + code("Cart 1 of 2") + " past 99 cards, #3612). TCGplayer and Card Kingdom have no cart link, so the strip gains the Shopping strip&#8217;s foot: the no-link line, then " + code("Copy the list") + " and " + code("Open Mass Entry") + " / " + code("Open Deck Builder") + ". The list is the same filtered missing cards the Send would carry: filter to red rares and it copies those."),
    rule("V5", "<b>A card your store doesn&#8217;t sell</b>: its cell keeps the shipped dashed " + code("no stock") + " tag (spoken " + code("No price from Card Kingdom") + "), and the strip&#8217;s caveat says " + code("3 have no price from Card Kingdom and aren&#8217;t in this figure") + ". They stay in the copied list; the store&#8217;s paste page tells the reader which it can&#8217;t find. <b>None priced</b>: the figure reads " + code("no price") + ", the store line " + code("no prices from TCGplayer for these") + ", and the count line is dropped since it said the same thing again."),
]), w=1040), panel("Every press answers", "".join([
    rule("P1", "<b>Send / Cart N of M</b>: a link-out to a new tab. Pressed: the shipped 90% fill. The tab opening is the answer."),
    rule("P2", "<b>Copy the list</b>: Instant. At the press the label swaps to " + code("✓ Copied") + " for 1.5s and is announced. A failed copy has nothing left on screen to hold a line (a clipboard press, W4), so it raises the page toast " + code("Couldn&#8217;t copy the list. Try again.") + ". Today that failure is only read to a screen reader."),
    rule("P3", "<b>Open Mass Entry / Deck Builder</b>: a link-out, the shipped ExternalLink press."),
    rule("P4", "<b>Change store</b>: a navigation. Pressed, the link takes full ink; a slow load escalates to Settings&#8217; loading screen at 400ms (shipped); Settings arrives with the Store section washed."),
    rule("P5", "<b>The fold</b> (phone): shipped, opens at the press."),
]))) 
main += row(panel("Questions", "".join([
    rule("Q1", "The folded phone row names no store (V3). The fold&#8217;s first line and the spoken name do. Fine, or should the folded row trade its count for the store?"),
    rule("Q2", "The copy-failure toast (P2) is a new string. The deck Shopping strip and the cart use the same Copy the list, so they would take the same toast. Drawn here only."),
    rule("Q3", "Cards your store doesn&#8217;t sell stay in the copied list (V5). The alternative is leaving them out, which would make the copied count differ from the missing count."),
]), w=1040), panel("Follows from the store choice handoff", para(
    "Store choice call 3: one store at a time, named once per surface; figures stay bare. Call 2: Change store trails the provenance line. Call 4: TCGplayer&#8217;s accuracy note beside the figure only. Call 6: no cart link means copy and paste, and it already says the set page&#8217;s Send follows the store&#8217;s cart flag. Call 7: the shipped silence rules, store-named. The set index (/collection/sets) shows no prices, so nothing changes there.")))
emit("Main.dc.html", "Store choice on set pages", 2200, 1100, main, 0, 0)

PH = 300; DK = 900
def vendor(sh, name, note):
    return [h2(name, note), row(fig(f"sv-{sh}-1300", "Desktop · 1300", "", show=DK), fig(f"sv-{sh}-390", "Phone · folded", "", show=PH), fig(f"sv-{sh}-open-390", "Phone · unfolded", "", show=PH))]
body = head("A set page under each store", "The same set, the same 13 missing cards. Only the figure, the store line and the way to buy change.")
for b in vendor("mp", "Mana Pool (the default)", "Listing prices; the whole list goes to Mana Pool in one press.") + vendor("tcg", "TCGplayer", "Market prices, so the line carries the accuracy note beside the figure. No cart link: copy and paste into Mass Entry.") + vendor("ck", "Card Kingdom", "Listing prices. No cart link: copy and paste into Deck Builder."):
    body += b
emit("Stores.dc.html", "A set page under each store", 1700, 2720, body, 2300, 0)

body = head("Sending the list, and every press", "Mana Pool sends; TCGplayer and Card Kingdom copy. Desktop frames are cropped to the top of the page.")
body += h2("Send · Mana Pool", "P1. The phone draws the same button at the foot of the fold.")
body += row(fig("sv-mp-send-1300", "Pressed", "Send 13 to Mana Pool, pressed: opens Mass Entry in a new tab.", show=DK),
            fig("sv-zoom-send-rest", "At rest, 2&#215;", "", show=300), fig("sv-zoom-send", "Pressed, 2&#215;", "", show=300), fig("sv-mp-open-390", "Phone · unfolded", "", show=PH))
body += h2("Copy the list · TCGplayer and Card Kingdom", "P2, Instant: ✓ Copied at the press, for 1.5s.")
body += row(fig("sv-tcg-copied-1300", "TCGplayer · copied", "", show=DK), fig("sv-tcg-copied-390", "Phone", "", show=PH), fig("sv-ck-copied-390", "Card Kingdom · phone", "", show=PH))
body += row(fig("sv-ck-copied-1300", "Card Kingdom · copied", "", show=DK))
body += h2("Copy failed", "P2 refused: the page toast names the thing (W4). The label stays Copy the list, so the press can be tried again.")
body += row(fig("sv-ck-copyfail-1300", "Desktop", "", show=DK), fig("sv-ck-copyfail-390", "Phone", "", show=PH))
body += h2("Change store", "P4: pressed, the link takes full ink, then Settings&#8217; Store section opens washed (store choice Setting board).")
body += row(fig("sv-zoom-door-rest", "At rest, 2&#215;", "", show=525), fig("sv-zoom-door", "Pressed, 2&#215;", "", show=525), fig("sv-ck-door-1300", "Desktop", "", show=DK))
emit("Send.dc.html", "Sending the list, and every press", 2000, 4850, body, 0, 1220)

body = head("Cards your store doesn&#8217;t sell", "V5. Card Kingdom has no price for 3 of the 13 missing (some sold); TCGplayer has none for any (none sold).")
body += h2("Some not sold · Card Kingdom", "Avenger of Zendikar, Assimilation Aegis and Cayth carry the dashed no stock tag; the figure counts the other 10 and says so.")
body += row(fig("sv-ck-mixed-1300", "Desktop", "", show=DK), fig("sv-ck-mixed-390", "Phone · unfolded", "", show=PH))
body += h2("None sold · TCGplayer", "The figure reads no price and the store line says so once. Copy the list stays: TCGplayer may list them by name.")
body += row(fig("sv-tcg-none-1300", "Desktop", "", show=DK), fig("sv-tcg-none-390", "Phone · unfolded", "", show=PH))
emit("NotSold.dc.html", "Cards your store doesn't sell", 1400, 2440, body, 2300, 2840)

json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T01:30:00Z"}, "title": "Store choice on set pages", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", order)
