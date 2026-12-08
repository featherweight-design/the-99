# Token scan and manage (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys

mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js"
def src(k): return BLOB[k] if mode == "canvas" else (f"art/tk2-{k[3:]}.webp" if k.startswith("r2-") else f"art/tk-{k}.webp")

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

ANSWER = ("<b>Tokens live in Cards, among your cards, the way ManaBox keeps them.</b> No tab of their own. "
 "A token is an ordinary tile or row with a <b>TOKEN</b> tag (the deck's token glyph and the word, in the mono kicker) where a card shows its rarity. "
 "A <b>Tokens</b> chip in the shipped Quick strip, last after Foil, shows them on their own; with no tokens it is not drawn, as every Quick chip. "
 "A token's count changes the way a card's does: open it, <i>Edit copies</i>, the shipped sheet with − / + and <i>Remove from collection</i>, then the shipped toast with Undo. "
 "Scanning is the shipped card scanner, which now reads tokens and tags them; Save puts them in Cards. "
 "The deck's hand mark reads the same count: none is <i>I have one</i>, one is <i>✓ I have one</i>, two or more is <i>✓ I have 3 ›</i>, a link to Cards with the Tokens chip on.")
CALLS = [
 ("T1", "<b>Where: inside Cards (R2, Hugh 12-08: no Tokens tab).</b> ManaBox, Moxfield and Archidekt all keep tokens in the one collection list. The tab strip is unchanged: Cards · Sets · Proxies · History · Wishlist."),
 ("T2", "<b>A token stays out of every card figure.</b> The head's <i>2,790 cards · 1,984 unique</i>, the collection's value and every Sets figure count cards alone. The list's own line counts what it shows (<i>Showing 4 of 18</i>). Decks claim cards, never tokens, so <i>In no deck</i> and the Availability menu leave tokens out (14, not 18)."),
 ("T3", "<b>The tile and the row.</b> The tile's sub-line draws the tag (compact, 14px, to fit the line) and the set where a card has <i>set · rarity</i>; the name keeps ×N. The row draws the tag after the name, type line as Scryfall writes it (<i>Token Creature — Goblin</i>), ×N and set as any row. A to Z among the cards by name."),
 ("T4", "<b>Empty, few, many are the Tokens chip.</b> No tokens: no chip (the Quick rule: a chip with nothing is not drawn). Few: <i>Tokens 4</i>, pressed it lists the four. Many: <i>Tokens 17</i>, the grid at any count, no fold. URL <code>?quick=token</code>, as the other chips."),
 ("T5", "<b>Card details for a token</b> (shipped <code>loadTokenDetail</code>) gains the receipt every owned card has: <i>IN YOUR COLLECTION ×3</i> with <i>Edit copies</i>. Nothing else on the token's details changes."),
 ("T6", "<b>Edit copies is the shipped sheet.</b> The line carries the TOKEN tag and no Foil chip (as the scan line, T7). − / + / <i>Remove from collection</i> / Save as shipped. <i>Add another printing</i> stays: a token's printings are already held per printing (Q2)."),
 ("T7", "<b>A scanned token reads as a token.</b> <code>TokenTag</code>: drawn above the name in the scanner's answer, under each Not sure pick, above the name on the Add cards line and at the end of a search result. Token lines draw no Foil chip."),
 ("T8", "<b>Hit, ambiguous, not found are the shipped scanner panels</b> (Scan board, unchanged from R1)."),
 ("T9", "<b>The deck's hand mark reads the same count.</b> 0: <i>I have one</i>. 1, any source: <i>✓ I have one</i>, whose press unmarks. 2 or more: <i>✓ I have 3 ›</i>, a link to <code>/collection?quick=token</code>, never an unmark. The upload-only fact <i>in your collection</i> retires."),
 ("T10", "<b>Undo.</b> Edit copies' toast: <i>Saved. Treasure ×4.</i> + Undo; <i>Treasure removed · 3 copies</i> + Undo. The deck's mark keeps #3610's <i>Elemental token marked as yours.</i> + Undo."),
]
PRESS = [
 ("P1", "<b>Save on a raise is Instant (shipped).</b> The sheet closes, details reopen at ×4 at the press, the write goes behind, the toast with Undo follows."),
 ("P2", "<b>A token's lower and remove go Instant too (new).</b> A card's lower waits on <i>Checking decks…</i> because the server may answer <code>wouldShort</code>; no deck claims a token, so nothing can ask. Remove closes the sheet onto the list, the row leaves on the list's re-read, the toast names it with Undo. <code>edit-copies-sheet</code> / <code>-host</code>: <code>removed</code> on the optimistic result. Press-registry row: <i>Edit copies Save (token)</i>, Instant."),
 ("P3", "<b>Refused: rolled back, said once.</b> The count goes back on the re-read and the shipped toast says <i>We couldn’t confirm that saved…</i> (W4: the sheet is gone, nothing holds a line). Same for a refused removal: the row comes back."),
 ("P4", "<b>Save in the Add cards sheet stays Waits</b> (shipped). Scanned tokens ride the same save and History entry."),
]
GAPS = [
 ("G1", "<b>The list payload has no tokens.</b> <code>loadCollectionList</code> reads cards alone; it gains the reader's tokens as <code>BrowseListCard</code>s with <code>kind: \"token\"</code> (set, quantity, art). <code>quickMask</code> stays cards'; the chip reads <code>kind</code>."),
 ("G2", "<b>Every card figure filters <code>kind</code>.</b> Head stats, value, Sets, Set ▾ counts, colour and type filters and the CSV export read cards; tokens join none of them (export: Q3)."),
 ("G3", "<b>One count, several sources.</b> <code>token_ownership</code> is one row with one source; a hand-edited upload count needs per-source quantities summed, so Replace removes only what the upload wrote."),
 ("G4", "<b>Edit copies for a token.</b> <code>loadEditSheet</code> / <code>editCollection</code> read and write <code>token_printing_holdings</code> + <code>token_ownership</code> for a token oracle id; the History entry and Undo take tokens back."),
 ("G5", "<b>The scan index has no tokens.</b> <code>scan-plan.ts</code> takes game layouts only; token printings need rows and the match answers <code>kind: \"token\"</code>."),
 ("G6", "<b>Receipt copy.</b> Add cards' saved receipt counts cards only; with tokens: <i>3 cards and 2 tokens added</i>."),
 ("G7", "<b>Fixture art.</b> Scryfall's image host is blocked here: only Treasure, Goblin, Elemental and Thopter carry real art. Others draw the colour ground; real art fills them in the build."),
]
QS = [
 ("Q1", "<b>The tag inside the Tokens chip view.</b> Every tile there is a token, so the tag repeats. Drawn: kept, one look everywhere. Drop it while the chip is on?"),
 ("Q2", "<b>Printings.</b> A token is held per printing (<code>token_printing_holdings</code>); Edit copies keeps <i>Add another printing</i> and the set chip. Drawn: yes."),
 ("Q3", "<b>Export.</b> Should Export include tokens (ManaBox's CSV does)? Proposed: yes, after the cards."),
]
COPY = [
 ("quickFilterCopy.chips.token", "Tokens"),
 ("tokensCopy.collection.tag", "Token"),
 ("row.haveMany(n)", "✓ I have 3"),
 ("row.haveManyAria(name, n)", "You have 3 Treasure tokens. See them in your collection."),
 ("(shipped) copies.saved / remove.toast", "Saved. Treasure ×4. · Treasure removed · 3 copies"),
]

