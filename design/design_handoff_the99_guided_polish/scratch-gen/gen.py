# Guided polish R1 canvas. python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]; D = "/mnt/project-files/guided-polish"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(D + "/blobs.json")); SZ = {k: tuple(v) for k, v in json.load(open(D + "/art/sizes.json")).items()}
def src(k): return ("art/" + k + ".webp") if os.environ.get("LOCAL") else BLOB[k]
def pair(k, label, cap="", show=None):
    w, h = SZ["gp-base-" + k]; s = show or w
    return row(fig("gp-base-" + k, w, h, label + ", now", "On main today.", show_w=s, t="NOW"), fig("gp-prop-" + k, w, h, label + ", proposed", cap, show_w=s, t="NEW"), gap=32)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
S = [
 ("S1", "<b>Every offered strategy gets its icon.</b> The sheet passes EDHREC's names (<i>elves</i>, <i>graveyard</i>), which the icon lookup didn't know, so about a dozen fell to the dashed circle. Each now maps to the existing icon that reads the same. Creature types get the spears, and <b>Graveyard</b> gets one new drawing: the graveyard-hate stone without its strike. The fix also covers precon Upgrade and the Ready screen, which use the same icon. An Overview plan (free text) keeps the dashed circle."),
 ("S2", "<b>The budget field fills the width</b> of the step on the phone and on desktop. The 200px cap is gone."),
 ("S3", "<b>Build toward Elves keeps its pink while the deck is made:</b> the busy edge plus <i>Building…</i>, at the same width. It used to go natively disabled, which drew the grey unavailable look. That's a create press, so it takes a waiting word (K2, 2026-12-19)."),
 ("S4", "<b>Unselected radios read on the dark ground:</b> a 1.5px <code>--fg-faint</code> ring and a <code>--border-strong</code> card edge, matching Help me choose's choice rows and the checkbox. precon Upgrade's steps share this look, so they change too."),
 ("S5", "<b>Which cards it can use, said plainly.</b> Sub: <i>All three start from your cards. A card already in another deck counts as a buy.</i> Only cards I own: <i>Buys nothing. Basics fill what your cards can’t.</i> Buy some cards: <i>Buys what’s missing, up to $12 a card. They land in Shopping.</i> Buy within a budget: <i>Buys what’s missing, up to $12 a card and a total you set. They land in Shopping.</i> (The budget mode always kept the $12 card limit. The old line hid it.)"),
]
DK = [
 ("D1", "<b>The foot sits on one line.</b> Combos and tokens are taller on touch screens (44px hits), and the row aligned tops, so the dots and <i>No version yet</i> rode high. Items now centre, and <i>Where these 99 cards came from</i> uses the same box as the other links. A wrapped line still starts with its dot, which is the existing rule."),
 ("D2", "<b>One figure that counts down.</b> <i>46 cards</i> replaces <i>48 placed, 46 still here · 2 removed since</i>. A line with nothing left keeps <i>undone</i> / <i>all N now yours</i>."),
 ("D3", "<b>The seed is now Auto fill</b>, which matches the auto tags and <i>Clear all auto</i>. Its line says where the cards came from: <i>from your collection, roles and lands first, then what EDHREC decks play most.</i> Top-offs keep their name, since their line already says you chose them."),
 ("D4", "<b>The guided build gets its own line</b> between Auto fill and the top-offs: <i>14 cards: swapped in by the guided build, toward Elves. 6 to buy.</i> It has Show these and Undo these 14, which puts the cut cards back. Today its swaps land as your own edits, and the ledger can't account for them."),
]
RD = [
 ("R1", "<b>How it was built</b>, under the facts on the Ready screen. It has one row per source: cards from your collection, cards swapped in toward the strategy (with their buy count), and slots still open. These are the same figures the ledger shows on the deck."),
 ("R2", "<b>How Elves plays:</b> two or three sentences naming the cards that carry the plan, written by the same model call that picks the swaps, so no extra credits. This is the guided build's own why. The Analysis Overview stays the full read."),
]
Q = [
 ("Q1", "Should <b>Undo these 14</b> on the guided line put the cut cards back? I recommend yes, to match the top-off lines. The alternative is Show these only."),
 ("Q2", "Should <b>How Elves plays</b> come from the run's own call? I recommend yes: it's free and ready when the run is. The alternative is a link to the Analysis Overview, which needs an Analyze."),
]
E = [
 ("E1", "<code>fill_passes.kind</code> gains <code>'guided'</code> (check-constraint migration) and a strategy label. The guided adds become auto rows in that pass, so Clear all auto and the ledger cover them."),
 ("E2", "The run's reply schema and <code>guided_builds</code> gain <code>plan</code> (one short paragraph through the same checks as the swap reasons)."),
 ("E3", "A guided budget isn't passed to the create's fill, so held-copy buys the fill places don't count toward it (held-copy rule: every budget). Pass it in."),
 ("E4", "Ready's <i>slots left</i> is the seed's <code>openSlots</code> minus what's been placed since. 0 hides the row."),
]
b = head("Guided build polish: Thranduil notes, R1", "From your build of Thranduil: the picks sheet, the deck's foot and ledger, and an overview before the deck. Every frame was rendered from current main (4374c0cf): NOW is main, NEW is the proposal. Phone 390 first, desktop after.")
b += row(panel("Your questions, answered from the code", para("<b>Which cards each option uses.</b> All three start from your cards, and a free copy (not in another deck) costs $0. A card that's only in another deck counts as a buy at a new copy's price (held-copy rule). Only cards I own buys nothing and never takes one. Buy some cards: up to $12 a card, no total. Buy within a budget: the same $12 a card, plus your total. The total is the only difference.") + para("<b>Seed and top-off.</b> <i>(Corrected in R1b.)</i> Making the deck writes two passes by itself: the seed is the role floors and the mana base, from your cards first; the 1st top-off is the rest, the cards EDHREC decks for this commander play most, placed with no choice from you. A later top-off is one you choose in <i>Choose the last N</i>. The guided build's swaps aren't in the ledger at all today (D4)."), w=660), panel("Open questions", calls(Q), w=660), gap=32)
b += panel("Calls", calls(S + DK + RD))
b += panel("For engineering", calls(E))
open(os.path.join(out, "Main.dc.html"), "w").write(page("Calls", 1460, 2000, b))

