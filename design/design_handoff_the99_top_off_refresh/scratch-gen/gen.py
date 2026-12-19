# Top-off refresh R1 (2026-12-19). python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = "/mnt/project-files/top-off-refresh"
BLOB = json.load(open(ROOT + "/blobs.json"))
SZ = {k: tuple(v) for k, v in json.load(open(ROOT + "/art/sizes.json")).items()}
def src(k): return "art/"+k+".webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ["t1-" + key]; return fig("t1-" + key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("T1", "<b>The Maybeboard leads.</b> Cards on this deck's Maybeboard that are legal and not in the deck come first, in their own group: <i>Maybeboard · 3 to consider · your shortlist for this deck</i>. They are the player's own picks for this deck, and today the list never shows them."),
 ("T2", "<b>Groups by what the deck is short of, in Consider's words and order.</b> One flat list of 262 cards becomes Consider's shelves: roles short of target first, most short first (<i>Removal · you have 6 of 8</i>, in the warning ink), then Threats &amp; synergy, then roles at or over target. Inside a group the EDHREC ranking holds. Each group shows 6 rows (Consider's cap) and <i>Show all N ›</i>. On a phone the open list goes from 262 rows to about 36."),
 ("T3", "<b>The picks lead their group.</b> The rows the list opens with selected come first in their group, so the 3 picks are the first rows you read. A row you select later stays where you found it."),
 ("T4", "<b>The to-do row names the gap.</b> <i>Choose the last 3 · Short on removal. 3 from your collection fit.</i> in place of <i>262 candidates ranked by synergy. 3 you can sleeve.</i> It names only roles the list has a card for, and keeps today's line when nothing is short."),
 ("T5", "<b>A bulk control that would select what's already selected is gone.</b> The list opens on the collection pick, so on open you see <i>Select the 3 this deck needs</i> alone, with its buy note, or nothing at all. The rule is b3's own, which already drops a control that repeats the other."),
 ("T6", "<b>Held copies follow the rule (H1, H2, H6).</b> A card every copy of which is in another deck draws the buy tag at a new copy's price, says <i>◆ none free, in Tatyova</i> by its name, and counts in <i>N to buy · $X</i>. <i>Select the N this deck needs</i> takes a held copy only at $12 or under, and only as a buy. <i>Select N from my collection</i> never takes one, as today."),
 ("T7", "<b>Unchanged:</b> the columns, Set aside and Show it again, the cap line, the commit bar and its phone dock, and the record of passes on the deck page. No data work: a card's role is the server's own classifier (<i>primaryRole</i>), read where the list is built."),
]
QS = [
 ("Q1", "<b>A Maybeboard card you add leaves the Maybeboard?</b> <b>My recommendation:</b> yes, the same move as the box's own Add to deck."),
 ("Q2", "<b>The record of passes</b> (<i>Where these 99 cards came from · the seed · 1st top-off</i>) is September's wording too. <b>My recommendation:</b> leave it for this round and fold it into a copy pass, since it's on the deck page, not in this list."),
 ("Q3", "<b>6 rows a group</b>, Consider's cap. <b>My recommendation:</b> keep it, so the two lists read the same."),
]
FX = ("Every frame is the live deck page from current main (3eca708) with <i>proposal.diff</i> on top. The deck is Zimone at 96 of 99 after three removal cuts. "
      "The 262 candidates are real Simic cards in EDHREC's order with real prices; their synergy and inclusion figures are made up for the mock.")

b = head("Top-off refresh, R1", "The top-off (<i>Choose the last N</i>) was drawn in September for decks that came out of the create 31 short. Now a create fills to 99, so it mostly opens for 1 to 5 slots after a cut. " + FX)
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=460), gap=32)
b += h2("The to-do row, closed", "Desktop 1300.")
b += row(f("base-d-closed", "Today", "", show=1220))
b += row(f("d-closed", "R1", "", "T4", show=1220))
b += h2("The list, open", "Desktop 1300. Today the 3 picks sit somewhere in 262 rows; here they lead the first group the deck is short of.")
b += row(f("base-d-open", "Today", "One list ranked by synergy. Lands lead, the picks are far down.", show=1220))
b += row(f("d-open", "R1", "Maybeboard, then Removal with the picks first. One bulk control.", "T1 T2 T3 T5", show=1220))
MAIN_H = 3520
MAIN = page("Top-off refresh", 1440, MAIN_H, b)

