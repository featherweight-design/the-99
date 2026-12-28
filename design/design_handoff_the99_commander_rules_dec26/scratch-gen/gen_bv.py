# Bracket verdicts R1 (2026-12-14): canvas boards. python3 gen_bv.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]; mode = "canvas"
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(os.path.join(HERE, "art_bv", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art_bv", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
CALLS = [
 ("V1", "<b>Fast mana is counted inside Game Changers.</b> Wizards' Permanent Fast Mana list (12 cards: Mana Vault, Mox Diamond, Ancient Tomb…) is a category of the Game Changers list, so it is read off the same cards. The climb's <i>Your cards</i> rung gains a <i>Fast mana</i> row under <i>Game changers</i>, same bolt mark and <i>N allowed</i>. The findings' Game changers tile gains one line, <i>1 is fast mana</i>. No sixth tile. Clash allows none; High-Power allows 3."),
 ("V2", "<b>Two-card combos: none at Clash or below.</b> Any combo Spellbook records as a loop or a win moves a deck to High-Power or Unlimited. The 3-vs-4 lean (can the deck find both halves) retires with its line and modal, because the rule no longer asks it. The finding is renamed <i>Two-card combos</i>, Wizards' term."),
 ("V3", "<b>The top of the scale.</b> High-Power has limits now (6 Game Changers, 3 fast mana, no mass land denial). A deck past any of them reads <i>Unlimited</i> alone, a new verdict the old rules could not reach. Its climb shows High-Power below with what to cut. Inside High-Power's limits it reads <i>High-Power or Unlimited</i>, and the Unlimited rung says the difference is how you play it."),
 ("V4", "<b>One extra turn is allowed through Clash.</b> A deck whose only flag is a lone Time Warp reads <i>Exhibition or Battlecruiser</i> (it was Core)."),
 ("V5", "<b>The All brackets sheet</b> takes the new names, a Fast mana row, High-Power's limits and the Dec 14 post as its source. On a phone the five rules stay columns; the bracket column widens so <i>Battlecruiser</i> fits. Wizards' lines for rules that changed are left out until they can be quoted word for word from the Dec 14 post."),
 ("V6", "<b>Elsewhere, no new drawing:</b> Decks &gt; Stats bracket rows become 1–2 · 2 · 3 · 4–5 · 5 (a lone Unlimited row replaces the lone 4). Copy that names old brackets is renamed (About pages, card notes: mass land denial now reads <i>Only Unlimited allows it.</i>, Rule 0 seat lines, Tuning's bracket-name filter). Decks re-read on release; the Notices <i>Bracket rules</i> entries say what moved (canvas 1)."),
 ("V7", "<b>Drawn with what ships.</b> Every frame is the real VerdictBlock, BracketClimb, FindingsBlock and AllBracketsSheet rendered from main (92558d4) and from main plus the proposed rules engine. Nothing new is invented: fast mana reuses the Game Changer mark."),
]
QS = [
 ("Q1", "Wizards' quotes: re-quote the changed rules word for word from the Dec 14 post before release, or ship those rows without a quote? Recommend re-quote; the post is the source the sheet names."),
 ("Q2", "Declared answers carry over by number: a deck declared Optimized (4) reads High-Power, cEDH (5) reads Unlimited. Recommend yes, with no prompt to re-declare."),
 ("Q3", "The fast mana list is ours to keep (Scryfall only flags Game Changers). Recommend it lives beside the limits in the rules file, and any change bumps the rules version so decks re-read."),
]
def pair(k, label, cap, t):
    return row(f(f"bv-base-{k}-1100", "Today (main)", "", None, show=640), f(f"bv-prop-{k}-1100", "Dec 2026 rules", cap, t, show=640), gap=40)
b = head("Bracket verdicts under the Dec 2026 rules, R1",
  "What a deck's Analysis says once the app reads the Dec 14 brackets. Each frame is the real Analysis rendered from current main, then from main plus the proposed rules engine. Plan issue <a href=\"https://github.com/featherweight-design/the-99/issues/3893\" style=\"color:#E8A25C\">#3893</a>; announcement and rules page on canvas 1.")
b += panel("The calls", calls(CALLS))
b += panel("Open questions", calls(QS))
b += h2("Three Game Changers, one of them Mana Vault", "Clash allows three Game Changers but no fast mana, so this deck moves up. The cut is named: Mana Vault.")
b += pair("fast3", "", "Fast mana row in the climb; <i>1 is fast mana</i> on the tile.", "V1 V3")
b += row(f("bv-prop-fast3-390", "Phone 390", "Same deck on a phone.", "V1", show=390), gap=40)
MAIN = page("Bracket verdicts", 1500, 3000, b)

b = head("More decks", "Each pair: today, then under the Dec 2026 rules.")
b += h2("A two-card combo, no Game Changers", "")
b += pair("combo", "", "Any combo is past Clash; no lean, no tutor talk.", "V2")
b += h2("One extra-turn card", "")
b += pair("turn1", "", "Exhibition or Battlecruiser, was Core.", "V4")
b += h2("Seven Game Changers", "")
b += pair("gc7", "", "Past High-Power's six: Unlimited alone.", "V3")
b += h2("Four fast mana", "Today this deck reads Optimized or cEDH.")
b += row(f("bv-prop-fast4-1100", "Dec 2026 rules", "Four fast mana is past High-Power's three.", "V1 V3", show=640), gap=40)
VERD = page("More decks", 1500, 3000, b)

b = head("All brackets sheet", "The reference sheet behind <i>see all brackets →</i>. Today, then under the Dec 2026 rules.")
b += row(f("bv-base-sheet-1300", "Today, desktop", "", None, show=650), f("bv-prop-sheet-1300", "Dec 2026, desktop", "Fast mana row; High-Power has limits.", "V5", show=650), gap=40)
b += row(f("bv-base-sheet-390", "Today, phone", "", None), f("bv-prop-sheet-390", "Dec 2026, phone", "Bracket column widened for Battlecruiser.", "V5"), gap=40)
SHEET = page("All brackets sheet", 1500, 1760, b)

files = {"Main.dc.html": MAIN, "Decks.dc.html": VERD, "Sheet.dc.html": SHEET}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
canvas = {"v":3,"createdOnFiles":{"v":1,"at":"2026-12-14T23:40:00Z"},"title":"Bracket verdicts under the Dec 2026 rules","launch":{"view":"canvas"},"pages":[],
 "boards":{"Main.dc.html":{"x":0,"y":0,"w":1500,"h":3000,"title":"Verdicts"},"Decks.dc.html":{"x":1580,"y":0,"w":1500,"h":3000,"title":"More decks"},"Sheet.dc.html":{"x":3160,"y":0,"w":1500,"h":1760,"title":"All brackets sheet"}},
 "order":["Main.dc.html","Decks.dc.html","Sheet.dc.html"],"notes":{},"designSystems":[]}
json.dump(canvas, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