b = head("The picks sheet", "S1–S5. Hugh's Thranduil picks: Elves, bracket 4, Buy within a budget $200, with his words.")
b += h2("Phone 390")
b += row(pair("strat-390", "Strategy", "S1: spears for Elves, the stone for Graveyard.", 300), pair("cards-390", "Cards, nothing picked", "S4 rings and edges, S5 copy.", 300), gap=64)
b += row(pair("budget-390", "Budget picked", "S2 full width.", 300), pair("busy-390", "Pressed", "S3: pink, busy edge, Building…", 300), gap=64)
b += h2("Desktop 1300 (720 dialog)")
b += pair("strat-1300", "Strategy", "", 640)
b += pair("budget-1300", "Budget picked", "", 640)
b += pair("busy-1300", "Pressed", "", 640)
open(os.path.join(out, "Sheet.dc.html"), "w").write(page("Picks sheet", 1460, 5200, b))

b = head("The deck: foot and ledger", "D1–D4. In the to-do card on Thranduil. The rows above the foot don't change. NEW adds the guided line (48 auto fill + 14 guided + 37 top-off = 99).")
b += h2("Phone 390")
b += pair("foot-390", "The foot", "D1: dots and words on one line.", 390)
b += row(pair("led-390", "Ledger open", "D2–D4.", 382), gap=32)
b += row(pair("ledrm-390", "After removing 2 auto-fill cards", "D2: 48 counts down to 46, no recount clause.", 382), gap=32)
b += h2("Desktop 1300")
b += pair("led-1300", "Ledger open", "", 640)
open(os.path.join(out, "Deck.dc.html"), "w").write(page("Deck foot and ledger", 1460, 3700, b))

