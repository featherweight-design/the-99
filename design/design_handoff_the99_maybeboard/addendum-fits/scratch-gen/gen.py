# Send to Maybeboard from Find a deck for it, R1 (2026-12-19). python3 gen.py <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None):
    k = "f-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=w, t=t)
CALLS = [
 ("M1", "<b>Each read row gets a third press, <i>Send to Maybeboard</i>.</b> It is card details' Maybeboard button as shipped (the dashed-card mark and the same words), in the row's action group: its own full-width line under Swap in and Add only on phones, third in the row on desktop. Quieter edge than Add only, so Swap in still leads."),
 ("M2", "<b>Same select/unselect as the pair.</b> Pressed, it lights as <i>On the Maybeboard</i> (card details' lit look), Swap in and Add only dim and the cut line drops its note. The lit button says where the card went; no extra line. Pressing it again takes the card back off. A Swap in or Add only dims it the same way."),
 ("M3", "<b>Every deck that could take it:</b> each row gets the search bar's Maybeboard square (ghost mark, 44px on phones) just before Add. Sent, the square lights and Add dims. No note and no Open the deck: the deck name is already the link to the deck."),
 ("M4", "<b>No copy, no credit, no toast.</b> The Maybeboard never claims a copy, so the press is there with or without a free one (to-buy rows too). Instant like the other Maybeboard presses; a refusal is the row's own error line. Data: new source <i>fits</i> (one migration on the source check, as <i>list</i> was)."),
 ("M5", "<b>Already parked?</b> A deck whose Maybeboard already holds the card opens with its press lit, so it can be taken off from here. A stale or changed row (dimmed) keeps the press off, as its Swap in and Add only are."),
]
b = head("Send to Maybeboard from Find a deck for it, R1b",
  "R1b, your notes: no where-it-went line under a sent row, and no Open the deck (the deck name already goes there). Your ask: an option on Find a deck for it to send the card to a deck's Maybeboard instead of the 99. Every frame is the real view from current main (abf18783) with <i>proposal.diff</i> on top, in Kamigawa like your screenshot: Jennika's Technique, the Kratos and Funny Test read, 5 decks in the full list. Phone 390, desktop card-details pane (500px).")
b += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS)))
b += h2("Phone 390", "Today, then after: at rest, sent to Kratos's Maybeboard from the read, the full list, sent to Funny Test's from the list.")
b += row(f("base-rest-390", "Today", "Swap in and Add only."), f("prop-rest-390", "1. After, at rest", "Send to Maybeboard under the pair.", "M1"),
         f("prop-parked-390", "2. Sent from the read", "Lit; the pair dims. Nothing else.", "M2"),
         f("prop-list-390", "3. Every deck that could take it", "The Maybeboard square before each Add.", "M3"),
         f("prop-listparked-390", "4. Sent from the list", "Square lit, Add dimmed.", "M3"), gap=40)
b += h2("Desktop (card details pane, 500px)", "The same five states. On desktop the press sits third in the action row.")
b += row(f("base-rest-d", "Today", ""), f("prop-rest-d", "1. After, at rest", "", "M1"), f("prop-parked-d", "2. Sent from the read", "", "M2"),
         f("prop-list-d", "3. The full list", "", "M3"), f("prop-listparked-d", "4. Sent from the list", "", "M3"), gap=40)
W, H = 2780, 2300
open(os.path.join(out, "Main.dc.html"), "w").write(page("Send to Maybeboard from Find a deck for it", W, H, b))
idx = {"v":3,"createdOnFiles":{"v":1,"at":"2026-12-19T05:05:00Z"},"title":"Send to Maybeboard from Find a deck for it","launch":{"view":"canvas"},"pages":[],
  "boards":{"Main.dc.html":{"x":0,"y":0,"w":W,"h":H,"title":"Find a deck for it: Maybeboard"}},"order":["Main.dc.html"],"notes":{},"designSystems":[]}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
