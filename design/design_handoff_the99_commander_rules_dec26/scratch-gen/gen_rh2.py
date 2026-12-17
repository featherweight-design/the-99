# Rules page R2 (2026-12-14): one board added to the rules canvas. python3 gen_rh2.py <outdir>
import json, os, sys
D = "/mnt/project-files/rules-history"; out = sys.argv[1]; mode = "canvas"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(D + "/scratch-gen/blobs.json"))
SZ = {k: tuple(v) for k, v in json.load(open(D + "/art/sizes.json")).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
CALLS = [
 ("P1", "<b>The brackets today, as a picture.</b> <i>In use now</i> becomes five bracket tiles with the real bracket marks, each listing its limits in a few words. The sources move to the box's foot as one <i>Read from</i> line. On a phone the tiles stack as rows, with the limits on one line."),
 ("P2", "<b>A timeline.</b> On desktop the changes hang off a dated spine. A filled diamond means The 99 followed that post, and a hollow one means it came before the app read brackets. On a phone the spine drops and each box's band carries the date."),
 ("P3", "<b>What moved is drawn, not told.</b> Renames show the bracket mark with the old name struck through and the new one after it. Limits that moved show where, what, old → new. Cards that joined or left Game Changers, or were unbanned, show as name chips with the Game Changer mark. Wizards' bullets keep only what the drawing can't say."),
 ("P4", "<b>Your decks, first.</b> On the newest brackets change, a box names the reader's decks that moved: art, name, the range before → after in bracket marks, each linking to the deck. When none moved it says so in one line. It is the reader's proof that the app followed the change."),
 ("P5", "<b>The 99 now</b> uses check marks, since each line is something the app did. Everything else is unchanged from R1: DeckBox, DeckBoxBand and DeckBoxFoot, About's head, no new tokens."),
]
QS = [
 ("Q3", "Your decks needs each deck's range before the change. Engineering to confirm the analysis history keeps it (the Notices <i>Bracket rules</i> entries are written from the same comparison). If it doesn't, the box can show only what each deck reads now."),
 ("Q4", "Card chips are names only. Card art would make them richer but means a card image per name; recommend names for now."),
]
b = head("Commander rules page, R2: more to look at",
  "Hugh: the R1 page repeats words already written; make it more illustrative. Rendered from main (92558d4) plus the proposal. R1 stays on the board to the left for comparison.")
b += panel("The calls", "\n".join(rule(c, t) for c, t in CALLS))
b += panel("Open questions", "\n".join(rule(c, t) for c, t in QS))
b += row(f("rh2-rules-1300", "Desktop 1300", "Fixture reader with three decks that moved.", "P1 P2 P3 P4", show=1000), f("rh2-rules-390", "Phone 390", "", "P1 P4", show=320), gap=48)
PAGE = page("Commander rules page R2", 1600, 4040, b)
os.makedirs(out, exist_ok=True)
open(os.path.join(out, "PageR2.dc.html"), "w").write(PAGE)
print("ok")
