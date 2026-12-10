# All-decks Stats page R3 (2026-12-10): canvas boards. python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "..", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or min(w, 1780), t=t)

SCALLS = [
 ("S1", "<b>Every card open, in the deck Stats tab's card.</b> The same frame the deck's own Stats tab draws (title, its count on the right, one rule under the head). The folds, their one-line summaries and Expand all retire."),
 ("S2", "<b>Last played stays near the top</b> (R2). From 768: top row When each deck last played beside Brackets over Colors; then Deck by deck full width; then Cards your decks share over This deck among yours, beside Your collection. A phone reads one column: Last played, Deck by deck, Brackets, Colors, Shared, This deck among yours, Collection."),
 ("S3", "<b>The view row is unchanged:</b> Decks · Stats, All decks / Finished only, and the scope line. Finished only narrows every card, as today."),
]
TCALLS = [
 ("T1", "<b>One row per deck, its own figures:</b> name and identity, bracket mark (26px full mark, so bracket 1 reads as clearly as the rest), then Value in whole dollars right beside it (R2), then Avg. MV, Lands, and Ramp, Draw and Removal as the deck Jobs card's squares (one per copy, in the job's colour, count first)."),
 ("T2", "<b>Every column head sorts</b>, most first then by name (the shipped Jobs card's rule, <i>Press a column to sort.</i>); <b>Value by default</b> (R2: deck cost). The deck chosen in This deck among yours is named in accent, as Jobs and Worth mark it today."),
 ("T3", "<b>Phone: one figure per row, picked from the app's Sort menu</b> (R2, replaces the cramped switch): the <i>Sort · Value ▾</i> pill the Suggested changes toolbar draws, opening Value, Ramp, Draw, Removal, Lands, Avg. MV, Bracket. Each row keeps its bracket mark; jobs draw squares, Lands, Avg. MV and Value a bar in Worth's look."),
 ("T4", "<b>It takes over Jobs, deck by deck and What each deck is worth</b>, whose rows were these same decks. The price line moves to its foot. A deck with no build figures, or no bracket, shows a dash."),
]
LCALLS = [
 ("L1", "<b>Stalest first</b>, since the card is for decks you have not played, or not lately. Never played stays on top in its dashed box. Then every played deck sits under the age of its last game: Over 3 months ago, 1 to 3 months ago, Last 30 days, Last 7 days; stalest first in each. A group with no deck is not drawn."),
 ("L2", "<b>Each deck's games are its own row</b> of the Results card's beads, oldest to newest, so W and L never stack on another deck's timeline. Up to 12 beads (8 on a phone); older games count in a <i>+N</i> ahead of them."),
 ("L3", "<b>Right column:</b> <i>2 days ago</i> over <i>won 3 of 7</i>. The totals line and See every game › stay. <i>Right edge is today.</i> retires with the timeline."),
]
BCALLS = [
 ("B1", "<b>Two cards, Brackets and Colors</b>, so they pair up in the two stacks."),
 ("B2", "<b>Only ranges a deck can hold:</b> 1–2, 2, 3, 4, 4–5. The analysis never stores 1, 2–3, 3–4 or 5 alone (<code>isReachablePermits</code>), so those rows are gone. A row draws only when a deck sits on it, and not analyzed only when a deck is."),
 ("B3", "<b>Colors is unchanged inside</b>: the mana symbols, one bar segment per deck, the count line."),
 ("B4", "<b>Declared bracket as a mark, not words</b> (R2): a deck chip whose analysis differs from its declared bracket ends in the small declared mark (named <i>declared 3</i> to a screen reader), so the chip stays on one line. The <i>colorless</i> word on chips goes too; the hollow pip says it."),
]
PCALLS = [
 ("P1", "<b>The clustered mark retires everywhere it is drawn:</b> every deck name in Stats, the deck select, the Games view's Most played, and Deck › Games › Matchups › Colors. In its place the app's identity pips (<code>IdentityPips</code>): the squared WUBRG pips the commander rows, deck spines and seat picker already draw, after the name as on commander rows."),
 ("P2", "<b>Colorless is one hollow square</b> in <code>--fg-faint</code>, opt-in, so lists that line decks up still say it; commander rows and spines keep drawing nothing, as shipped."),
 ("P3", "<b>Matchups, Colors:</b> the pips sit in the thumb's tile (the <code>--elevated</code> ground the friend initials use), 7px so five fit, the same slot as art and initials on the other two splits."),
]
OCALLS = [
 ("O1", "<b>Cards your decks share, Your collection, put to work and This deck among yours</b> are unchanged inside; only their frame changes. A tile's <i>See it among your decks</i> now scrolls to This deck among yours and focuses its select (there is no fold to open)."),
 ("O2", "<b>Loading skeleton:</b> it has its own thread. If this layout lands, the skeleton follows it: Deck by deck full width, then the two stacks."),
]
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

