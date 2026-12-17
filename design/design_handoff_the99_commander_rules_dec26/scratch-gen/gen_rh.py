# Rules history R1 (2026-12-14): canvas boards. python3 gen_rh.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]; mode = "canvas"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("H1", "<b>Home says it once, on the banner it already has.</b> The rules change rides the arrivals banner as a launch line, the shape About's launches use: diamond mark (a rule opens no screen of its own), <i>Commander rules changed:</i> in <code>--fg</code>, one sentence, <i>Show me</i> to the Commander rules page. One line per rules version. ✕ or a visit to the page answers it. Wizards' own posts keep showing in What's new as they do today."),
 ("H2", "<b>A Commander rules page under About</b> (<code>/about/rules</code>). Head in About's type. <i>In use now</i> first: what every deck is checked against, its source, and when it was last read or refreshed. Then <i>Changes</i>, newest first: one box per Wizards post, <i>Wizards changed</i> beside <i>The 99 now</i>, the post linked in the foot with <i>In The 99 since {date}</i>."),
 ("H3", "<b>The page is the record.</b> Each entry is written by hand in the PR that makes the app follow the post (beside <code>RULES_CHANGES</code>), so the page can never claim the app follows a rule it does not. Posts from before the app read brackets sit under <i>Before The 99 read brackets</i>, with no app column."),
 ("H4", "<b>About's index gets a row</b> under the creator note, in its shape: a diamond plate, <i>Commander rules</i>, the latest change in a line, <i>See them</i>. Not a seventh tile: the tiles are screens of the app."),
 ("H5", "<b>Each deck's notice links to it.</b> The Notices sheet's <i>Bracket rules</i> group (the deploy's existing <code>rules</code> entries, one per change) ends in <i>What changed →</i> to the page. The per-card Game Changer entries are unchanged."),
 ("H6", "<b>Drawn with what ships:</b> <code>DeckBox</code>, <code>DeckBoxBand</code>, <code>DeckBoxFoot</code>, the banner's launch line and the note row's shape. No new tokens, nothing dims."),
]
QS = [
 ("Q1", "Date: the banner and page use <i>Dec 18</i> as the day the app takes the rules. That is a stand-in until the release ships."),
 ("Q2", "Should the banner also show to someone with no decks? Recommend yes: the rules page is useful before a first deck."),
]
b = head("Commander rules: the announcement and the rules history, R1",
  "Rendered from current main (92558d4) plus the proposal. Hugh's ask: tell players in the app when the rules change, and keep a page that shows how the Magic rules changed over time and how The 99 followed them. Plan issue <a href=\"https://github.com/featherweight-design/the-99/issues/3893\" style=\"color:#E8A25C\">#3893</a>.")
b += panel("The calls", calls(CALLS))
b += panel("Open questions", calls(QS))
b += h2("Home", "The banner as it draws today, carrying the rules line. Desktop 1300 and phone 390.")
b += row(f("rh-home-1300", "Desktop 1300", "One line, Show me after it, ✕ at the end.", "H1", show=900), f("rh-home-390", "Phone 390", "Wraps under the mark; Show me on its own line.", "H1"), gap=48)
b += h2("About index", "The new row under the creator note.")
b += row(f("rh-about-1300", "Desktop 1300", "Same width and shape as the note row.", "H4", show=900), f("rh-about-390", "Phone 390", "", "H4"), gap=48)
MAIN = page("Commander rules", 1500, 2800, b)

b = head("The Commander rules page", "<code>/about/rules</code>, full length. Desktop 1300 and phone 390.")
b += row(f("rh-rules-1300", "Desktop 1300", "Two columns per change at desktop; one under the other on a phone.", "H2 H3", show=1000), f("rh-rules-390", "Phone 390", "", "H2"), gap=48)
PAGE = page("Commander rules page", 1600, 2900, b)

b = head("Deck notices", "The Notices sheet of a deck whose bracket the new rules read again: the Game Changer entries as they ship, then the Bracket rules group with its new link.")
b += row(f("rh-notices-640", "Sheet, 640", "<i>What changed →</i> ends the Bracket rules group.", "H5"), gap=48)
NOTICES = page("Deck notices", 800, 820, b)

files = {"Main.dc.html": MAIN, "Page.dc.html": PAGE, "Notices.dc.html": NOTICES}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
canvas = {"v":3,"createdOnFiles":{"v":1,"at":"2026-12-14T22:30:00Z"},"title":"Commander rules announcement and history","launch":{"view":"canvas"},"pages":[],
 "boards":{"Main.dc.html":{"x":0,"y":0,"w":1500,"h":2800,"title":"Announcement"},"Page.dc.html":{"x":1580,"y":0,"w":1600,"h":2900,"title":"Rules page"},"Notices.dc.html":{"x":3260,"y":0,"w":800,"h":820,"title":"Deck notices"}},
 "order":["Main.dc.html","Page.dc.html","Notices.dc.html"],"notes":{},"designSystems":[]}
json.dump(canvas, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
