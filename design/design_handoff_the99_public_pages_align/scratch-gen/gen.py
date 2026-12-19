# Public pages alignment R1 (2026-12-19). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return ("art/" + k + ".webp") if os.environ.get("REPO") else BLOB[k]
def f(key, label, cap, t=None, show=None):
    k = "a1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("S1", "<b>One frame for all three pages, the deck link's:</b> 1320px wide, a 384px left column, 56px between the columns. The card page was 1104px and the commander page 1120px, each with its own gaps."),
 ("S2", "<b>One head, in the left column under the card:</b> a kicker (<i>CARD</i>, <i>COMMANDER</i>, <i>COMMANDER DECK</i>), the name, the cost at its right (the same mana symbols as today), one line under it (the type line, or the deck's commanders), then the identity line (dots and name; the deck adds <i>· 100 cards</i>). The card page's big title in the right column moves here, and Identity leaves its facts row."),
 ("S3", "<b>Each page's cross-link sits in the same slot,</b> under the head with a hairline above it: <i>Zimone as a commander →</i> on the card and deck pages, <i>The card, its text and printings →</i> on the commander page. The card page's two-line link row at the foot goes. The Scryfall link-out stays last in the right column."),
 ("S4", "<b>Every section head is the deck list's group head:</b> the ◆, the display face and an accent count where there is one, with its gloss in mono under it. That covers Why this commander, The story, On EDHREC, Themes, Brackets, Most played, Similar commanders, Bracket facts, Printings, and the facts row, now headed <i>In Commander</i> (Rarity, Commander). Figures sit in the rail box at 10px corners: On EDHREC drops its 14px box and inner label, and Brackets gets the box."),
 ("S5", "<b>The commander page's lists look like the deck list.</b> Most played uses the deck list's rows (two columns on desktop, the art on hover) with the share of decks at the row's end. Similar commanders uses the Cards view tiles, with art. Each still opens its public page."),
 ("S6", "<b>Out {date} stays where it was approved, and joins the commander page.</b> The card page keeps O3, <i>Commander: Out Apr 9, 2027</i>, in the In Commander box. A commander that isn't out yet says it on its identity line: <i>Golgari · Out Apr 9, 2027</i>. That needs <i>outOn</i> on the commander read, the same field the card read has."),
 ("S7", "<b>The commander page also shows The story and names its printing.</b> The story box (Card of the week piece, then the set's story on Wizards) goes second, under Why this commander, from the card page's own per-request read. The pictured printing (<i>SOC · 10</i>) goes under the card, as on the card and deck pages, so all three heads start at the same height."),
 ("S8", "<b>Every link on the three pages gets the keyboard ring</b> (focus rule: 2px accent, only on :focus-visible). The card page's links had none. This isn't drawn, since a pointer press draws nothing."),
 ("S9", "<b>Unchanged:</b> the top bar, the signed-out block and its slot, the phone order (art band, head, link, content, block last), the flip control, the printing chips, and no price anywhere. The deck page is drawn through the same shared parts and looks as it does today."),
]
QS = [
 ("Q1", "<b>The story on the commander page (S7)?</b> I recommend yes: someone arriving from a Card of the week piece about a legend lands on its commander page as often as its card page."),
 ("Q2", "<b>The printing line under the commander card (S7)?</b> I recommend yes, so the three heads line up. It needs the pictured printing on the commander read."),
 ("Q3", "<b>The signed-out block still says invite-only.</b> It's unchanged here. If sign-up opens for the soft launch, its copy and button change in that work, not this round."),
]
NOTE = "Every frame is the real app from current main (86d3a404) with <i>proposal.diff</i> on top, phone 390 and desktop 1300, with real Scryfall art. The EDHREC figures, the prose sentence, the most-played shares and the Card of the week title are samples."

b = head("Public pages aligned, R1b",
  "The public card and commander pages were last drawn on Oct 18. This round brings them in line with the Dec 17 public deck link, which already reuses their shell, and fits in the Out date and The story box added since. " + NOTE)
b += row(panel("The calls", calls(CALLS)), panel("Questions", calls(QS), w=480), gap=32)
b += h2("Three heads, one shape", "Desktop 1300, left column under the card: the deck link, the card page and the commander page.")
b += row(f("deck-head", "Deck link", "Unchanged.", "S2", show=420), f("card-head", "Card page", "Moved from the right column.", "S2 S3", show=420), f("cmd-head", "Commander page", "Gains cost and printing.", "S2 S7", show=420), gap=40)
MAIN_H = 1900
MAIN = page("Public pages aligned", 1600, MAIN_H, b)

b = head("The card page", "/card/zimone-infinite-analyst-…, signed out (and the same signed in).")
b += h2("Desktop 1300")
b += row(f("base-card-1300", "Today", "", show=640), f("card-1300", "Aligned", "Head on the left; ◆ heads; link in the head slot.", "S1 S2 S3 S4", show=640), gap=40)
b += h2("Phone 390")
b += row(f("base-card-390", "Today", "", show=320), f("card-390", "Aligned", "", "S2 S3 S4", show=320), gap=40)
b += h2("A card not out yet", "Gargantos, the Endbringer (MDC, Apr 9, 2027): the approved Out date in the In Commander box.")
b += row(f("base-cardout-1300", "Today", "", show=640), f("cardout-1300", "Aligned", "", "S6", show=640), gap=40)
b += row(f("base-cardout-390", "Today, phone", "", show=320), f("cardout-390", "Aligned, phone", "", "S6", show=320), gap=40)
CARD_H = 5200
CARD = page("The card page", 1450, CARD_H, b)

b = head("The commander page", "/commander/zimone-infinite-analyst-…")
b += h2("Desktop 1300")
b += row(f("base-cmd-1300", "Today", "", show=640), f("cmd-1300", "Aligned", "The story second; rows and tiles from the deck list.", "S4 S5 S7", show=640), gap=40)
b += h2("Phone 390")
b += row(f("base-cmd-390", "Today", "", show=320), f("cmd-390", "Aligned", "", "S4 S5", show=320), gap=40)
b += h2("A commander not out yet", "No EDHREC data yet; the identity line says when it's out.")
b += row(f("base-cmdout-1300", "Today", "", show=640), f("cmdout-1300", "Aligned", "", "S6", show=640), gap=40)
b += row(f("base-cmdout-390", "Today, phone", "", show=320), f("cmdout-390", "Aligned, phone", "", "S6", show=320), gap=40)
CMD_H = 6500
CMD = page("The commander page", 1450, CMD_H, b)

b = head("The deck link, for reference", "/d/…: drawn through the shared parts, unchanged from today.")
b += row(f("deck-1300", "Desktop 1300", "", show=880), f("deck-390", "Phone 390", "", show=320), gap=40)
DK_H = 3950
DK = page("The deck link", 1450, DK_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1600, MAIN_H), "Card.dc.html": (CARD, "The card page", 1450, CARD_H), "Commander.dc.html": (CMD, "The commander page", 1450, CMD_H), "Deck.dc.html": (DK, "The deck link", 1450, DK_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-19T05:30:00Z"}, "title": "Public pages aligned", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w")); print("ok")
