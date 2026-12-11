# Foil film on part-foil stacks R1 (2026-12-11): canvas boards. python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open(os.environ.get("HELPERS", "/mnt/project-files/token-scan-manage/scratch-gen/gen.py")).read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
ROOT = os.environ.get("PF_ROOT", os.path.join(HERE, ".."))
BLOB = json.load(open(os.path.join(ROOT, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

TD = "padding:12px 14px;border-top:1px solid #262A35;vertical-align:top;font-size:14px;line-height:1.55;color:#C9CDDA"
TH = "padding:10px 14px;text-align:left;font:600 12px 'IBM Plex Mono',monospace;letter-spacing:.05em;color:#959AAD;text-transform:uppercase"
def table(head, rows, widths):
    h = "".join(f'<th style="{TH};width:{w}px">{c}</th>' for c, w in zip(head, widths))
    b = "".join("<tr>" + "".join(f'<td style="{TD}">{c}</td>' for c in r) + "</tr>" for r in rows)
    return f'<table style="border-collapse:collapse;width:100%;background:#11131A;border:1px solid #262A35;border-radius:14px">\n<thead><tr>{h}</tr></thead>\n<tbody>{b}</tbody></table>'
CH = '<b style="color:#E8A25C">Changes</b>'
SAME = '<span style="color:#959AAD">Unchanged</span>'

RULE = ("<b>The film says: the art you are looking at is a foil copy you hold.</b> A surface that stands for <b>your copies</b> of a printing "
        "(Collection, card details) draws it once ANY held copy of the drawn printing is foil. A surface that stands for <b>a deck's slot</b> "
        "(deck tile, deck hover preview) draws it only when EVERY held copy of the drawn printing is foil, since nothing records which copy sits in the deck. "
        "Part foil on a deck surface shows the tally (✦1) alone, which #3845 already put on deck tiles and rows. One film, one tally, everywhere.")

CALLS = [
 ("R1", "<b>Collection: any foil copy of the drawn printing.</b> The tile is the door to card details, which already opens a part-foil stack with the film (#3871). Ghalta ×3 with 1 foil now shows the film beside <i>✦1</i>, so the tile and its details agree."),
 ("R2", "<b>Only the drawn printing's own foil.</b> Giada ×2 holds its foil copy in another printing: <i>✦1</i>, no film, under either rule. The film never stands for a copy whose art is not on screen."),
 ("R3", "<b>Decks: all foil only.</b> A deck tile draws the printing the deck uses (G5), and a slot holds one copy without saying which. With 1 foil of 3, a film would claim \"this deck uses my foil\", which the app cannot know. All foil is the one case where it is sure."),
 ("R4", "<b>The tally carries part foil on deck surfaces, no new mark.</b> Deck tiles and deck list rows already draw <i>✦1</i> with the tooltip <i>1 of your 3 copies is foil.</i> (#3845, foilTallyOf). Nothing is added."),
 ("R5", "<b>Hover preview follows the row it opens from.</b> Collection row: the Collection rule (film on part foil). Deck list row: the deck rule (none on part foil). Card details and its peek/neighbor plates keep #3871's rule."),
 ("R6", "<b>Tokens take the same split.</b> Collection token tile: the Collection rule (amends #3873 T5, which kept the tile at all-foil). Token details: unchanged from #3873. A deck's Tokens box tile: the deck rule; it records no finish yet, so it stays plain."),
 ("R7", "<b>Everything else stands.</b> Film only over the printing's own art; reduced motion, reduced transparency and forced colors follow the shipped rules; etched when every foil copy is etched. No schema change, no new copy."),
]
ENG = ("<b>Build, one sentence:</b> in <i>cardArt</i> (<i>src/lib/collection/browse.ts</i>) swap <i>soleFoilFinish</i> for <i>heldFoilFinish</i>, "
       "and leave <i>src/lib/decks/printings.ts</i> on <i>soleFoilFinish</i>, so no deck file changes. The Collection grid film, the rows' hover preview, "
       "the neighbor plate and a pick's list patch all read <i>cardArt</i>. One test pins it (<i>proposal.diff</i>).")

COLS = ["Surface", "Film draws when", "Part foil (1 of 3)", "All foil", "No foil", "vs main"]
ROWS = [
 ["<b>Collection grid and rows</b>", "any held copy of the drawn printing is foil, over its own art", "film + ✦1", "film + ✦", "plain", CH + ": part foil gains the film (was plain)"],
 ["<b>Card details</b> (and its peek, neighbor plates)", "any held copy of the shown printing is foil", "film, ×3 ✦1", "film, ×3 ✦", "plain", SAME + " (#3871)"],
 ["<b>Deck tile</b> (Card view)", "every held copy of the drawn printing is foil", "no film, ✦1", "film + ✦", "plain", SAME + ", now a stated rule"],
 ["<b>Hover preview</b> (desktop)", "the rule of the row it opens from", "Collection row: film. Deck row: none", "film", "plain", CH + " on Collection rows only"],
 ["<b>Deck list rows</b> (no art of their own)", "the row draws no film; its preview is the row above", "✦1", "✦", "nothing", SAME + " (#3845)"],
 ["<b>Tokens</b>", "Collection tile: Collection rule. Details: details rule. Deck Tokens box: deck rule", "tile film + ✦1, details film", "film", "plain", CH + ": Collection token tile (amends #3873 T5)"],
]

b = head("Foil film on part-foil stacks, R1",
  "One ruling for every surface. Collection boards rendered from current main (65845729) with <i>proposal.diff</i>; Today is main as it stands. "
  "Phone 390 and desktop 1300. Deck surfaces do not change, so they get no new boards: their rule is written down here.")
b += panel("The ruling", para(RULE))
b += table(COLS, ROWS, [230, 300, 230, 120, 100, 260])
b += row(panel("The calls", calls(CALLS)), panel("Engineering", para(ENG), w=520), gap=32)
b += h2("The change, up close", "Desktop 1300, Collection grid. Ghalta ×3, 1 foil in the printing the tile draws. Giada ×2, its foil copy in another printing.")
b += row(f("pf-close-today", "Today", "✦1 on both, no film on either.", show=410),
         f("pf-close-prop", "After", "Ghalta draws the film beside ✦1; Giada stays plain.", "R1 R2", show=410), gap=40)
MAIN = page("Foil film on part-foil stacks", 1600, 2600, b)

b = head("Collection", "Collection › Cards, all three states in one list. No foil: Ashling, Dina, Gisa. All foil: Jace (foil), Lathliss (etched). Part foil: Ghalta 1 of 3 (same printing), Giada 1 of 2 (other printing), Miku 2 of 3 etched, Zimone 3 of 12, Treasure 1 of 3 (token).")
b += h2("Phone 390, grid")
b += row(f("pf-grid390-today", "Today", "Part foil: ✦ count, no film.", show=390),
         f("pf-grid390-prop", "After", "Ghalta, Miku (silver) draw the film; Giada does not (other printing).", "R1", show=390), gap=40)
b += h2("Desktop 1300, grid")
b += row(f("pf-grid1300-today", "Today", "", show=1300), gap=40)
b += row(f("pf-grid1300-prop", "After", "Ghalta, Miku, Treasure and Zimone gain the film; Jace and Lathliss unchanged.", "R1 R6", show=1300), gap=40)
b += h2("Desktop 1300, rows: hover preview", "Rows draw no art; the preview on hover carries the film. The phone has no hover preview.")
b += row(f("pf-rows1300-today", "Today", "Ghalta ×3 ✦1: plain preview.", show=690),
         f("pf-rows1300-prop", "After", "Same row: the preview draws the film, as Ghalta's details do.", "R5", show=690), gap=40)
COLL = page("Collection", 1600, 4400, b)

files = {"Main.dc.html": MAIN, "Collection.dc.html": COLL}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
if mode == "canvas":
    idx = {"v":3,"createdOnFiles":{"v":1,"at":"2026-12-11T18:00:00Z"},"title":"Foil film on part-foil stacks","launch":{"view":"canvas"},"pages":[],
      "boards":{"Main.dc.html":{"x":0,"y":0,"w":1600,"h":2600,"title":"The ruling"},
                "Collection.dc.html":{"x":1680,"y":0,"w":1600,"h":4400,"title":"Collection"}},
      "order":["Main.dc.html","Collection.dc.html"],"notes":{},"designSystems":[]}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print("wrote", list(files))
