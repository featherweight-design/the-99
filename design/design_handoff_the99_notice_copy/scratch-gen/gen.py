# Notice wording + bracket blurbs, PR #3920 (2026-12-18). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = os.path.join(HERE, "..")
REPO = len(sys.argv) > 2 and sys.argv[2] == "repo"
BLOB = None if REPO else json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return f"art/{k}.webp" if REPO else BLOB[k]
def f(key, label, cap, t=None, show=None):
    k = "c-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("N1", "<b>The Bracket rules row's label says <i>changed</i>, not <i>moved</i>.</b> It labels the rules. On Scrappy Survivors, <i>moved</i> read as the deck's own bracket moving, whether it had or not. Game Changer, combo and other rows keep added / removed / moved."),
 ("N2", "<b>When the deck was already re-read under the new rules, the row says so:</b> a muted line, <i>This deck's bracket already follows these rules.</i> The Dec 17 release quietly rebuilt every reading under the Dec 14 rules but kept the notice, so <i>holds until you re-analyze</i> was no longer true. Decks not re-read yet keep today's words, which are still true for them."),
 ("N3", "<b>The foot tells the truth when the rules change is all that's left:</b> <i>Your bracket already follows these rules. Re-analyze to clear this notice.</i> If any other notice stands (a Game Changer added, say), the foot keeps <i>Your bracket holds until you re-analyze.</i>, which is true for that one."),
 ("N4", "<b>After Re-analyze clears everything, the sheet says so</b> and drops the button: <i>Nothing new since this analysis. Your bracket reads the deck as it is now.</i> Today it stays open, empty, with Re-analyze still offered, which is what made the Yuriko press look like it did nothing."),
 ("N5", "<b>Bracket blurbs restate the Dec 14 limits</b> on the two pickers that still described the old ones: guided build (Build a deck) and Upgrade this precon. Battlecruiser: no two-card combos (was <i>no fast combos</i>). Clash: no fast mana and no two-card combos (was <i>Combos only late in the game</i>). High-Power: up to six Game Changers (was <i>no Game Changer limit</i>)."),
 ("N6", "<b>A CI check keeps old bracket names out of the app's words</b>: Core, Upgraded and Optimized fail the build in any string or screen text, except on the Commander rules page, which describes the change on purpose. It found no old names, but it led to the stale limits in N5."),
]
QS = [
 ("Q1", "<b>The re-read line (N2) on every applied row, or only in the foot?</b> <b>My recommendation:</b> both, as drawn. The row says what this rule did to this deck; the foot says what the button does."),
]
b = head("Notice wording and bracket blurbs, PR #3920",
  "Follow-ups to the Dec 14 brackets release, from your Scrappy Survivors and Yuriko questions. Every frame is the real component from current main (<b>Today</b>) and from the PR branch (<b>#3920</b>), phone 390, Yuriko as the deck.")
b += row(panel("The calls", calls(CALLS)), panel("Open question", calls(QS), w=440), gap=32)
b += h2("Notices: a deck the release already re-read", "Analyzed Oct 10, rebuilt under the new rules on Dec 17. This is your Yuriko and Scrappy Survivors.")
b += row(f("base-n-applied", "Today", "", show=390), f("n-applied", "#3920", "changed, the re-read line, and a foot that says what Re-analyze does.", "N1 N2 N3", show=390), gap=40)
b += h2("Notices: after Re-analyze", "The press re-reads the bracket for free and clears the notice.")
b += row(f("base-n-empty", "Today", "Empty sheet, Re-analyze still offered.", show=390), f("n-empty", "#3920", "Says nothing is left; no button.", "N4", show=390), gap=40)
b += h2("Notices: other cases")
b += row(f("base-n-pending", "Today, not re-read yet", "", show=390), f("n-pending", "#3920, not re-read yet", "Only the label changes; the foot's words are still true.", "N1", show=390),
         f("base-n-mixed", "Today, with a Game Changer notice", "", show=390), f("n-mixed", "#3920, with a Game Changer notice", "The foot keeps holds, true for Entomb.", "N2 N3", show=390), gap=32)
MAIN_H = 3950
MAIN = page("Notice wording and bracket blurbs", 1800, MAIN_H, b)

b = head("Bracket pickers", "Build a deck (guided) and Upgrade this precon, Clash selected. Only the blurbs change.")
b += h2("Phone 390")
b += row(f("base-g-390", "Today, Build a deck", "", show=390), f("g-390", "#3920, Build a deck", "", "N5", show=390), f("base-p-390", "Today, Upgrade this precon", "", show=390), f("p-390", "#3920, Upgrade this precon", "", "N5", show=390), gap=32)
b += h2("Desktop 1300, Upgrade this precon")
b += f("base-p-1300", "Today", "", show=1300)
b += f("p-1300", "#3920", "", "N5", show=1300)
PICK_H = 2700
PICK = page("Bracket pickers", 1800, PICK_H, b)

files = {"Main.dc.html": (MAIN, "Notices", 1800, MAIN_H), "Pickers.dc.html": (PICK, "Bracket pickers", 1800, PICK_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-18T14:50:00Z"}, "title": "Notice wording and bracket blurbs", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
