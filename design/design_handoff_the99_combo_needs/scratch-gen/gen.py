# Combos not live in the deck R1 (2026-12-18). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art", "sizes.json"))).items()}
def src(k): return f"art/{k}.webp"
def f(k, label, cap, t=None, show=None):
    w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
CALLS = [
 ("N1", "<b>A held combo gets one of four readings</b> from its Spellbook <i>Needs</i> line. <b>Sure</b>: no need beyond the two pieces themselves (summoning sickness, counters or attachments on them). <b>Met</b>: a need The 99 checks, and the deck has it. <b>Not live</b>: a need The 99 checks, and the deck has nothing for it. <b>Can't check</b>: any other Needs line. Only <b>not live</b> stops counting; the other three count as today."),
 ("N2", "<b>Three needs are checked</b>, the ones a decklist can answer: creatures or nonland permanents that <i>tap to produce</i> mana (Gilraen + Village Bell-Ringer, Isochron Scepter + Dramatic Reversal), a way to <i>give X lifelink</i> (Walking Ballista + Archangel of Thune or Heroic Feast), and a way to <i>gain life</i> (Exquisite Blood + Sanguine Bond). 265 of the 3,337 combos the app counts today. Anything unrecognised counts, as now."),
 ("N3", "<b>A not-live combo sets no bracket.</b> Colin's Éowyn deck with Gilraen + Bell-Ringer and no mana creatures goes from <i>High-Power or Unlimited</i> to <i>Exhibition or Battlecruiser</i>. The climb has nothing new: it only ever shows combos that count."),
 ("N4", "<b>The Two-card combos tile still shows it.</b> The figure counts only combos that count. A line <i>1 not live in this deck</i> sits under the names, in the slot the Game changers tile uses for <i>N are fast mana</i>. If every combo is not live, the figure reads 0, the tile names the pair, and its link reads <i>see why</i>."),
 ("N5", "<b>The combos sheet puts counted combos first</b>, then a <i>Not live in this deck</i> heading with one sentence: <i>Both cards are here, but this deck can't make it go off, so it doesn't set your bracket.</i> Each not-live combo's foot reads <i>not counted toward your bracket</i> in place of <i>assembled in this list</i>."),
 ("N6", "<b>Under the Needs line, The 99's own reading</b>, below a hairline so Spellbook's words stay as quoted. Not live: <i>This deck has no creatures that tap for mana.</i> / <i>Nothing in this deck gives Walking Ballista lifelink.</i> / <i>Nothing in this deck gains you life.</i> Met: <i>✓ Gains you life: Soul Warden</i>, naming the cards. Can't check: <i>The 99 can't check this against your cards, so it counts.</i> The same combo body draws card details' combo sheet (Colin's screenshot), so it gets these lines too."),
 ("N7", "<b>It flips when the deck changes.</b> Add a mana creature and Gilraen + Bell-Ringer counts again on the next analysis. Suggested changes and Proposed cuts read the same profile, so a card that makes a combo live shows the bracket move it causes. No player override (doc Q1)."),
 ("N8", "<b>Engineering:</b> parse the three need shapes from <code>notable_prerequisites</code> (already ingested), check the deck's oracle text, add <code>live</code> to <code>ComboRef</code> and <code>notLiveCombos</code> to the profile, bump <code>PROFILE_VERSION</code> so cached decks rebuild. <code>slotDeck</code> is unchanged. Frames: current main 3d3b9810 + <i>proposal.diff</i> (types, findings, combos sheet, copy); fixtures stand in for detection."),
]
b = head("Combos not live in the deck, R1",
  "A two-card combo whose Spellbook <i>Needs</i> line this deck can't meet stops setting the bracket, and the deck says why. Every frame is the real Analysis tab from current main; <b>Today</b> = main, <b>R1</b> = proposal.diff. Card art is real; decks are stand-ins for Colin's and Max's examples.")
b += panel("The calls", calls(CALLS))
b += h2("Colin's Éowyn deck, desktop 1000", "Gilraen + Village Bell-Ringer held, no creatures that tap for mana.")
b += row(f("cn-base-A-1000", "Today", "High-Power or Unlimited, on a combo that can't go off.", show=640), f("cn-A-1000", "R1", "Exhibition or Battlecruiser; the tile keeps the pair, says it isn't live, and opens onto why.", "N3 N4", show=640), gap=32)
MAIN_H = 1600
MAIN = page("Combos not live in the deck", 1500, MAIN_H, b)

b = head("The combos sheet, desktop 1000", "A deck with three combos: one met, one The 99 can't check, one not live.")
b += row(f("cn-rB-1000", "R1, top", "Met and can't-check combos count, each with its reading under Needs.", "N5 N6", show=620), f("cn-rBs-1000", "R1, scrolled", "The not-live group after them.", "N5 N6", show=620), gap=32)
b += row(f("cn-B-1000", "R1, What is in this deck", "2 counted, 1 not live.", "N4", show=620), f("cn-rA-1000", "R1, Colin's deck", "Only a not-live combo: the sheet's count is 0 and the group leads.", "N5", show=620), gap=32)
SH_H = 1700
SH = page("Combos sheet", 1450, SH_H, b)

b = head("Phone 390", "Same calls on the phone sheet and rows.")
b += row(f("cn-base-A-390", "Today, Colin's deck", "", show=300), f("cn-A-390", "R1", "", "N3 N4", show=300), f("cn-rA-390", "R1, see why", "", "N5 N6", show=300), f("cn-rBs-390", "R1, not-live group", "", "N5 N6", show=300), gap=28)
PH_H = 1150
PH = page("Phone", 1450, PH_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1500, MAIN_H), "Sheet.dc.html": (SH, "Combos sheet, desktop", 1450, SH_H), "Phone.dc.html": (PH, "Phone 390", 1450, PH_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-18T21:40:00Z"}, "title": "Combos not live in the deck", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