R2 = [
 ("1", "<b>Phone sort:</b> the condensed switch becomes the app's Sort menu pill, and Value (deck cost) is a sort, first in the menu and the default everywhere. T2 T3"),
 ("2", "<b>Desktop:</b> Value sits right after Bracket. T1"),
 ("3", "<b>Phone tab bar mid-page:</b> that was my screenshot (a full-page capture froze the fixed bar where the viewport ended), not the design. Re-shot; the bar sits at the foot."),
 ("4", "<b>Last played near the top:</b> kept, and moved up. It is not redundant with Decks › Games: Games lists games, so a deck you never played or have not played in months never shows there. This card lists decks, stalest first. S2"),
 ("5", "<b>Declared X:</b> now the small declared bracket mark at the end of the chip. B4"),
 ("6", "<b>Bracket 1 too small:</b> the table draws the full 26px mark, not the 22px chip form. T1"),
]
R3 = [
 ("H1", "<b>Every card is the deck tabs' one box</b> (<code>DeckBox</code> + <code>DeckBoxBand</code>, the deck details heading sweep): the accent diamond, the display face at 15/17, the count in mono <code>--accent-text</code> right after the title, on the rail band with a hairline under it. It replaces the Stats card's own serif head (Tailwind's default serif, with no theme token), so <code>Shell</code> changes once and <b>the deck's own Stats tab takes the same head</b> (Desktop board, last row)."),
 ("H2", "<b>Links and footnotes move to the foot band</b> (<code>DeckBoxFoot</code>): See every game › on Last played; Press a column to sort · prices on Deck by deck."),
 ("H3", "<b>Last played's age groups use Your deck's group head</b> (◆, display 15/16, mono count), in sentence case: Over 3 months ago, 1 to 3 months ago, Last 30 days, Last 7 days. Mono labels inside cards (column heads, THE BUILD, IN A DECK) take the refresh's 0.06em tracking."),
 ("H4", "<b>Accent for place and choice</b> (theme accents A1): the sorted column's head is <code>--accent-text</code> with its ↓, and the deck picked in This deck among yours keeps its accent name. Buttons stay bone; the Decks · Stats and All decks switches already wear the chosen look from main."),
 ("H5", "<b>No dashed edges for a state</b> (dashed retired with K5): the Never played well is a plain hairline box on the rail ground, and a not-analyzed bracket chip is a plain hairline chip with no ground."),
]
b = head("All-decks Stats page, R3",
  "Decks › Stats, redrawn from current main (5541f80) with a sample of 18 decks, 9 of them played. The page now reads like a deck's own Stats tab: every card open, a deck-by-deck table first, the last-played card turned into rows you can scan for stale decks, only brackets a deck can have, and the app's square identity pips in place of the clustered mark. Phone and desktop share every call.")
b += panel("R3: style pass (headings, accent)", calls(R3))
b += panel("R2: your six notes", calls(R2))
b += row(panel("Layout", calls(SCALLS)), panel("Deck by deck", calls(TCALLS)), gap=28)
b += row(panel("When each deck last played", calls(LCALLS)), panel("Brackets and Colors", calls(BCALLS)), gap=28)
b += row(panel("Identity pips", calls(PCALLS)), panel("The rest", calls(OCALLS)), gap=28)
b += h2("Open questions (drawn with the recommendation)")
b += calls([
 ("Q1", "Last played reads stalest first. Newest first is the other reading. <b>Rec: stalest first</b>, since that is what the card is for."),
 ("Q2", "With every card open the phone page is long (about 5,900px for 18 decks; the deck Stats tab is long the same way). <b>Rec: keep all open</b> to match the deck tab, rather than keep folds on phones only."),
])
b += h2("Proposed, desktop 1300", "The whole page. Full size on the Desktop board.")
b += row(f("r3-prop-p-1300", "Proposed R3", "Last played and Brackets/Colors on top, Deck by deck full width.", "S1 S2", show=880), f("r3-prop-p-390", "Proposed R3, phone", "One column, Last played first.", "S2", show=300), gap=40)
MAIN = page("All-decks Stats page", 1900, 6900, b)

b = head("Desktop 1300", "Left: main today, with every fold opened. Right: proposed.")
b += row(f("base-cur-1300", "Today", "Seven folds; the timeline, nine bracket rows (four always empty), Jobs and Worth as separate cards.", show=860),
         f("r3-prop-p-1300", "Proposed R3", "Same data.", "S1 S2 T1 L1 B2 B4 P1", show=860), gap=40)
b += h2("Deck by deck, sorted by Ramp", "Value leads by default; a press on the Ramp head sorts most first, ↓ moves with it.")
b += f("r3-prop-p-1300-ramp", "Ramp pressed", "Bracket then Value, then the build figures.", "T1 T2", show=1300)
b += h2("The deck's own Stats tab", "Shell is shared, so the per-deck tab takes the same band. Today (main) above, proposed below; Curve, Jobs and Money drawn, the rest as titled empty cards.")
b += row(f("r3-base-d-1300", "Today", "Serif head, its count at the far end.", show=860), f("r3-prop-d-1300", "Proposed", "", "H1", show=860), gap=40)
DESK = page("Desktop", 1900, 5900, b)

b = head("Phone 390", "Today folded (the default after a first visit), today with Last played and Brackets open, and proposed.")
b += row(f("base-cur-fold-390", "Today, folded", "One line per card.", show=390),
         f("base-cur-390", "Today, two open", "Lanes and beads clump; empty bracket rows.", show=390),
         f("r3-prop-p-390", "Proposed R3", "Every card open, one column.", "S2 T3 L1 B2", show=390),
         f("r3-prop-p-390-sort", "Sort menu open", "The app's Sort pill; Value first.", "T3", show=390), gap=40)
PHONE = page("Phone", 1900, 6200, b)

b = head("Identity pips", "The same pips on Stats (desktop and phone above) and on Deck › Games › Matchups › Colors. Rendered from main and the proposal with a sample of five games.")
b += row(f("base-m-390", "Today, phone", "Clustered dots.", show=390), f("prop-m-390", "Proposed, phone", "Squared pips in the thumb tile; colorless a hollow square.", "P1 P2 P3", show=390), gap=40)
b += row(f("base-m-1300", "Today, desktop", "", show=800), f("prop-m-1300", "Proposed, desktop", "", "P3", show=800), gap=40)
b += h2("The calls")
b += calls(PCALLS)
PIPS = page("Identity pips", 1900, 1900, b)

files = {"Main.dc.html": MAIN, "Desktop.dc.html": DESK, "Phone.dc.html": PHONE, "Pips.dc.html": PIPS}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