b = head("Ready: why it was built this way", "R1–R2. The run's last screen, before Open Thranduil. The figures are illustrative (14 swaps, 37 slots left as in your deck). The plan text is a stand-in for the model's.")
b += row(pair("rd-390", "Phone 390", "", 390), gap=32)
b += pair("rd-1300", "Desktop", "", 640)
open(os.path.join(out, "Ready.dc.html"), "w").write(page("Ready overview", 1460, 2700, b))

def one(k, label, cap="", show=None):
    w, h = SZ["gp-r1b-" + k]; return fig("gp-r1b-" + k, w, h, label, cap, show_w=show or w, t="R1B")
R1B = [
 ("F1", "<b>No dot starts a line.</b> When the foot wraps, the segment that moves down drops its dot. If dropping the dot would let it fit back on the line above, it stays below, so a dot never decides the wrap. The dot between two segments on the same line stays."),
 ("T1", "<b>The ledger names where each pass came from.</b> <b>Foundation</b>: the roles and the mana base, from your cards first. <b>Best fits</b> (was <i>1st top-off</i>): what EDHREC decks for this commander play most, placed when the deck was made. <b>Guided</b>: the build's swaps toward the strategy. Only a pass you pick in <i>Choose the last N</i> is called a top-off and says <i>you chose them</i>, numbered among your own (the first is <i>1st top-off</i>)."),
 ("T2", "<b>Ready, redrawn.</b> <i>How it was built</i> becomes one bar with a key: Foundation, Best fits and Guided in proportion, with each part's buy count. <i>How Thranduil plays</i> (the deck\'s name, Hugh 2026-12-20) reuses the Overview's own game plan (Early, Mid, Close, each led by its card's art) instead of a paragraph, under the strategy's icon."),
 ("E5", "fill_passes needs an <code>origin</code> ('create' or 'player') so the create's residual top-off reads as Best fits. Existing rows: ordinal 1 written in the same create as the seed is 'create'. Player top-offs number among themselves."),
 ("E6", "The run stores <code>built</code> (part counts and buys) and <code>plan</code> (three stages with [[card]] marks, resolved to the deck's cards for art). Ready hides <i>How Elves plays</i> when the run has no plan."),
]
b = head("R1b: your three notes", "The foot's stray dot, the 1st top-off's wording, and a better-looking Ready. Rendered from main 4374c0cf plus the proposal. Figures are illustrative: 58 + 27 + 14 = 99 cards.")
b += panel("Calls", calls(R1B))
b += h2("Ready overview")
b += row(one("rd-390", "Phone 390", "T2."), one("rd-1300", "Desktop 1300", "T2. Stages sit side by side from md, as in the Overview.", 736), gap=48)
b += h2("Deck foot and ledger")
b += row(one("foot-390", "Foot, phone", "F1: line 2 starts with 7 tokens, no dot."), one("led-390", "Ledger, right after the build", "T1."), one("ledrm-390", "After 2 removed and a top-off you chose", "T1: 58 counts down to 56; the 1st top-off is yours."), gap=40)
b += one("led-1300", "Ledger, desktop", "Label column widened to fit Best fits.", 696)
open(os.path.join(out, "R1b.dc.html"), "w").write(page("R1b", 1460, 3900, b))

c = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-20T15:20:00Z"}, "title": "Guided build polish (Thranduil notes)", "launch": {"view": "canvas"}, "pages": [],
 "boards": {"R1b.dc.html": {"x": -1540, "y": 0, "w": 1460, "h": 3900, "title": "R1b: your three notes"}, "Main.dc.html": {"x": 0, "y": 0, "w": 1460, "h": 2000, "title": "The calls"}, "Sheet.dc.html": {"x": 1540, "y": 0, "w": 1460, "h": 5200, "title": "Picks sheet"},
  "Deck.dc.html": {"x": 3080, "y": 0, "w": 1460, "h": 3700, "title": "Deck foot and ledger"}, "Ready.dc.html": {"x": 4620, "y": 0, "w": 1460, "h": 2700, "title": "Ready overview"}},
 "order": ["R1b.dc.html", "Main.dc.html", "Sheet.dc.html", "Deck.dc.html", "Ready.dc.html"], "notes": {}, "designSystems": []}
json.dump(c, open(os.path.join(out, "canvas.json"), "w")); print("ok")
