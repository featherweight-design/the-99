# Card of the week (Lore) R2 (R1 in gen-r1.py), 2026-12-14: canvas boards. python3 gen.py canvas <outdir>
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
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or min(w, 1300), t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

PICK = [
 ("P1", "<b>Weeks come in arcs of 4 to 6, one thread each.</b> Week 1 lists the whole arc; later weeks show only their college or theme and date until they publish, so there is a reason to come back next Monday."),
 ("P2", "<b>Three kinds of arc, in rotation.</b> <i>Set story</i>: a new set’s legends in story order, timed to Wizards’ story (the first arc). <i>Artist</i>: one artist across the years (for example, Raymond Swanland painted all five Strixhaven Founder dragons in 2021). <i>Character</i>: one character through their printings, then and now. A set story runs when Wizards publishes one; artist and character arcs fill the gaps."),
 ("P3", "<b>Commander first.</b> Picks are cards a Commander player meets: legends that can lead a deck first, then staples. The piece ties back to the reader: You own 1, in which deck, and how many cards by this artist they hold."),
 ("P4", "<b>Wizards is the source, by name and by link.</b> A story arc runs only on a story Wizards has published, and every claim traces to a page in the piece’s <i>The full story, from Wizards</i> box. Artist arcs talk about the art. No Universes Beyond story arcs (that story belongs to other owners); their cards can still be in an artist arc."),
 ("P5", "<b>Written by a person, never a model.</b> <span style=\"color:#E8A25C\">R2.</span> A writer (your copywriter friend) retells Wizards’ story in their own words and is named on every piece: <i>By {writer}</i> under the hook and in the foot line. An admin pastes, previews and schedules it on a new Admin › Lore page (like the other admin pages). Wizards’ story text is never reposted: the only quotes are the card’s own flavor text and a line or two, credited and linked; podcasts and videos play through Wizards’ own players."),
 ("P6", "<b>Every Monday</b>, in the reader’s morning. Free to read, signed in or out, never behind credits (Fan Content Policy and Scryfall’s no-paywall rule)."),
]
HOME = [
 ("H1", "<b>A new What’s new kind, <i>Card of the week</i></b>, drawn by the shipped row and lead: the card at card size, kicker, title, the hook, <i>Read the story ›</i>. No new Home block."),
 ("H2", "<b>It leads Home on a quiet day</b> and is a row in What’s new on a busy one: last in the lead order, after every friend, trade, price and Wizards item."),
 ("H3", "<b>The ✕ hides this week’s item</b>, as on every feed item. Turning the kind off is in Settings (S1)."),
]
SET = [
 ("S1", "<b>On or off where every other kind is</b>: Settings › Notifications gains <i>Card of the week</i>. In app is on by default (it says <i>On by default.</i> like Wizards’ news); Push is the reader’s pick like every row. Off: no Home item and no push. The pages stay reachable from card details."),
]
PIECE = [
 ("A1", "<b>/lore/[slug], one page per week</b>, public: signed out it drops the <i>You own</i> and artist-count lines. A blog post in the app’s own type and boxes."),
 ("A2", "<b>Top to bottom:</b> kicker (Card of the week · Week 1 of 5), title, hook, date and read time; the art wide with <i>Art by</i> under it; the story; the card’s flavor text as the pull quote; <i>The art</i> (the artist and the then-and-now printings); <i>The full story, from Wizards</i>; the arc; a foot line that says who wrote it and links back."),
 ("A3", "<b>The card at card size.</b> Desktop: a right column with the card, set and number, You own, <i>Open the card</i> (the shipped card detail) and <i>The artist</i> (their cards in your collection, <i>See every card by…</i> opens card search by artist). Phone: the card beside its name before the story; The artist after The art."),
 ("A4", "<b>Wizards as the source:</b> its own box, a line saying the story is theirs, and one row per page with author and date, each <i>Read on Wizards ↗</i> or <i>Listen ↗</i>. The Fan Content notice ends the page as everywhere."),
]
IDX = [
 ("L1", "<b>/lore: every week so far</b>, newest arc first: this week large, the arc strip, and <i>How we pick</i> (P1, P2, P4 in two sentences). At launch it holds one arc. No nav tab: reached from the piece, the Home item and card details."),
]
CARD = [
 ("C1", "<b>Dig deeper from any card.</b> Under the rules text: the printing’s flavor text in italics, <i>Art by {artist}</i> (opens their cards), and a <i>The story</i> box with the Card of the week piece when the card has one and the set’s story on Wizards. Drawn on the public card page; the in-app card details takes the same three lines."),
 ("C2", "<b>Data:</b> catalog columns on printings for flavor text, artist, artist ids and Scryfall’s Story Spotlight flag (already in the bulk file we ingest). Story links: the What’s new sitemap reader also records Magic Story posts (title, link, date, never the text); an admin matches them to sets."),
]
QS = [
 ("Q1", "Names: <i>Card of the week</i> for the item and <i>Lore</i> for the pages. <b>Rec: keep both.</b>"),
 ("Q2", "Push by default too, or in app only by default? <b>Rec: in app on, push the reader’s pick</b>, as drawn."),
 ("Q3", "Pace for one writer: every Monday (about 39 pieces from the Feb 15 launch, with a week off between arcs, as drawn on Year) or every other Monday. <b>Rec: weekly with the gaps</b>; drop to every other week if the writer needs it, the arc strip already shows dates."),
 ("Q4", "Upcoming weeks named by college only (drawn) or by card. <b>Rec: college only</b>, the reveal is the reason to come back."),
 ("Q5", "Next round: the in-app card details lines (C1) and a <i>Read the story</i> row on set pages. <b>Rec: yes, as one addendum.</b>"),
]

