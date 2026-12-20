# New deck build options R1 (2026-12-20). python3 -I gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.environ.get("BLOBS", os.path.join(ROOT, "blobs.json"))))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(k, label, cap, t=None, show=None):
    w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)

CALLS = [
 ("N1", "<b>The same three rows as the commander page's New deck screen</b>: Free build, Guided build (2 credits), Just the commander. The real <code>BuildChoice</code>, same copy, same look, same rules (Guided dims with its reason when credits run short, and drops out when the switch is off). Free build stays the default, so a press that changes nothing builds what it builds today."),
 ("N2", "<b>Desktop: in the Selected box</b>, under the deck name, once a commander is picked, exactly where the commander page's screen draws them. The button follows the row: <i>Create deck →</i> for Free and Just the commander, <i>Next · Strategy</i> for Guided."),
 ("N3", "<b>Phone: the dock's Create deck opens a sheet</b> titled with the deck name, holding the three rows and the button that builds. Drawn in the scrolling flow instead, the rows would sit above the list, 460px tall, and push the list under your thumb on every pick. The dock itself is unchanged."),
 ("N4", "<b>Guided opens the guided sheet you already have</b> (strategy, bracket, cards) after <i>Next · Strategy</i>, as it does from the commander page. Nothing new past that point."),
 ("N5", "<b>A partner rides along.</b> Free build and Just the commander already take one. The guided offer already reads a list of commanders; that a guided run keeps the partner end to end is checked in the build."),
 ("N6", "<b>Engineering:</b> the picker learns which commander you picked only on the client, so the Guided row's offer (strategies, credits) is read on the pick through a small server action rather than at page load, and the row waits with the busy edge while it arrives. <code>createDeck</code> already takes the build kind. Frames are current main 4374c0cf plus the proposal."),
]
QS = [
 ("Q1", "<b>Phone sheet vs inline.</b> I went with a sheet on phones (N3) because inline rows would move the list on every pick. If you would rather phones match the commander page exactly, inline under the name field is a small change."),
 ("Q2", "<b>Remember the last choice?</b> Today the commander page starts on Free build every time. I kept that; say if New deck should remember."),
]
b = head("New deck: how to build it, R1",
  "You asked for Create deck on New deck to offer the same options as the commander page instead of just building. Every frame is the real New deck page from current main with Thranduil picked; <b>Today</b> = main, <b>R1</b> = the proposal.")
b += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS)), panel("Open questions", "\n".join(rule(c, t) for c, t in QS), w=520), gap=32)
b += h2("Desktop 1300", "The Selected box gains the three rows under the name. Free build is selected until you pick another.")
b += row(f("n1-base-1300", "Today", "Create deck builds the free fill straight away, with no choice.", show=640),
         f("n1-free-1300", "R1, Free build (default)", "Same press, same result as today when you change nothing.", "N1 N2", show=640), gap=32)
b += row(f("n1-guided-side", "R1, Guided build", "The button turns into Next · Strategy and opens the guided sheet.", "N2 N4"),
         f("n1-empty-side", "R1, Just the commander", "Thranduil and 99 empty slots.", "N2"), gap=32)
MAIN_H = 2350
MAIN = page("New deck build options", 1500, MAIN_H, b)

b = head("Phone 390", "Pick a commander and name the deck as today; the dock's Create deck opens the sheet.")
b += row(f("n1-base-390", "Today", "Whole page. The dock's Create deck builds straight away.", show=390),
         f("n1-sheet-390", "R1, the sheet on Create deck", "Free build selected; Create deck → builds.", "N3"),
         f("n1-sheet-guided-390", "R1, Guided picked", "Next · Strategy opens the guided sheet.", "N3 N4"), gap=32)
PH_H = 1750
PH = page("Phone", 1450, PH_H, b)

files = {"Main.dc.html": (MAIN, "The calls + desktop", 1500, MAIN_H), "Phone.dc.html": (PH, "Phone 390", 1450, PH_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-20T15:30:00Z"}, "title": "New deck build options", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
