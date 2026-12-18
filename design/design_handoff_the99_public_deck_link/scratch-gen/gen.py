# Public deck link R1 (2026-12-17). python3 gen.py canvas <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
ROOT = os.path.join(HERE, "..")
BLOB = json.load(open(os.path.join(ROOT, "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(ROOT, "art", "sizes.json"))).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    k = "p1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def f2(key, label, cap, t=None, show=None):
    k = "p2-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("L1", "<b>Share a link is a row in the deck ⋯ menu,</b> first in its who-sees-it group, above Hidden from friends. The same menu on a Decks tile and in the deck header, as a panel on desktop and the sheet on a phone. Its hint says <i>Off ›</i> or <i>On ›</i>, and the › says it opens a step, as Move to does."),
 ("L2", "<b>The step says who sees what, then one checkbox.</b> <i>Anyone with the link can see this deck, signed in or not. They see its commander and cards. Never prices, what you still need to buy, notes, or what you own.</i> The checkbox, <i>Anyone with the link</i>, is the same square box as Hidden from friends. Every deck starts off."),
 ("L3", "<b>Selecting is Instant.</b> The link is made in the browser, so the field and Copy show in the frame of the press; the save follows. A refusal clears it and says so under the row, in the panel or sheet (W1). Deselecting is Instant too; its refusal selects it again and says the link still works."),
 ("L4", "<b>The field and Copy are Add a friend's link sheet.</b> Copy turns to <i>✓ Copied</i> for 2s. On a phone with a share sheet, Share leads and Copy sits under it, as on the friend link. <i>Open the page ↗</i> opens it in a new tab so you see what others see."),
 ("L5", "<b>Deselecting kills the link.</b> Every copy already sent answers the public not-found page, the same 404 as a typo (as a hidden friend deck reads the same as a deleted one). Selecting it again makes a new link. No separate Reset."),
 ("L6", "<b>The page is the public commander page's shell</b> at <i>/d/{12 characters}</i>: the top bar; the commander card (on its own art's wash on a phone); kicker COMMANDER DECK, the deck's name, its commanders, the identity and card count; <i>Zimone as a commander →</i> to the public commander page; the signed-out block (under the left column on desktop, last on a phone)."),
 ("L7", "<b>The list is the friend deck page's read-only list:</b> by type, A to Z, List and Cards, the basics on one line. Everything a friend's page draws about the reader goes (ownership dots, the own band, the dot key, shared decks, the basics' <i>not counted</i>). As for friends: no prices, buy tags, status, notes, lock, proxy or auto tags, Maybeboard or tokens. Never the owner's name."),
 ("L8", "<b>A card press opens that card's public page</b> (/card/…); desktop hover still shows the art. The card details sheet isn't used, since it reads an account."),
 ("L9", "<b>Same page for everyone,</b> signed in or not, like the card and commander pages: it reads no session and caches per deck. It asks search engines not to index it (noindex), so a link stays where you sent it."),
 ("L10", "<b>The link preview is the commander page's image with the deck in place:</b> kicker, the deck's name, its commanders, count and identity, the lockup. Title <i>Zimone's Prime Time · a Commander deck on The 99</i>. No owner name."),
 ("L12", "<b>R2: a deck with a live link wears a link mark</b> wherever Hidden from friends draws its mark, right after it: the glyph alone on a Decks tile (its name rides the tile's spoken status, <i>public link</i>), glyph and words <i>Public link</i> in the deck header's chips row, and an entry in the /decks key, drawn only when a shown deck has a link. Same 20-unit stroke drawing at 1.6, same muted ink."),
 ("L11", "<b>Data:</b> <i>decks.public_token</i>, nullable and unique, one migration. The public read lives with the other public loaders and reads the live list, as a friend's page does. Deleting the deck or the account ends the link. Two presses for the press registry (select, deselect)."),
]
QS = [
 ("Q1", "<b>Answered: no owner name.</b> The page shows the deck, its commander and cards only."),
 ("Q2", "<b>Answered: separate.</b> Hidden from friends and Settings never touch the link; it works until you deselect it."),
 ("Q3", "<b>Answered: any deck, live list.</b> Drafts and decks you're building can have a link, and the page shows the list as it stands now."),
 ("Q4", "<b>Answered: yes, a mark.</b> Drawn in R2 as L12, on its own board."),
]

b = head("Public deck link, R2",
  "Share one deck with anyone through a read-only link. Off for every deck until you turn it on; strangers see what a friend sees, minus anything about them. "
  "Every frame is the real app from current main (92558d45) with <i>proposal.diff</i> on top: the live deck page (Zimone deck) and the public page shell, phone 390 and desktop 1300.")
b += row(panel("The calls", calls(CALLS)), panel("Questions, answered", calls(QS), w=480), gap=32)
b += h2("The deck ⋯ menu, up close", "Desktop 1300, the deck header's ⋯.")
b += row(f("base-menu-close", "Today", "", show=400), f("menu-close", "1. Share a link row", "Off ›, first in its group.", "L1", show=400), f("menuon-close", "With a live link", "On ›", "L1", show=400), gap=40)
b += row(f("off-close", "2. The step, off", "Who sees what, one checkbox.", "L2", show=400), f("on-close", "3. Selected", "The link and Copy.", "L3 L4", show=400), f("copied-close", "4. Copied", "", "L4", show=400), gap=40)
b += row(f("refused-close", "Couldn't make the link", "Clears, line under the row.", "L3", show=400), f("refusedoff-close", "Couldn't turn it off", "Selected again; the link still works.", "L3", show=400), gap=40)
MAIN_H = 3500
MAIN = page("Public deck link", 1600, MAIN_H, b)

b = head("Turn on a link", "The deck header's ⋯ on a phone (the same sheet as a Decks tile's).")
b += h2("Phone 390")
b += row(f("base-menu-390", "Today", "", show=390), f("menu-390", "1. ⋯ pressed", "Share a link, Off ›.", "L1", show=390), f("off-390", "2. The step", "", "L2", show=390), gap=32)
b += row(f("on-390", "3. Selected", "Field and Copy.", "L3 L4", show=390), f("share-390", "With a share sheet", "Share leads, Copy under it.", "L4", show=390), f("copied-390", "Copied", "", "L4", show=390), gap=32)
b += row(f("menuon-390", "Menu with a live link", "On ›", "L1", show=390), f("refused-390", "Couldn't make the link", "", "L3", show=390), f("refusedoff-390", "Couldn't turn it off", "", "L3", show=390), gap=32)
b += h2("Desktop 1300")
b += f("on-1300", "Selected, in place", "", "L3", show=1300)
OWN_H = 4300
OWN = page("Turn on a link", 1450, OWN_H, b)

b = head("The page a link opens", "/d/k7Qx2mPa9vRt, signed out (and the same signed in).")
b += h2("Phone 390")
b += row(f("page-390", "Top", "Art wash, heading, commander link, the list.", "L6", show=390), f("foot-390", "Foot", "Lands, basics line, the signed-out block.", "L6 L7", show=390), f("cards-390", "Cards view", "", "L7", show=390), gap=32)
b += row(f("gone-390", "Link turned off", "The public not-found.", "L5", show=390), gap=32)
b += h2("Desktop 1300")
b += f("full-1300", "List view", "Left column holds the commander and the signed-out block.", "L6 L7 L8", show=1300)
b += f("cards-1300", "Cards view", "", "L7", show=1300)
b += f("gone-1300", "Link turned off", "", "L5", show=1300)
b += h2("Link preview")
b += row(f("og-full", "The image", "1200×630, shown at half size.", "L10", show=600), f("og-unfurl", "In a chat app", "Title and description from the page.", "L10", show=560), gap=40)
PG_H = 6950
PG = page("The page a link opens", 1450, PG_H, b)

b = head("R2: the link mark", "A deck with a live link is marked beside the Hidden from friends mark. Prime Time has a link; Zombie Party is hidden from friends and has a link.")
b += h2("Decks, phone 390")
b += row(f2("decks-today-390", "Today", "", show=390), f2("decks-390", "With the mark", "Glyph after the status pill.", "L12", show=390), f2("decks-key-390", "The key", "public link, after hidden from friends.", "L12", show=390), gap=32)
b += h2("Deck header")
b += row(f2("head-390", "Phone 390", "Public link in the chips row.", "L12", show=390), f2("head-close", "Desktop 1300, up close", "", "L12", show=700), gap=40)
b += h2("Decks, desktop 1300")
b += f2("decks-today-1300", "Today", "", show=1300)
b += f2("decks-1300", "With the mark", "", "L12", show=1300)
MK_H = 4450
MK = page("R2: the link mark", 1450, MK_H, b)

files = {"Main.dc.html": (MAIN, "The calls", 1600, MAIN_H), "Owner.dc.html": (OWN, "Turn on a link", 1450, OWN_H), "Page.dc.html": (PG, "The page a link opens", 1450, PG_H), "Mark.dc.html": (MK, "R2: the link mark", 1450, MK_H)}
os.makedirs(out, exist_ok=True)
x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html)
    boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-17T14:40:00Z"}, "title": "Public deck link", "launch": {"view": "canvas"}, "pages": [],
       "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print("wrote", list(files))
