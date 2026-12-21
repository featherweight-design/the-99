# Two-face cost rows R1 (2026-12-20). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art", "sizes.json"))).items()}
def src(k): return f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w // 2, t=t)
CALLS = [
 ("R1", "<b>One row per face.</b> A card whose name and cost both split in two (split, adventure, omen, modal double-faced) draws each face's name with that face's cost at the row's right, the way the printed card does. The cost sits top right, like every other card's."),
 ("R2", "<b>The second row starts with a muted //.</b> Same display type and size as the name; the // takes --fg-muted, as the cost separator did. A long face name wraps inside its own row (Valki // Tibalt, Cosmic Impostor) and its cost stays on that row's first line."),
 ("R3", "<b>Nothing else moves.</b> The type line, set line, price and the rest of the sheet are unchanged. Cards with one cost (Anje, Sol Ring) are untouched. A face with no cost (a land back face) keeps its row with no pips."),
 ("R4", "<b>Same at both widths.</b> Phone 24px regular, desktop 29px bold, and the desktop close button keeps its reserve. Screen readers hear the full name once, then the full cost once, as today."),
]
b = head("Two-face cards: one row per face, R1",
  "The card viewer's head, rendered from current main with real Scryfall art at 360 (Kamigawa theme, as on your phone) and 1300. Today the two costs share one line under the name because together they are about 265px wide; proposed, each face gets its own row with its cost top right.")
b += panel("The calls", "\n".join(rule(c, t) for c, t in CALLS))
b += h2("Purging Stormbrood, phone 360", "Your screenshot 3.")
b += row(f("sc-base-storm-360", "Today", "Name on two lines, both costs on a third line with //."),
         f("sc-prop-storm-360", "Proposed", "Purging Stormbrood with 4B, then // Absorb Essence with 1W.", "R1"), gap=48)
b += h2("More two-face cards, phone 360 (sheet head)")
b += row(f("sc-base-find-head", "Find // Finality today", "Fits one line today; the costs drop below."),
         f("sc-prop-find-head", "Find // Finality proposed", "Split card: one row each.", "R1"), gap=48)
b += row(f("sc-base-valki-head", "Valki // Tibalt today", "Modal double-faced card."),
         f("sc-prop-valki-head", "Valki // Tibalt proposed", "The long back-face name wraps in its row; its cost stays on the row's first line.", "R2"), gap=48)
b += row(f("sc-base-bone-head", "Bonecrusher Giant // Stomp today", "Adventure."),
         f("sc-prop-bone-head", "Bonecrusher Giant // Stomp proposed", "", "R1"), gap=48)
b += row(f("sc-prop-anje-head", "Anje Falkenrath (one cost)", "Unchanged: a one-face card keeps the name and cost as today.", "R3"), gap=48)
MAIN = page("Two-face cost rows", 1000, 3200, b)


d = head("Desktop 1300", "The details column of the card modal, top. Same rule as the phone; the close button keeps its reserve.")
for n, lab in [("storm", "Purging Stormbrood"), ("find", "Find // Finality"), ("valki", "Valki // Tibalt")]:
    d += row(f(f"sc-base-{n}-1300", f"{lab} today", "", show=470), f(f"sc-prop-{n}-1300", f"{lab} proposed", "", "R4", show=470), gap=48)
DESK = page("Desktop", 1100, 1100, d)
PCALLS = [
 ("P1", "<b>Same rule as card details.</b> On the public card page and the commander page, a two-cost card draws the front face's cost beside its name and the back face's cost beside the // back-face line. The cost line under the name goes away."),
 ("P2", "<b>The head keeps its shape.</b> Name 24px bold, back face 16px muted with its // mark, as today; only the costs move. A modal double-faced card with a land back draws no cost on the back row."),
 ("P3", "<b>One-cost cards are unchanged.</b> Anje keeps her cost beside the name. A one-face cost wider than five symbols still drops under the name, as today."),
]
pb = head("Public card and commander pages, R1", "The signed-out card page (/card/...) at 390 and 1300, rendered from current main with real art. The commander page uses the same head, so it changes the same way.")
pb += panel("The calls", "\n".join(rule(c, t) for c, t in PCALLS))
pb += h2("Phone 390 (page head)")
for n, lab in [("storm","Purging Stormbrood // Absorb Essence"),("find","Find // Finality"),("valki","Valki // Tibalt"),("bone","Bonecrusher Giant // Stomp"),("anje","Anje Falkenrath (one cost)")]:
    pb += row(f(f"pb-base-{n}-390", f"{lab} today", ""), f(f"pb-prop-{n}-390", f"{lab} proposed", "", "P3" if n == "anje" else "P1"), gap=48)
pb += h2("Desktop 1300 (left column head)")
for n, lab in [("storm","Purging Stormbrood"),("valki","Valki // Tibalt")]:
    pb += row(f(f"pb-base-{n}-1300", f"{lab} today", "", show=430), f(f"pb-prop-{n}-1300", f"{lab} proposed", "", "P1", show=430), gap=48)
PUBLIC = page("Public pages", 1000, 3400, pb)
os.makedirs(out, exist_ok=True)
for k, v in {"Main.dc.html": MAIN, "Desktop.dc.html": DESK, "Public.dc.html": PUBLIC}.items(): open(os.path.join(out, k), "w").write(v)
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-21T03:55:00Z"},"title":"Two-face cost rows","launch":{"view":"canvas"},"pages":[],
 "boards":{"Main.dc.html":{"x":0,"y":0,"w":1000,"h":3200,"title":"Phone"},"Desktop.dc.html":{"x":1080,"y":0,"w":1100,"h":1100,"title":"Desktop"},"Public.dc.html":{"x":2260,"y":0,"w":1000,"h":3400,"title":"Public pages"}},
 "order":["Main.dc.html","Desktop.dc.html","Public.dc.html"],"notes":{},"designSystems":[]}, open(os.path.join(out,"canvas.json"),"w"))
print("ok")
