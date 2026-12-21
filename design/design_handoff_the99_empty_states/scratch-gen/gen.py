# Empty states with a graphic R1 (2026-12-20). python3 gen.py <project dir>
import json, os, sys
out = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"; mode = "canvas"; exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
BLOB = json.load(open(os.path.join(HERE, "blobs.json")))
def src(k): return BLOB[k]
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "../art/sizes.json"))).items()}
def f(k, label, cap, t=None, show=None):
    w, h = SZ["es-" + k]; return fig("es-" + k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("S1", "<b>A Shopping mark</b>, drawn for this tab: a card with a price tag tied to its corner, the tag carrying a check. Same family and construction as the Notes mark (back piece raised and outlined, front piece accent-tinted with an accent stroke), tokens only, so it follows every theme. 64px on the phone, 100px from md, as Notes."),
 ("S2", "<b>The Notes frame.</b> Phone: mark centred above a Cinzel 20 heading and the body. From md: mark beside the words, the pair centred in an 820px column, as Notes does. Tokens still list under it when a deck has them."),
 ("S3", "<b>Unfilled deck gets a heading and a line.</b> Today it is one faint mono line, <i>No cards to buy.</i> R1: <i>Nothing to buy.</i> + <i>Every card in this deck is already in your collection. Add one you don’t own and it shows up here with its price.</i> (DRAFT)"),
 ("S4", "<b>Filled deck keeps its words</b> (<i>Nothing to buy. Your collection covered it.</i> and the open-slots line); it gains the mark and the frame, and the heading steps from a p to an h2."),
]
QS = [
 ("Q1", "<b>The unfilled copy</b> (S3). <b>My recommendation:</b> as drawn; it says what the tab is for, which the old line didn’t."),
 ("Q2", "<b>Draw the audit’s list next</b> (the Audit board), all in one R2 round, reusing the marks named there. <b>My recommendation:</b> yes, the Fix-now rows first; the Keep rows stay text unless you want them too."),
]
b = head("Empty states with a graphic, R1",
  "Your deck › Shopping with nothing to buy, rendered from current main (f0ac418) with the Thranduil fixture, every card owned. <b>Today</b> = main; <b>R1</b> = the change. "
  "The app already draws a mark on most empty states (Notes, Games, Consider, Collection, Decks, Requests, Wishlist, What’s new); Shopping matches them. The rest of the app is on the Audit board.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=460), gap=32)
b += h2("Phone, 390", "A deck you built by hand or with Start the deck unfilled, then one the fill completed.")
b += row(f("base-u-390", "Today, unfilled", "One faint mono line.", show=390), f("prop-u-390", "R1, unfilled", "", "S3", show=390),
         f("base-f-390", "Today, filled", "Heading + line, no mark.", show=390), f("prop-f-390", "R1, filled", "", "S4", show=390), gap=40)
b += h2("Desktop, 1300", "")
b += f("base-u-1300", "Today, unfilled", "", show=1300)
b += f("prop-u-1300", "R1, unfilled", "Mark beside the words, centred in the 820px column.", "S2", show=1300)
b += f("prop-f-1300", "R1, filled", "", "S4", show=1300)
MAIN_H = 2350
MAIN = page("Shopping empty", 1800, MAIN_H, b)

# ---- Audit ----
TH = "padding:10px 12px;text-align:left;font:600 12px 'IBM Plex Mono',monospace;letter-spacing:.04em;color:#959AAD;border-bottom:1px solid #262A35"
TD = "padding:10px 12px;vertical-align:top;font-size:13.5px;line-height:1.55;color:#C9CDDA;border-bottom:1px solid #1C1F28"
def table(rows, widths=(22, 26, 52)):
    h = ["Empty state", "Today", "Proposed graphic"]
    head_ = "".join(f'<th scope="col" style="{TH};width:{w}%">{t}</th>' for t, w in zip(h, widths))
    body = "".join("<tr>" + f'<th scope="row" style="{TD};font-weight:600;color:#E6E8F0;text-align:left">{a}</th><td style="{TD}">{b_}</td><td style="{TD}">{c}</td></tr>' for a, b_, c in rows)
    return f'<table class="t" style="width:100%;border-collapse:separate;border-spacing:0;overflow:clip;border:1px solid #262A35;border-radius:12px;background:#11131A"><thead><tr>{head_}</tr></thead><tbody>{body}</tbody></table>'

FIX = [
 ("Decks › Cart, no deck missing a card", "Heading + line + back link", "<b>The Shopping mark</b>: the same news as an empty Shopping tab."),
 ("Deck › Proxies (Your deck ⋯ › Proxies)", "Heading + line", "Games tab’s 99 card fan (it is a deck’s cards), both branches."),
 ("Deck › Tuning › History, no runs", "Dashed box, two lines", "Three Tuning tool marks fanned (the marks each history row already draws)."),
 ("Precon › Upgrade history, no runs", "Dashed box, two lines", "Same fanned tool marks as Tuning history."),
 ("Help me choose › past runs, none", "Dashed box, two lines", "Same fanned tool marks as Tuning history."),
 ("Deck › Games › Matchups, no opponents", "Dashed box, one line", "Three opponent initials circles (the matchup rows’ own)."),
 ("Decks › Stats › Last played, no games", "Two lines", "The Games tab’s 99 card fan, small."),
 ("Decks › a named shelf with no decks / Unfiled with all filed", "Heading + figure + button", "Two dashed deck-tile ghosts, as Wishlist’s ghost cards."),
 ("Decks › filters match nothing", "Heading + button, no mark (by an old call)", "The diamond rule, as Commanders and Collection filtered states already draw (ZeroState)."),
 ("Collection › Combos, none", "One muted line", "The combo mark (∞) the combo rows draw."),
 ("Collection › History, nothing changed", "Diamond rule (the filtered-state mark)", "The file-up mark from Update collection: history is uploads and edits."),
 ("Collection › Sets, no collectible sets / first run; set page not indexed", "Heading + line", "The card fan (Collection’s own mark)."),
 ("Friends › Friends list, no friends", "Dashed box, two lines", "Two friend faces with a dashed third, as the friend Spares empty fan."),
 ("Friends › Pods, none", "Dashed box, two lines", "Same faces, in a ring."),
 ("Friend › Decks tab, none shared / a shared deck with no cards", "Dashed box, two lines", "Two dashed deck-tile ghosts."),
 ("Friend › Wishlist, empty", "Ghost cards on desktop only", "Show the same ghost cards on the phone, as your own Wishlist does."),
 ("Lore › Card of the week, none out yet", "Box, one line", "A dashed card-art frame (the lore card’s shape)."),
]
KEEP = [
 ("Maybeboard box, empty", "Line inside its box", "Keep: the box head says what it is; a mark would outweigh it."),
 ("By tag, no tags yet", "Mono hint above the list", "Keep: the list is right under it."),
 ("Credits › Receipts, none", "Line in its box", "Keep, or the card fan if you want it."),
 ("What’s new archive, no posts that month", "Bold line + Go to {month}", "Keep: a row in a list with a way out."),
 ("Collection value, no card moved", "Line in its box", "Keep."),
 ("Life tracker sheet, history empty", "Line in the sheet", "Keep: mid-game, nothing extra."),
 ("Search menus, pickers and filter lists (No set matches …)", "One line", "Keep: inside a menu."),
 ("Offline, unsubscribe, 404", "Diamond rule", "Keep: system pages."),
]
HAS = ("Already draw a graphic (no change): Collection empty and Commanders/Discover with no cards (card fan), Decks with no decks (99 fan), Consider (card fan), "
       "Games tab (99 fan), Notes (note slips), Requests and trades (handover mark), friend Spares (card backs + face), Wishlist (ghost cards), What’s new quiet (post plates), "
       "Cart by friend (spare glyph), Decks › Stats brackets (bracket mark), the builder’s swept list (card fan), every filtered state on Commanders and Collection (diamond rule).")
b = head("Audit: every empty state on main", "Swept src/ on main (f0ac418) for every empty, none and nothing state. Text-only states that fill a tab, page or panel get a graphic; lines inside a box or menu stay text. Each proposal reuses a mark the app already draws unless named new.")
b += para(HAS)
b += h2("Fix: text only today (17)", "")
b += table(FIX)
b += h2("Keep as text (8)", "")
b += table(KEEP)
AUD_H = 1500
AUD = page("Audit", 1400, AUD_H, b)

files = {"Main.dc.html": (MAIN, "Shopping, R1", 1800, MAIN_H), "Audit.dc.html": (AUD, "Audit", 1400, AUD_H)}
os.makedirs(out, exist_ok=True); x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html); boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-20T23:55:00Z"}, "title": "Empty states with a graphic", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"))
print("ok")
