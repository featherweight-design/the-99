# Review changes refresh R1 (2026-12-19). python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]
tok = open(os.path.join(os.path.dirname(__file__), "helpers.py")).read()
SUPPORT = "./support.js"
exec(tok)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOB = None
SZ = {k: tuple(v) for k, v in json.load(open(ROOT + "/art/sizes.json")).items()}
def src(k): return "art/" + k + ".webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ["r1-" + key]; return fig("r1-" + key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("R1", "<b>A first commit shows what it costs.</b> Every new deck now comes out of the create at 99 auto cards, so <i>Commit as v1</i> is the most common way onto this page. Today the commit sheet says <i>99 cards · 0 to buy · 0 released</i> and draws no money block, because a brew has no draft to price. R1 prices the whole list for v1: the sheet's shipped <i>To buy</i> block with the count, the total and the breakdown, and <i>See them in Shopping →</i> to the deck's Shopping view (at both widths), since a first commit has no rows on this page to point back up to. Data work: the route prices a brew's list the way a draft's adds are priced."),
 ("R2", "<b>The commit says it keeps the auto cards.</b> A commit retires every auto tag (it has since Sept 28), and nothing on the page says so. The sheet's lede gains one sentence: <i>It keeps all 14 auto cards.</i> (<i>all 99</i> on v1), in the deck toolbar's own word, beside its <i>Keep all</i>. The Coming in column's note leads with the count: <i>14 auto · 10 free · 4 to buy</i>. The per-row auto tag stays, as on the deck page."),
 ("R3", "<b>One count of what to buy.</b> Today the chip says <i>4 to buy $44.91</i> and the column note under it says <i>2 sleeved · 2 to buy</i>. Under the held-copy rule a copy another deck holds is a buy (H1), so the note counts it as one: <i>10 free · 4 to buy</i>. The <i>2 can be pulled</i> chip still counts the pulls, and each held row still names its deck and keeps <i>Pull it</i>. The sheet's breakdown says <i>2 in other decks</i> for <i>2 still sleeved elsewhere</i>."),
 ("R4", "<b>Rows group the way you read the deck.</b> The columns group by type only. R1 adds Suggested changes' own <i>Group · By type | By role</i> switch, sharing the deck page's stored grouping, so a top-off chosen by what the deck is short of (the top-off refresh's role groups) reads back here as Ramp, Draw, Removal, Land, Threats &amp; synergy. On desktop it sits right of the chips; on a phone, left-aligned above Coming in, as Suggested changes puts it."),
 ("R5", "<b>A nought is never drawn</b> in either footer: <i>99 cards · 4 to buy</i>, not <i>· 0 back in the pool</i>. The chips already follow this rule."),
 ("R6", "<b>Unchanged:</b> the heading and lede, the what-changed strip, the chips, the In / Out tabs on a phone, the rows (Pull it, Put back, the source picker), the commit sheet's note field and its two buttons, and Discard."),
]
QS = [
 ("Q1", "<b>v1's money block links to Shopping</b> rather than listing the buys on this page. <b>My recommendation:</b> link, since Shopping already lists them by role with stores, and 99 rows on this page would repeat the deck."),
 ("Q2", "<b>By tag</b> isn't offered here, as Suggested changes doesn't offer it; a stored By tag reads as By type. <b>My recommendation:</b> keep it to two, matching Suggested changes."),
]
FX = ("Every frame is the live page from current main (86d3a40) with <i>proposal.diff</i> on top, on the top-off refresh's deck: Zimone, <i>Prime Time</i>. "
      "Card names, types and prices are real Scryfall data; who holds what is made up (Counterspell in Tatyova, Seedborn Muse in Elves, as in the top-off canvas).")

b = head("Review changes refresh, R1", "The review page (<i>Review</i> on the deck's to-do row, and <i>Commit as v1</i>) was last drawn on Oct 10, before auto-fill. Now a new deck arrives with 99 auto cards, and a top-off adds more. " + FX)
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=460), gap=32)
b += h2("Commit as v1, a new deck", "Desktop 1300. The fill placed 99 auto cards, 3 of them not owned ($29.60).")
b += row(f("base-v1-d", "Today", "0 to buy, no money block.", show=1220))
b += row(f("v1-d", "R1", "The deck's real cost, a link to Shopping, and the auto cards named.", "R1 R2 R5", show=1220))
b += h2("After a 14-card top-off", "Desktop 1300. An Only cards I own build committed at 85, then Choose the last 14. 2 not owned, 2 held by other decks.")
b += row(f("base-fill-d", "Today: by type", "", show=600), f("fill-d", "R1: By role selected", "", "R2 R3 R4", show=600), gap=20)
b += row(f("base-commit", "Today: the sheet", "", show=600), f("commit", "R1: the sheet", "", "R2 R3 R5", show=600), gap=20)
MAIN_H = 3450
MAIN = page("Review changes refresh", 1440, MAIN_H, b)

b = head("Phone 390", "The same three moments at phone width.")
b += row(f("base-v1-p", "Today: v1", "", show=390), f("v1-p", "R1: v1", "The Shopping link shows on a phone too.", "R1 R2", show=390),
         f("base-fill-p", "Today: 14 in", "", show=390), f("fill-p", "R1: 14 in, By role", "", "R3 R4", show=390), f("commit-p", "R1: the sheet", "", "R2 R3", show=390), gap=32)
PH_H = 2520
PH = page("Phone", 2200, PH_H, b)

b = head("The small case", "Your top-off story: v1, then Krosan Grip and Pongify cut and Fierce Guardianship and Swan Song topped off. 2 in, 2 out, nothing to buy.")
b += row(f("base-top-d", "Today", "", show=1220))
b += row(f("top-d", "R1: By role", "Removal heads both columns.", "R4", show=1220))
b += row(f("top-commit", "R1: the sheet", "", "R2 R5", show=1220))
b += row(f("base-top-p", "Today, phone", "", show=390), f("top-p", "R1, phone", "", "R4", show=390), gap=32)
SM_H = 3250
SM = page("The small case", 1440, SM_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1440, MAIN_H), "Phone.dc.html": (PH, "Phone", 2200, PH_H), "Small.dc.html": (SM, "The small case", 1440, SM_H)}
os.makedirs(out, exist_ok=True)
x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html)
    boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-19T06:20:00Z"}, "title": "Review changes refresh", "launch": {"view": "canvas"}, "pages": [],
       "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print({k: v["h"] for k, v in boards.items()})