b = head("Card of the week (Lore), R4",
  "A weekly piece: one card, its artist, and the story behind it, retold short in our words from Wizards’ Magic Story, with links back to Wizards. Rendered from current main (92558d4) with the proposal applied. The first arc is real: <b>Back to Strixhaven</b>, the five Secrets of Strixhaven Commander legends (2026) who were students in 2021’s Strixhaven, one college a week. Week 1’s text is a stand-in drawn from Wizards’ <i>The Legends of Secrets of Strixhaven</i> (Apr 13, 2026); the real piece is the writer’s, and <i>Robin Hale</i> stands in for their name. <b>R2:</b> P5 a person writes every piece, with a byline; Q3 is now pace; new board <b>Year</b>: the 2027 arc plan around the in-universe releases. <b>R4:</b> pieces launch Mon Feb 15 with Into Nauctis (set Feb 5); the writer starts about a month into 2027; January and February ship the parts that need no writer (Year, Y0).")
b += row(panel("How we pick", calls(PICK)), panel("Where it shows, and turning it off", calls(HOME) + calls(SET)), gap=28)
b += row(panel("The weekly page", calls(PIECE)), panel("Lore page and card details", calls(IDX) + calls(CARD)), gap=28)
b += h2("Open questions (drawn with the recommendation)")
b += calls(QS)
b += h2("At a glance", "Home on a quiet Monday, the piece, and the card page. Every board at full size on its own artboard.")
b += row(f("lw-home-lead-1300", "Home, quiet day", "Card of the week is the lead.", "H1 H2", show=620), f("lw2-piece-1300", "The piece, desktop", "", "A2 A3", show=620), f("lw-card-1300", "Card page", "Flavor, Art by, The story.", "C1", show=620), gap=40)
MAIN = page("Card of the week, R4", 2060, 2800, b)

b = head("Home", "The shipped Home, with a Card of the week item in the feed. A quiet day leads with it; a busy day (open table, game to log, a trade match) keeps it in What’s new.")
b += row(f("lw-home-lead-1300", "Quiet day, desktop", "The lead story, card tilted, art wash.", "H1 H2", show=1300), gap=40)
b += row(f("lw-home-lead-390", "Quiet day, phone", "", "H1", show=390), f("lw-home-row-390", "Busy day, phone", "A row in What’s new, under the trade match.", "H2", show=390), f("lw-home-row-1300", "Busy day, desktop", "First row of What’s new in the rail.", "H2 H3", show=1040), gap=40)
HOMEB = page("Home", 2060, 4200, b)

b = head("The weekly piece", "/lore/rootha-mastering-the-moment, week 1 of Back to Strixhaven, signed in. R2: <i>By {writer}</i> under the hook; the foot line names the writer (P5).")
b += row(f("lw2-piece-1300", "Desktop 1300", "Story left, the card and the artist right.", "A1 A2 A3 A4", show=1300), f("lw2-piece-390", "Phone 390", "By line under the hook, writer named in the foot.", "A3", show=390), gap=60)
PIECEB = page("Piece", 2060, 3600, b)

b = head("Lore page and Settings", "/lore at launch, and the Notifications row that turns it off.")
b += row(f("lw2-index-1300", "Lore, desktop", "", "L1", show=1300), f("lw2-index-390", "Lore, phone", "", "L1", show=390), gap=60)
b += row(f("lw-settings-1300", "Settings › Notifications, desktop", "Last row: Card of the week, on by default.", "S1", show=1100), f("lw-settings-390", "Settings, phone", "", "S1", show=390), gap=60)
IDXB = page("Lore and Settings", 2060, 3550, b)

b = head("Dig deeper from a card", "The public card page today (main) and with the three lore lines. The in-app card details takes the same lines next round (Q5).")
b += row(f("lw-card-base-1300", "Today, desktop", "", show=900), f("lw-card-1300", "Proposed, desktop", "", "C1 C2", show=900), gap=60)
b += row(f("lw-card-base-390", "Today, phone", "", show=390), f("lw-card-390", "Proposed, phone", "", "C1", show=390), gap=60)
CARDB = page("Card details", 2060, 2950, b)

exec(open(os.path.join(HERE, 'year.py')).read())
files = {"Main.dc.html": MAIN, "Home.dc.html": HOMEB, "Piece.dc.html": PIECEB, "Lore.dc.html": IDXB, "Card.dc.html": CARDB, "Year.dc.html": YEARB}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
H = {"Main.dc.html": 2800, "Home.dc.html": 4200, "Piece.dc.html": 3600, "Lore.dc.html": 3550, "Card.dc.html": 2950, "Year.dc.html": YEAR_H}
x = 0; boards = {}
for k, t in [("Main.dc.html", "Card of the week R4"), ("Home.dc.html", "Home"), ("Piece.dc.html", "The weekly piece"), ("Lore.dc.html", "Lore and Settings"), ("Card.dc.html", "Card details"), ("Year.dc.html", "Year")]:
    boards[k] = {"x": x, "y": 0, "w": 2060, "h": H[k], "title": t}; x += 2140
cj = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-14T23:30:00Z"}, "title": "Card of the week (Lore) R4", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
open(os.path.join(out, "canvas.json"), "w").write(json.dumps(cj))
print("wrote", list(files))
