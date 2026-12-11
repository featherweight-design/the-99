# Token foil R1 (2026-12-11): canvas boards. python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
ROOT = os.environ.get("TF_ROOT", os.path.join(HERE, ".."))
BLOB = json.load(open(os.path.join(ROOT, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("T1", "<b>Entry point is the card's.</b> A token tile or row opens token details (shipped); <i>Edit copies</i> on the <i>In your collection</i> line opens the sheet (shipped). No new press on the tile: a card tile has none either."),
 ("T2", "<b>The token line takes the card's Foil control, unchanged.</b> One copy: the <i>◆ Foil</i> toggle. Two or more: the unlit chip is the count dropdown (<i>◆ Foil ▾</i>, Sort's single-choice panel; on a phone the sheet <i>How many are foil?</i>), bare counts 1 to N. Fewer than all splits that many onto a foil line right under it, with the shipped moved-from note; all N turns the whole line foil; pressing a lit Foil rejoins. The printing chip stays off for tokens, as shipped."),
 ("T3", "<b>Finishes come from the token printing.</b> A printing the catalog lists with no foil draws the chip unavailable: 0.5, title <i>no foil printing</i> (shipped look). A <i>No printing recorded</i> line (an <i>I have one</i> mark) offers Foil too, since the player knows and no printing can say otherwise (tentative, Q2)."),
 ("T4", "<b>Save is Instant, as a token Save already is.</b> Details come back at once with the new tally (<i>×3 ✦1</i>), the shipped toast <i>Saved. Treasure ×3.</i> with Undo, which puts the finish split back too. A refusal rolls both count and foil back, same toast."),
 ("T5", "<b>A foil token shows as a foil card does.</b> Tile and row: the glint alone when every copy is foil, glint plus count (<i>✦1</i>) when some are, in the meta slot before the token chip. Film over the art when every copy of the drawn printing is foil. Details: the tally sits beside <i>×3</i> on the <i>In your collection</i> line (a token has no You own field), with the card tooltips (<i>1 of your 3 copies is foil.</i>)."),
 ("T6", "<b>Unmark and Remove zero foil with the count.</b> Unmark sets every hand row of the token to 0, both finishes, so foil goes to 0. A later <i>I have one</i> marks one nonfoil copy; the old foil is not remembered. Remove lists each finish line going to 0 (<i>×1 → 0 · Foil</i>)."),
 ("T7", "<b>Press classes.</b> Foil toggle, count pick and rejoin: <b>Instant</b> (staged in the sheet, registry row <i>Edit copies Foil chip, foil split, rejoin</i>). Save and Remove: <b>Instant</b> (row <i>Edit copies Save (token)</i>, now carrying finish). Tile open: <b>Waits</b>, unchanged. No Design or Heavy press. Only the no-foil chip dims; nothing waiting dims."),
 ("T8", "<b>No new copy.</b> Every string is shipped: <i>Foil</i>, <i>How many are foil?</i>, <i>no foil printing</i>, the foil-mark tooltips and spoken names, the save toast. The only word added to the token surfaces is foil."),
]
QS = [
 ("Q1", "Part foil on ONE printing (3 Treasures, 1 foil) draws glint + count and no film, the cards' rule today (G8). Your brief says part-foil stacks show both: I read that as mark and count. If you meant the film too, that changes cards as well."),
 ("Q2", "Foil on a <i>No printing recorded</i> line (T3): keep, or ask for a printing first?"),
 ("Q3", "A save that only moves the finish still toasts <i>Saved. Treasure ×3.</i> (shipped; cards say the same). Keep?"),
]
ENG = "<b>Engineering: yes, a migration per token.</b> Foil is per printing and finish in the hand layer: <i>token_hand_printings</i> takes a <i>finish</i> column into its key (default nonfoil), and <i>token_hand_counts</i> takes <i>foil_quantity</i> (default 0, ≤ quantity) for copies with no printing named. Additive, every existing row reads nonfoil, no backfill. Upload and precon rows stay nonfoil (CSV foil import is out of scope). Readers: <i>loadTokenEditSheetData</i> (holdings and owned by finish), <i>assembleTokenDetail</i> (printing finishes, which the list's <i>foilCopies</i> then reads), the edit path and its Undo rows, unmark."

b = head("Mark tokens as foil, R1",
  "Collection › Cards, Tokens quick filter, rendered from current main (007834cf) with one proposal diff. Treasure carries the story: 3 copies, then 1 foil, then all 3. Thopter (4 of 4 foil) and Goblin (none) show the other states beside it. Phone 390 and desktop 1300 on every board.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS) + para(ENG), w=520), gap=32)
b += h2("The story at 390", "Details › Edit copies › Foil ▾ › 1 › Save › back on the tile.")
b += row(f("tf-det-none-390", "1 · Details", "Edit copies on the In your collection line: the entry, as for a card.", "T1", show=250),
         f("tf-sheet-390", "2 · Edit copies", "The token line now has ◆ Foil ▾ beside the stepper.", "T2", show=250),
         f("tf-ask-390", "3 · How many are foil?", "Shipped phone sheet, bare counts.", "T2", show=250),
         f("tf-split-390", "4 · 1 foil", "One copy moves to a foil line under it; Save band +1 · −1.", "T2", show=250),
         f("tf-saved-390", "5 · Saved", "Instant: details back at once, toast with Undo.", "T4", show=250),
         gap=24)
b += row(f("tf-base-grid-390", "Today", "No way to say a Treasure is foil.", show=300),
         f("tf-grid-390", "After", "Treasure ✦1 (part), Thopter ✦ + film (all), Goblin none.", "T5", show=300), gap=40)
MAIN = page("Token foil", 1900, 3000, b)

def sheet_board():
    b = head("The sheet", "Edit copies for a token: the card's Foil control on the token line. Phone 390 above, desktop 1300 (the 480px side sheet) below.")
    for w, show in ((390, 250), (1300, 232)):
        b += h2(f"{'Phone' if w < 1000 else 'Desktop'} {w}")
        b += row(f(f"tf-sheet-{w}", "×3, none foil", "Unlit Foil on ×2+ is the count dropdown.", "T2", show=show),
                 f(f"tf-ask-{w}", "Foil ▾ open", "1 · 2 · 3, applies on pick.", "T2", show=show),
                 f(f"tf-split-{w}", "Picked 1", "Split: 2 nonfoil, 1 foil under it, moved-from note.", "T2", show=show),
                 f(f"tf-allfoil-{w}", "Picked 3", "The whole line turns foil; lit chip, glint after the name.", "T2", show=show),
                 f(f"tf-reopen-{w}", "Reopened, part foil", "Two lines as saved; lit Foil rejoins.", "T2", show=show),
                 f(f"tf-one-{w}", "×1", "One copy: the plain toggle.", "T2", show=show),
                 f(f"tf-onelit-{w}", "×1 pressed", "Lit, glint after the name, Save band +1 · −1.", "T7", show=show),
                 f(f"tf-nofoil-{w}", "No foil printing", "Elemental's printing has no foil: chip at 0.5.", "T3", show=show),
                 f(f"tf-remove-{w}", "Remove", "Each finish line goes to 0, foil with it.", "T6", show=show),
                 gap=20)
    return b
SHEET = page("The sheet", 2600, 2100, sheet_board())

b = head("Tiles and rows", "Collection › Cards with the Tokens quick filter. Goblin: none foil. Thopter: 4 of 4 foil. Treasure: 1 of 3 foil (one printing, so no film: Q1).")
b += h2("Grid")
b += row(f("tf-grid-390", "Phone 390", "Glint first on the meta line, before the token chip.", "T5", show=340),
         f("tf-grid-1300", "Desktop 1300", "Same rule as a card tile; film over Thopter's art.", "T5", show=1300), gap=40)
b += h2("Rows")
b += row(f("tf-rows-390", "Phone 390", "×4 ✦ and ×3 ✦1 after the count, as card rows.", "T5", show=340),
         f("tf-rows-1300", "Desktop 1300", "", "T5", show=1300), gap=40)
b += h2("Today, for reference")
b += row(f("tf-base-grid-390", "Phone 390, main", "", show=340), f("tf-base-grid-1300", "Desktop 1300, main", "", show=1300), gap=40)
TILES = page("Tiles and rows", 1900, 2500, b)

b = head("Details", "Treasure's details in each state. The tally sits on the In your collection line beside the count; film over the art when every copy is foil.")
for w, show in ((390, 300), (1300, 520)):
    b += h2(f"{'Phone' if w < 1000 else 'Desktop'} {w}")
    b += row(f(f"tf-det-none-{w}", "None foil", "×3, Edit copies: the entry.", "T1", show=show),
             f(f"tf-det-all-{w}", "All foil", "×3 ✦, film over the art.", "T5", show=show),
             f(f"tf-det-part-{w}", "Part foil", "×3 ✦1, no film (one mixed printing).", "T5", show=show),
             f(f"tf-saved-{w}", "Right after Save", "Instant: the new tally at the reopen, toast with Undo.", "T4", show=show),
             gap=28)
DETAILS = page("Details", 2400, 1900, b)

files = {"Main.dc.html": MAIN, "Sheet.dc.html": SHEET, "Tiles.dc.html": TILES, "Details.dc.html": DETAILS}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
if mode == "canvas":
    idx = {"v":3,"createdOnFiles":{"v":1,"at":"2026-12-11T02:30:00Z"},"title":"Token foil","launch":{"view":"canvas"},"pages":[],
      "boards":{"Main.dc.html":{"x":0,"y":0,"w":1900,"h":3000,"title":"Token foil"},
                "Sheet.dc.html":{"x":1980,"y":0,"w":2600,"h":2100,"title":"The sheet"},
                "Tiles.dc.html":{"x":0,"y":3120,"w":1900,"h":2500,"title":"Tiles and rows"},
                "Details.dc.html":{"x":1980,"y":2220,"w":2400,"h":1900,"title":"Details"}},
      "order":["Main.dc.html","Sheet.dc.html","Tiles.dc.html","Details.dc.html"],"notes":{},"designSystems":[]}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print("wrote", list(files))