def rules(items): return "\n".join(rule(c, t) for c, t in items)
def copytab():
    rows = "".join(f'<tr><td style="padding:6px 14px 6px 0;font:500 12px \'IBM Plex Mono\',monospace;color:#959AAD;vertical-align:top;white-space:nowrap">{k}</td><td style="padding:6px 0;font-size:13.5px;color:#E6E8F0">{v}</td></tr>' for k, v in COPY)
    return f'<table style="border-collapse:collapse">{rows}</table>'

main = head("Scan and manage tokens (R2)", "Brief 8.12, Hugh 12-08. R2: no Tokens tab (Hugh 5:42 PM MT); tokens sit in Cards as ManaBox keeps them. Drawn with the app's own components from the proposal on main 5c2ac11: phone 390 and desktop 1300.")
main += panel("The answer", para(ANSWER))
main += f'<div style="display:flex;gap:32px;align-items:flex-start">{panel("The calls", rules(CALLS))}<div style="width:760px;flex:none;display:flex;flex-direction:column;gap:32px">{panel("Presses and errors", rules(PRESS))}{panel("Open questions", rules(QS))}</div></div>'
main += f'<div style="display:flex;gap:32px;align-items:flex-start">{panel("Gaps for engineering", rules(GAPS))}{panel("Copy (new, for /copy-review)", copytab(), w=760)}</div>'
files["Main.dc.html"] = page("The calls", 1900, 2600, main)

D = 860
ph = lambda k, l, c, t=None: fig2(k + "-390", l, c, t=t)
dk = lambda k, l, c, t=None: fig2(k + "-1300", l, c, t=t, show=D)
dks = lambda k, l, c, t=None: fig2(k + "-1300", l, c, t=t)
r2p = lambda k, l, c, t=None: fig2("r2-" + k + "-390", l, c, t=t)
r2d = lambda k, l, c, t=None: fig2("r2-" + k + "-1300", l, c, t=t, show=D)

