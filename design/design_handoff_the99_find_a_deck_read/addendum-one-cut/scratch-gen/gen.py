# Find a deck: one cut included, R2 (2026-12-28). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "art/sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None):
    k = "c2-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=w, t=t)
CALLS = [
 ("C1", "<b>One credit still ranks every deck, and now includes one cut.</b> The player chooses which deck gets it. The commanders of the decks being compared show above the button."),
 ("C2", "<b>Each deck shows its commander's art.</b> <i>Find a cut</i> is marked <i>included</i> until it's used. Add only and Send to Maybeboard always work."),
 ("C3", "<b>Pressing <i>Find a cut</i> opens the swap.</b> The card going in is there from the start. The card coming out loads in its place for about 20 seconds, then arrives with its reason."),
 ("C4", "<b>Swap in marks it on the cards.</b> The one coming out goes gray and the one going in gets the ring. Pressing Swapped in puts it back."),
 ("C5", "<b>One cut per read.</b> After that, other decks keep Add only and Send to Maybeboard. Nothing here asks for another credit. If a cut can't be found, it isn't used up."),
 ("C6", "<b>Not drawn: a deck with fewer than 100 cards.</b> It has room, so it needs no cut and only offers Add and Send to Maybeboard."),
]
F = [("today", "Today", "Every deck gets a cut, from a weaker AI, with no pictures or reason.", None),
 ("offer", "1. Before the press", "The decks it will compare, by commander.", "C1"),
 ("running", "2. Comparing the decks", "About 11 seconds. The rows load in their final shape.", "C1"),
 ("choose", "3. Choose a deck for the cut", "Either deck can have it.", "C2"),
 ("finding", "4. Finding the cut", "The outgoing card and its reason are loading.", "C3"),
 ("found", "5. The cut", "Both cards, and why this one comes out.", "C3"),
 ("swapped", "6. Swapped in", "Done, and it can be undone from the same button.", "C4"),
 ("failed", "7. The cut couldn't be found", "The player can try again now or come back later.", "C5"),
 ("fold", "8. Every deck that could take it", "The free list, opened after the cut is used.", "C5")]
b = head("Find a deck: one cut included, R2",
  "One credit finds the decks a card helps most and includes one cut, for the deck the player picks. Every frame is the real view from today's app with the change on top, in Kamigawa. The decks and cards are samples.")
b += row(panel("What changes", "\n".join(rule(c, t) for c, t in CALLS)))
b += h2("Phone, 390") + row(*[f(k + "-390", l, c, t) for k, l, c, t in F])
b += h2("Desktop, the card details pane at 500") + row(*[f(k + "-d", l, c, t) for k, l, c, t in F])
W, H = 2272, int(os.environ.get("H", 4600))
open(os.path.join(out, "Main.dc.html"), "w").write(page("Find a deck: one cut included", W, H, b))
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-28T22:25:00Z"},"title":"Find a deck: one cut included","launch":{"view":"canvas"},"pages":[],
  "boards":{"Main.dc.html":{"x":0,"y":0,"w":W,"h":H,"title":"Which deck needs it most?"}},"order":["Main.dc.html"],"notes":{},"designSystems":[]}, open(os.path.join(out, "canvas.json"), "w"))