b = head("Phone 390", "The list open, from the to-do row down. Today's list runs on for all 262 rows; R1's runs about 36, then Show all in each group.")
b += row(f("base-p-open", "Today", "The first 2100px of the list.", show=390), f("p-open", "R1", "Maybeboard, Removal, Threats &amp; synergy, Draw, Land, Ramp.", "T1 T2 T3", show=390),
         f("base-p-best", "Today, after Select the 3 this deck needs", "", show=390), f("p-best", "R1, after Select the 3 this deck needs", "The held Counterspell is a buy.", "T6", show=390), gap=36)
PH_H = 2400
PH = page("Phone", 1880, PH_H, b)

b = head("Held copies", "After <i>Select the 3 this deck needs</i>. Counterspell is owned, and its one copy is in Tatyova.")
b += row(f("base-held", "Today: free, deck unnamed", "", show=1220))
b += row(f("held", "R1: a buy, deck named", "", "T6", show=1220))
b += row(f("base-commit", "Today: nothing to buy", "", show=1220))
b += row(f("commit", "R1: counted", "", "T6", show=1220))
b += h2("The whole list after the press", "Desktop 1300.")
b += row(f("base-d-best", "Today", "", show=1220))
b += row(f("d-best", "R1", "", "T5 T6", show=1220))
HE_H = 2920
HE = page("Held copies", 1440, HE_H, b)

R2C = [
 ("C1", "<b>The list opens in the shipped sheet, not under the row.</b> <i>Choose ›</i> on the to-do row opens <i>Choose the last 3</i> in <i>ModalChrome</i>: a bottom sheet at 390, a 900px modal at 1300, the same container as the pass sheet, the trade picker and Suggested changes confirm. The deck list never moves, and closing the sheet goes back to the row."),
 ("C2", "<b>The commit bar is the sheet's pinned foot at both widths.</b> <i>Add 3 cards · Cancel · 99 of 99 when added · 1 to buy · $3.59</i> stays put while the groups scroll. On desktop it used to sit at the foot of the list; now it is always in reach."),
 ("C3", "<b>Less plumbing.</b> The sheet sits over the quick-add dock, so the dock no longer collapses on phones, the page foot no longer reserves a fixed bar, and the to-do row no longer toggles to <i>Close</i>. The row stays the only way in; <i>Top off on Your deck →</i> from Suggested changes opens the same sheet."),
 ("C4", "<b>The desktop rows fit at 900.</b> The columns are unchanged and nothing truncates in this fixture; the card column is what gives."),
 ("C5", "<b>R1's calls T1 to T7 stand inside the sheet</b>, groups, held copies and all."),
]
b = head("Top-off R2: the list in a sheet", "Hugh asked for a more current container than the drop-down above the deck list. " + FX)
b += row(panel("The calls", calls(R2C)), gap=32)
b += h2("Desktop 1300", "The sheet open over the deck page, before and after <i>Select the 3 this deck needs</i>.")
b += row(f("r2-d-open", "Open", "", "C1 C4", show=1220))
b += row(f("r2-d-best", "After the press", "The bar is the sheet's foot.", "C2", show=1220))
b += h2("Phone 390", "The same sheet from the bottom, over the deck page.")
b += row(f("r2-p-open", "Open", "", "C1 C3", show=390), f("r2-p-best", "After the press", "", "C2", show=390), gap=36)
R2_H = 2900
R2 = page("Top-off R2", 1440, R2_H, b)

files = {"R2.dc.html": (R2, "R2: in a sheet", 1440, R2_H), "Main.dc.html": (MAIN, "The calls", 1440, MAIN_H), "Phone.dc.html": (PH, "Phone", 1880, PH_H), "Held.dc.html": (HE, "Held copies", 1440, HE_H)}
os.makedirs(out, exist_ok=True)
x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html)
    boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-19T05:30:00Z"}, "title": "Top-off refresh", "launch": {"view": "canvas"}, "pages": [],
       "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print({k: v["h"] for k, v in boards.items()})