cd = head("Collection › Cards, with tokens", "Phone 390 × 844 (rows, the phone default); desktop 1300 shown at 860 (grid). Tokens 4 (few) and 17 (many).")
cd += h2("Phone · 390")
cd += row(r2p("cards", "Tokens among cards", "A to Z by name: Elemental ×2 between Dina and Ghalta, the tag after its name. Quick: Tokens 4.", "T3"),
          r2p("none", "No tokens (empty)", "No Tokens chip: a Quick chip with nothing is not drawn.", "T4"),
          r2p("chip", "Tokens chip on (few)", "The four tokens. In no deck reads 14: tokens are never claimed.", "T2 T4"),
          r2p("chipmany", "Tokens chip on (many)", "Seventeen, no fold. Colour grounds where this environment had no art (G7).", "T4"))
cd += h2("Desktop · 1300")
cd += row(r2d("cards", "Tokens among cards", "Elemental's tile: TOKEN · SLD where a card has set · rarity.", "T3"), r2d("none", "No tokens", "", "T4"))
cd += row(r2d("chip", "Tokens chip on (few)", "", "T4"), r2d("chipmany", "Tokens chip on (many)", "", "T4"))
files["Cards.dc.html"] = page("Tokens in Cards", 1900, 3600, cd)

ed = head("Change a token's count · every press answers", "Card details › Edit copies, the shipped sheet. Treasure ×3.")
ed += h2("Phone · 390")
ed += row(r2p("detail", "Treasure's details", "IN YOUR COLLECTION ×3 with Edit copies, as any owned card.", "T5"),
          r2p("edit", "Edit copies", "The line: TOKEN tag, the printing chip, − 3 +, no Foil.", "T6"),
          r2p("editplus", "+ pressed", "4 at the press, +1 under it and in the foot; Save lights.", "T6"),
          r2p("saved", "Save pressed", "At once: details at ×4, the toast with Undo.", "P1 T10"))
ed += row(r2p("failed", "Save refused", "The count goes back to ×3; the shipped toast says so.", "P3"),
          r2p("remove", "Remove from collection", "Treasure leaves your collection. · Keep them / Remove 3 copies.", "T6"),
          r2p("removed", "Remove 3 copies pressed", "No Checking decks wait: the sheet closes onto the list, Treasure is gone, the toast with Undo.", "P2 T10"))
ed += h2("Desktop · 1300")
ed += row(r2d("detail", "Details", "", "T5"), r2d("edit", "Edit copies", "", "T6"))
ed += row(r2d("saved", "Save pressed", "", "P1"), r2d("failed", "Save refused", "", "P3"))
ed += row(r2d("remove", "Remove", "", "T6"), r2d("removed", "Removed", "", "P2 T10"))
files["Edit.dc.html"] = page("Change a count", 1900, 5200, ed)

sc = head("Scan a token", "The shipped scanner and Add cards sheet. Phone: the full-screen camera; desktop: the webcam panel in the 480 sheet. The camera picture is a still.")
sc += h2("Phone · 390")
sc += row(ph("scan-hit", "Hit", "The sure panel: TOKEN tag, name, Scryfall's type line, Add to the list.", "T7 T8"),
          ph("scan-held", "Held (pressed)", "Pointer down holds the guess: Held, the press deepens (shipped V4).", "P1"),
          ph("scan-ambiguous", "Ambiguous", "Not sure: three tokens, each tagged. In sleeves, the tilt line.", "T8"),
          ph("scan-notfound", "Not found", "The closest three are cards (no tag). None of these opens the search.", "T8"),
          ph("sheet-search", "Search instead", "The sheet's search finds the Thopter token, tagged, beside Sai.", "T7"),
          ph("sheet-review", "Review", "Token lines carry the tag and no Foil chip; one Save puts cards and tokens in Cards.", "T7 P3"))
sc += h2("Desktop · 480 sheet")
sc += row(dks("scan-hit", "Hit", "", "T8"), dks("scan-held", "Held", "", "P1"), dks("scan-ambiguous", "Ambiguous", "", "T8"))
sc += row(dks("scan-notfound", "Not found", "", "T8"), dks("sheet-search", "Search instead", "", "T7"), dks("sheet-review", "Review", "", "P3"))
files["Scan.dc.html"] = page("Scan a token", 1900, 3200, sc)

dc = head("The deck's hand mark reads the same count", "The shipped Tokens box. Treasure 3 in Cards, Goblin 1, Elemental and Thopter none.")
dc += h2("Phone · 390")
dc += row(ph("deck", "Before", "Treasure: ✓ I have 3 ›, a link to Cards with the Tokens chip on. Goblin: ✓ I have one. Elemental: I have one.", "T9"),
          ph("deck-pressed", "I have one on Elemental", "Held at the press, the dot fills, Add to Shopping leaves; the receipt with Undo (#3610).", "T9 T10"))
dc += h2("Desktop · 1300")
dc += row(dk("deck", "Before", "", "T9"), dk("deck-pressed", "Pressed", "", "T10"))
files["Deck.dc.html"] = page("Deck hand mark", 1900, 2100, dc)

os.makedirs(out, exist_ok=True)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
