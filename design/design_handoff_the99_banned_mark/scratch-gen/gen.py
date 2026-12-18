# Banned mark R1 + R2 (2026-12-18). python3 gen.py <outdir> [repo]  (repo = art/ paths instead of canvas blobs)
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
    k = "b1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("B1", "<b>Card details says it under the type line:</b> the deck's red <b>!</b> notice mark, then <i>Not legal in Commander</i>, the Notices sheet's own group name. It sits in the head, so a phone shows it at the first snap, before All details. Desktop modal and phone sheet alike, every place card details opens (Collection, a deck, search, a friend's page)."),
 ("B2", "<b>Read from <code>cards.commander_legal</code>, which card details already loads</b> (it gates Find a deck). Scryfall's <i>banned</i> and <i>not legal</i> are one boolean in our catalog, so the words say <i>not legal</i>, as the deck notices and the deck search fix (PR #3917) do. Tokens carry false too and draw nothing."),
 ("B3", "<b>Collection rows and tiles draw the same ! mark</b>, first after the name, ahead of the bracket marks, with a desktop hover saying <i>Not legal in Commander</i>. It takes one mark's room on a tile, so the +N fold comes one mark sooner, as the foil glint does. The list payload gains a <code>notLegal</code> flag (Find a deck's illegal read already finds these cards)."),
 ("B4", "<b>The Collection key glosses it:</b> <i>not legal in Commander</i>, after the four bracket facts."),
 ("B5", "<b>Nothing else changes.</b> The card stays owned, counted, tradable and addable to the Wishlist. Find a deck already hides for these cards; the deck search's empty state is PR #3917's."),
]
QS = [
 ("Q1", "<b>Rows inside a deck.</b> A banned card in a deck shows today only through the header's <i>Not legal</i> tag and the Notices sheet; its row is plain. <b>My recommendation:</b> the same ! on the deck row and tile, first mark, never folded. Not drawn here; say yes and I'll add it as R2."),
 ("Q2", "<b>Other card lists</b> (Wishlist, Sets, a friend's Spares). <b>My recommendation:</b> leave them for now. Card details covers every one of them in one press."),
]
b = head("Banned cards in card details, R1",
  "A tester couldn't add Astral Titan (FCA #48, the Final Fantasy printing of Primeval Titan, banned in Commander) to a Green deck, and card details gave no hint why. "
  "Every frame is the real Collection page and card details from current main (5dc7ad04) with <i>proposal.diff</i> on top: phone 390, desktop 1300. Matches the deck notices' existing ! mark and words; nothing new is invented.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=480), gap=32)
b += h2("Card details, up close", "Desktop 1300, Astral Titan.")
b += row(f("base-det-close", "Today", "No word about legality anywhere.", show=640), f("det-close", "R1", "The ! and Not legal in Commander under the type line.", "B1", show=640), gap=40)
b += h2("Collection rows, up close", "Desktop 1300.")
b += row(f("rows-close", "R1", "Astral Titan and Mana Crypt carry the !. The key glosses it.", "B3 B4", show=620), gap=40)
MAIN_H = 2350
MAIN = page("Banned cards in card details", 1600, MAIN_H, b)

b = head("Card details", "Phone sheet at both snaps, and the desktop modal. Astral Titan (flavour name of Primeval Titan) and Mana Crypt.")
b += h2("Phone 390")
b += row(f("base-det-390", "Today", "", show=390), f("det-390", "R1, first snap", "Seen before All details.", "B1", show=390), f("detfull-390", "R1, All details", "", "B1", show=390), gap=32)
b += row(f("base-detfull-390", "Today, All details", "", show=390), f("crypt-390", "R1, Mana Crypt", "No printed name, same line.", "B1", show=390), gap=32)
b += h2("Desktop 1300")
for k, l, c, t in [("base-det-1300", "Today", "", None), ("det-1300", "R1", "", "B1"), ("crypt-1300", "R1, Mana Crypt", "", "B1")]:
    b += f(k, l, c, t, show=1300)
DET_H = 5300
DET = page("Card details", 1450, DET_H, b)

b = head("Collection", "Cards tab, rows and tiles.")
b += h2("Phone 390")
b += row(f("base-rows-390", "Today, rows", "", show=390), f("rows-390", "R1, rows", "", "B3 B4", show=390), f("grid-390", "R1, tiles", "", "B3", show=390), gap=32)
b += h2("Desktop 1300")
for k, l, c, t in [("base-grid-1300", "Today, tiles", "", None), ("grid-1300", "R1, tiles", "", "B3 B4"), ("rows-1300", "R1, rows", "", "B3 B4")]:
    b += f(k, l, c, t, show=1300)
COL_H = 5000
COL = page("Collection", 1450, COL_H, b)


# ---------- R2 (2026-12-18): the mark everywhere ----------
def g(key, label, cap, t=None, show=None):
    k = "b2-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
CALLS2 = [
 ("C1", "<b>One mark, one rule, everywhere a card you have or see is listed.</b> The same <code>NotLegalMark</code> (the deck notices' red <b>!</b>, hover <i>Not legal in Commander</i>) sits right after the card's name, ahead of the bracket marks, and never folds into +N."),
 ("C2", "<b>Deck rows and tiles</b> (Your deck, Maybeboard, Proposed cuts, a friend's deck, the public deck link) draw it on the banned card itself, so the header's <i>Not legal</i> tag now points at a card you can see. The deck's mark key adds <i>! not legal in Commander</i> while one is shown."),
 ("C3", "<b>Wishlist and set pages</b> draw it after the name. On a set page a missing card is dimmed, but the ! stays at full strength: it is a fact about the card, not a state of your copy."),
 ("C4", "<b>A friend's Spares</b> draw it first in the tile's chip row, before For {deck} and the price. You can still ask for the card or trade for it; the mark just says it won't go in a deck. Friend Wishlist, the trade picker and the trade box use the same tile and get it for free."),
 ("C5", "<b>Card details is the one place it says the words</b> (R1, B1). Everywhere else it is the mark, with the words on hover and in the key."),
 ("C6", "<b>Suggestions never show it</b>, because they only ever offer legal cards: Suggested changes, Consider, quick-add search, Help me choose, the commanders pages and precon upgrades already filter on <code>commander_legal</code>. Nothing changes there."),
]
INV = [
 ("Card details (modal + sheet)", "Words under type line", "R1"),
 ("Collection rows + tiles", "! after name, key entry", "R1"),
 ("Your deck rows + tiles", "! after name, key entry", "R2"),
 ("Maybeboard, Proposed cuts", "Same rows", "R2"),
 ("Friend's deck, public deck link", "Same rows (read-only)", "R2"),
 ("Wishlist (yours)", "! after name", "R2"),
 ("Set pages", "! after name, full strength on dimmed cells", "R2"),
 ("Friend Spares, friend Wishlist", "! first in chip row", "R2"),
 ("Trade picker, trade box", "Same tile as Spares", "R2"),
 ("Shopping rows, cart lines", "! after name", "R2"),
 ("Versions changes rows, proxies list", "! after name", "R2"),
 ("Import, upload and scan review lines", "! after name", "R2"),
 ("Notices sheet rows", "Already say it in words, unchanged", "none"),
 ("Suggested changes, Consider, quick-add, Help me choose, commanders, precons", "Never shows: legal cards only", "none"),
]
def inv_table():
    tr = "".join(f'<tr><td style="padding:8px 12px;border-top:1px solid #262A35;color:#E6E8F0">{a}</td><td style="padding:8px 12px;border-top:1px solid #262A35;color:#C9CDDA">{b_}</td><td style="padding:8px 12px;border-top:1px solid #262A35;font:600 12px \'IBM Plex Mono\',monospace;color:#959AAD">{c}</td></tr>' for a, b_, c in INV)
    return f'<table style="border-collapse:collapse;font-size:14px;line-height:1.5;width:100%"><tr><th style="text-align:left;padding:6px 12px;font:600 12px \'IBM Plex Mono\',monospace;color:#959AAD">SURFACE</th><th style="text-align:left;padding:6px 12px;font:600 12px \'IBM Plex Mono\',monospace;color:#959AAD">WHAT IT DRAWS</th><th style="text-align:left;padding:6px 12px;font:600 12px \'IBM Plex Mono\',monospace;color:#959AAD">ROUND</th></tr>{tr}</table>'
b = head("The ! everywhere, R2",
  "Hugh: deck rows and tiles get the ! (Q1), add it to Wishlist, Sets and friends' Spares (Q2), and keep the marker consistent across the app. "
  "So R2 is one rule for every list that shows a card, plus an inventory of where it applies. Frames are the real pages from current main (5dc7ad04) with <i>proposal.diff</i> on top. "
  "Drawn: deck rows and tiles, Wishlist, a set page, a friend's Spares. The other rows in the inventory reuse one of those components.")
b += row(panel("The rule", calls(CALLS2)), panel("Where it applies", inv_table(), w=640), gap=32)
b += h2("Up close", "Desktop 1300.")
b += row(g("drows-close", "Deck rows", "Astral Titan's row and the key's new entry beside $ to buy.", "C2", show=585), g("sp-close", "Friend Spares", "First in the chip row.", "C4", show=585), gap=40)
b += row(g("set-close", "Set page, missing card", "Mana Crypt is dimmed as missing; the ! is not.", "C3", show=676), gap=40)
R2_H = 1950
R2 = page("The ! everywhere, R2", 1600, R2_H, b)

b = head("Decks", "Your deck, list and card views, Astral Titan and Mana Crypt in the deck.")
b += h2("Phone 390")
b += row(g("base-drows-390", "Today, list", "", show=390), g("drows-390", "R2, list", "", "C2", show=390), g("base-dtiles-390", "Today, cards", "", show=390), g("dtiles-390", "R2, cards", "", "C2", show=390), gap=32)
b += h2("Desktop 1300")
for k, l, t in [("base-drows-1300", "Today, list", None), ("drows-1300", "R2, list", "C2"), ("base-dtiles-1300", "Today, cards", None), ("dtiles-1300", "R2, cards", "C2")]:
    b += g(k, l, "", t, show=1300)
DECK_H = 6100
DECK = page("Decks", 1450, DECK_H, b)

b = head("Wishlist, Sets, friend Spares", "Mana Crypt and Primeval Titan (Astral Titan) in each list.")
b += h2("Phone 390")
b += row(g("base-wl-390", "Today, Wishlist", "", show=390), g("wl-390", "R2, Wishlist", "", "C3", show=390), g("base-set-390", "Today, set page", "", show=390), g("set-390", "R2, set page", "", "C3", show=390), gap=32)
b += row(g("base-sp-390", "Today, Colin's Spares", "", show=390), g("sp-390", "R2, Colin's Spares", "", "C4", show=390), gap=32)
b += h2("Desktop 1300")
for k, l, t in [("base-wl-1300", "Today, Wishlist", None), ("wl-1300", "R2, Wishlist", "C3"), ("base-set-1300", "Today, set page", None), ("set-1300", "R2, set page", "C3"), ("base-sp-1300", "Today, Colin's Spares", None), ("sp-1300", "R2, Colin's Spares", "C4")]:
    b += g(k, l, "", t, show=1300)
LISTS_H = 11350
LISTS = page("Wishlist, Sets, friend Spares", 1450, LISTS_H, b)

# ---------- R3 (2026-12-18, after launch): Collection key order ----------
def k(key, label, cap, t=None, show=None):
    kk = "k3-" + key; w, h = SZ[kk]; return fig(kk, w, h, label, cap, show_w=show or w, t=t)
CALLS3 = [
 ("K1", "<b>The ! entry moves to the end of the Collection key.</b> The key had nine entries, and the phone's 3-column grid set them as three whole rows: the four bracket facts plus combo and foil, then the three availability states. Putting <i>not legal in Commander</i> first moved every entry one cell along, so the availability states split across two rows and nothing lined up. Last, the nine stay where they were and the tenth starts a row of its own."),
 ("K2", "<b>The deck key does the same.</b> Its entries only show when a card in view draws them, so there's no fixed grid to keep, but both keys should list things in the same order. The entry now comes after the facts and combo there too."),
 ("K3", "<b>Nothing else moves.</b> A row or tile still draws the ! first after the name, ahead of the bracket marks: a key can list things in its own order. Desktop and tablet keys wrap in one or two lines, and the entry simply ends the line."),
]
b = head("Collection key order, R3",
  "Hugh, after launch: the ! entry is first in the Collection key, pushing it past nine markers and throwing off the alignment, so it should go last. "
  "Frames are the real Collection page from current main (788ca09f), shown before and after the change; the only change is the key's entry order.")
b += row(panel("The calls", calls(CALLS3)), gap=32)
b += h2("Phone 390, the key up close", "Shipped on the left, R3 on the right.")
b += row(k("base-key-390", "Shipped", "Not legal is first, so every entry moves a cell along and Wanted by a draft starts a row.", show=390), k("prop-key-390", "R3", "Three whole rows as before, then not legal on its own.", "K1", show=390), gap=40)
b += h2("Phone 390, Cards tab")
b += row(k("base-grid-390", "Shipped", "", show=390), k("prop-grid-390", "R3", "", "K1", show=390), gap=40)
b += h2("Desktop 1300, the key line")
b += k("base-key-1300", "Shipped", "", show=1300)
b += k("prop-key-1300", "R3", "The entry ends the line.", "K1 K3", show=1300)
b += h2("Tablet 768, rows")
b += row(k("base-rows-768", "Shipped", "", show=640), k("prop-rows-768", "R3", "The second line ends with it.", "K1", show=640), gap=40)
R3_H = 3500
R3 = page("Collection key order, R3", 1600, R3_H, b)

files = {"Key.dc.html": (R3, "R3: Collection key order", 1600, R3_H), **{"Main.dc.html": (MAIN, "The calls", 1600, MAIN_H), "Details.dc.html": (DET, "Card details", 1450, DET_H), "Collection.dc.html": (COL, "Collection", 1450, COL_H), "R2.dc.html": (R2, "R2: the ! everywhere", 1600, R2_H), "Decks.dc.html": (DECK, "R2: Decks", 1450, DECK_H), "Lists.dc.html": (LISTS, "R2: Wishlist, Sets, Spares", 1450, LISTS_H)}}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-18T13:00:00Z"}, "title": "Banned cards in card details", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
