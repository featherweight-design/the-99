# Sort decks by bracket R2 (2026-12-18). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    k = "b1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def f2(k, label, cap, t=None, show=None):
    w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("B1", "<b>Bracket joins the Sort menu</b>, between <i>Newest</i> and <i>Custom</i>, on phone and desktop. Like the other orders it goes in the URL and is remembered for your next visit. No new control."),
 ("B2", "<b>Both directions, Highest first by default</b> (your call). Picking Bracket sorts Unlimited down to Exhibition. Picking Bracket again flips it to Lowest first, the way Collection's Sort flips a direction. The chosen row says which way in small type beside its check, and the trigger reads <i>Sort · Bracket · Highest first</i>. The menu widens 186 → 208px so that fits on a phone."),
 ("B3", "<b>A range sorts where its chip says.</b> If you answered the range (Prismari, 1–2, you said 2), the deck sits with that bracket. An open range (Atraxa, <i>High-Power or Unlimited</i>) sits between the two: above High-Power decks and below Unlimited ones, in both directions."),
 ("B4", "<b>Decks with no chip go last in both directions</b>: never analyzed, or edited since. Here that is Funny Test and Killian."),
 ("B5", "<b>Inside a bracket, the default order:</b> last played first, then never played by name. Flipping the direction does not flip this."),
 ("B6", "<b>No group headings.</b> No other sort draws them, and the chips already show where one bracket ends."),
 ("B7", "<b>Only Bracket gains a direction.</b> Last played, Name, Newest and Custom stay as they are."),
 ("B8", "<b>Engineering:</b> two sort values (<code>bracket</code> = highest first, <code>bracketAsc</code>) behind one menu row; <code>OrderMenu</code> learns a row hint and a flip. <code>sortDecks</code> and the server's ORDER BY in <code>listDecksWithStats</code> both learn the order, from the stored range and declared bracket the chip already reads. No migration. Frames are current main ea1d35e6 + <i>proposal.diff</i>."),
]
b = head("Sort decks by bracket, R2",
  "R2 adds both directions, Highest first by default, as you asked. Every frame is the real Decks page from current main with 18 decks; <b>Today</b> = main, <b>R2</b> = proposal.diff. It uses the Sort menu that is already there.")
b += panel("The calls", calls(CALLS))
b += h2("The Sort menu", "Desktop 1300.")
b += row(f2("b2-base-menu-close", "Today", "", show=440), f2("b2-menu-close", "R2, Bracket picked", "Highest first, the default.", "B1 B2", show=440), f2("b2-menu-asc-close", "R2, Bracket picked again", "Lowest first.", "B2", show=440), gap=32)
MAIN_H = 1420
MAIN = page("Sort decks by bracket", 1500, MAIN_H, b)

b = head("Phone 390", "Same menu from the sort button beside search.")
b += row(f2("b2-menu-390", "R2, Highest first", "", "B2", show=390), f2("b2-menu-asc-390", "R2, Lowest first", "", "B2", show=390), f2("b2-grid-390", "R2, Highest first", "Top of the list: Unlimited, then the open range, then High-Power.", "B3", show=390), gap=32)
PH_H = 2800
PH = page("Phone", 1450, PH_H, b)

b = head("Desktop 1300, Highest first", "Eldrazi (Unlimited), Atraxa (open High-Power or Unlimited), Yuriko and Jodah (High-Power), five Clash, six Battlecruiser by last played, Dina (Exhibition), then Funny Test and Killian with no chip.")
b += f2("b2-grid-1300", "R2, default", "", "B2 B3 B4 B5", show=1300)
DT_H = 2700
DT = page("Desktop", 1450, DT_H, b)

b = head("Desktop 1300, Lowest first", "Bracket picked again. Dina first, Eldrazi last of the chipped decks, no-chip decks still at the end.")
b += f2("b2-grid-asc-1300", "R2, flipped", "", "B2 B4", show=1300)
DA = page("Desktop low", 1450, DT_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1500, MAIN_H), "Phone.dc.html": (PH, "Phone 390", 1450, PH_H), "Desktop.dc.html": (DT, "Desktop 1300, Highest first", 1450, DT_H), "DesktopLow.dc.html": (DA, "Desktop 1300, Lowest first", 1450, DT_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-18T17:55:00Z"}, "title": "Sort decks by bracket", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
