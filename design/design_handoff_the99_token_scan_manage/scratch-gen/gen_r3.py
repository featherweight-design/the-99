# Token chip addendum R3 (2026-12-10): one board, Chip.dc.html. python3 gen_r3.py canvas <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src0 = open(os.path.join(HERE, "gen.py")).read()
exec(src0[:src0.index("SZ = ")])
SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, "sizes_r3.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/tk3-{k[3:]}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show, t=t)
b = head("The TOKEN chip moves above the name",
  "Addendum to the approved R2 tile, rendered from current main (f49bff67). As built, the tag sat on the sub-line in rarity's place, a boxed caps tag crammed into a 9px line, and read heavier than the chips around it. Now it takes the meta slot above the name, where <i>none free</i> sits on a card: same slot box, same height, radius, mono type and 1px outline as that chip, in neutral ink (a token is a kind, not a state). The sub-line keeps the set code alone.")
b += h2("Desktop · 1300", "Elemental (token) beside Giada (none free): the two chips now sit on the same line, in the same box.")
b += f("r3-chip-1300", "Addendum", "TOKEN chip in the meta slot; sub-line reads SLD.", "C1", show=1270)
b += row(f("r3-zoombuilt-1300", "As built (main today)", "Tag on the sub-line, bottom edge clipped.", show=600),
         f("r3-zoom-1300", "Addendum, close", "Chip in the slot above the name.", "C1", show=600))
b += h2("Phone · 390", "The 3-up tile. A card's availability chip drops to its glyph here; the token chip keeps its word, which fits at 59px in the 105px caption.")
b += row(f("r3-built-390", "As built (main today)", "Tag on the sub-line under Elemental and Goblin.", show=390),
         f("r3-chip-390", "Addendum", "Chip above the name; Elemental and Goblin line up with Giada's ◆.", "C1 C2", show=390))
b += h2("The calls")
b += "\n".join(rule(c, t) for c, t in [
 ("C1", "<b>Tile:</b> the TOKEN chip is the first occupant of the meta line after the foil glint, in <code>CARD_TILE_SLOT_BOX</code> with a 1px <code>--border-strong</code> outline and <code>--fg-muted</code> ink, glyph at 9px then the word <i>token</i> in the slot's lowercase mono, like <i>none free</i>. Decks never claim tokens, so it never meets an availability chip; bracket marks and the combo mark never apply to tokens either."),
 ("C2", "<b>Sub-line:</b> a token's sub-line is the set code alone (no rarity, price or date, as R2). The <code>compact</code> TokenTag variant goes away."),
 ("C3", "<b>Row:</b> unchanged. The list row already draws the tag after the name, in the same cluster as the availability marker, and nothing clips there."),
 ("B1", "<b>Build bug (moot once C1 lands):</b> the compact tag is 14px tall with a border inside the sub-line's 9px <code>leading-none</code> <code>truncate</code> box, so <code>overflow: hidden</code> cuts its bottom border."),
])
b += h2("Row · 1300 (unchanged)")
b += f("r3-row-1300", "List row", "Goblin's TOKEN tag after the name, Giada's none free marker in the same place.", "C3", show=1270)
files = {"Chip.dc.html": page("TOKEN chip above the name", 1900, 2900, b)}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
