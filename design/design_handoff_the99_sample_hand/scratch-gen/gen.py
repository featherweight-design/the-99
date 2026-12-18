# Sample hand with land odds R1 (2026-12-17). python3 gen.py <outdir>
import json, os, sys
out = sys.argv[1]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
SUPPORT = "./support.js"
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
ROOT = "/mnt/project-files/sample-hand"
BLOB = json.load(open(ROOT + "/blobs.json"))
SZ = {k: tuple(v) for k, v in json.load(open(ROOT + "/art/sizes.json")).items()}
def src(k): return BLOB[k]
def f(key, label, cap, t=None, show=None):
    k = key if key[:3] in ("h2-", "h3-", "h4-") else "h1-" + key; w, h = SZ[k]; return fig(k, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
def est(items, show):  # height of a row of figs
    return max(round(SZ["h1-" + k][1] * show / SZ["h1-" + k][0]) for k in items) + 90

CALLS = [
 ("H1", "<b>Where: the first box on Your deck › Stats, full width over the two columns.</b> A hand is a read of the deck, like the curve, and Stats is already where the deck is read rather than edited. The All · Shopping · Stats · Notes switch keeps its four segments."),
 ("H2", "<b>A hand is dealt when Stats opens,</b> from the list as the page holds it (unsaved draft changes included). The commander stays in the command zone and the Maybeboard is left out. Pressing a card opens the shipped card details, paging through the hand."),
 ("H3", "<b>Whole cards, 7 across on desktop, 4 + 3 on a phone.</b> Under them one mono line of facts: <i>3 lands · 4 spells</i>. No keep or mulligan verdict, the same rule as Mana Balance's evidence."),
 ("H4", "<b>Three presses: New hand, Mulligan, Draw.</b> Hairline pills (32px desktop, equal thirds at 44px on a phone). All Instant and in the browser: nothing is saved and nothing reaches the server."),
 ("H5", "<b>Mulligan is Commander's London mulligan, the first one free.</b> The first deals a new 7 (<i>free mulligan</i>). From the second: a new 7, then <i>Choose 1 card to put on the bottom.</i> A press marks a card BOTTOM, and <i>Put on the bottom</i> stays dimmed until the right number is marked. The band counts the cards you keep (6 cards)."),
 ("H6", "<b>Draw adds the next card under DRAWS, labelled Turn 1, Turn 2…</b> In a multiplayer game nobody skips the first draw. New hand or Mulligan clears the draws; Draw dims when the library is empty."),
 ("H7", "<b>Land odds: four rows in the Jobs card's row pattern</b> (label, a bar in the land colour, a mono percent): 2 to 4 lands in your 7; the same with the free mulligan; 3 lands by turn 3 (10 cards seen); 4 lands by turn 4 (11). Exact odds from the deck's own land count. They describe the deck, so they don't move with the hand; the foot says what they're counted from."),
 ("H8", "<b>Under 7 cards</b> the box is its band and one line: <i>A hand needs 7 cards. This deck has 5 besides the commander.</i>"),
 ("H9", "<b>No data work:</b> no table, no migration, no server read. A land is a card whose front face is a Land, the same test as the curve's Land chip."),
]
QS = [
 ("Q1", "<b>Lands on the back of a card</b> (Sink Into Stupor, the Zendikar Rising spell lands) count as spells here, as they do on the curve. <b>My recommendation:</b> keep that for R1 and revisit with the MDFC fix in #3899, since that issue decides how the app reads back faces everywhere."),
 ("Q2", "<b>Should the hand be remembered between visits?</b> <b>My recommendation:</b> no. A fresh hand each time is the point of a sample, and saving one would need a table for little use."),
 ("Q3", "<b>Phone card size.</b> At 390 the cards are 78px wide, so names read but rules text doesn't; a press opens the full card. <b>My recommendation:</b> keep 4 + 3 rather than a sideways scroll, so the whole hand is seen at once."),
]

b = head("Sample hand with land odds, R1",
  "Draw a sample opening hand from a deck, mulligan it, draw a few turns, and see how often the deck finds its lands. "
  "Every frame is the real deck page from current main (92558d45) with <i>proposal.diff</i> on top: live shell, the Zimone deck (39 lands in 99), real card images, phone 390 and desktop 1300.")
b += row(panel("The calls", calls(CALLS)), panel("Open questions", calls(QS), w=480), gap=32)
b += h2("Today and with the hand", "Your deck › Stats.")
b += row(f("base-p-today", "Today, 390", "Stats opens on the curve.", show=390), f("p-rest", "Sample hand, 390", "Dealt on open.", "H1 H2 H3", show=390),
         f("base-d-today", "Today, 1300", "", show=620), gap=40)
b += row(f("d-rest", "Sample hand, 1300", "", "H1 H3 H7", show=1300))
MAIN_H = 3060
MAIN = page("Sample hand", 1600, MAIN_H, b)

def states(prefix, show, perrow):
    items = [("rest", "Dealt", "3 lands · 4 spells.", "H2 H3"), ("draws", "Draw three times", "Turn 1, 2 and 3 under DRAWS.", "H6"),
             ("mull1", "Mulligan once", "Free: a new 7.", "H5"), ("mull2", "Mulligan again", "A new 7, choose 1 for the bottom.", "H5"),
             ("pick", "One marked", "BOTTOM, and the press lights.", "H5"), ("kept6", "Put on the bottom", "6 cards, mulligan 2.", "H5"),
             ("few", "Under 7 cards", "", "H8")]
    rows = []; hsum = 0
    for i in range(0, len(items), perrow):
        chunk = items[i:i + perrow]
        rows.append(row(*[f(f"{prefix}-{k}", l, c, t, show=show) for k, l, c, t in chunk], gap=32))
        hsum += est([f"{prefix}-{k}" for k, *_ in chunk], show) + 32
    return "\n".join(rows), hsum

b = head("Phone 390", "Your deck › Stats, scrolled to the box. Each frame is one press after the one before it.")
r, hh = states("p", 390, 3); b += r
PH_H = 3480
PH = page("Phone", 1450, PH_H, b)

b = head("Desktop 1300 and 768", "Same presses. At 768 the hand still runs 7 across.")
r, hh = states("d", 1300, 1); b += r
b += row(f("t-rest", "768", "", "H3", show=768))
DE_H = 8220
DE = page("Desktop", 1450, DE_H, b)


D_CALLS = [
 ("D1", "<b>A Moment on the Stats segment, once.</b> The app's shipped way to point at a tool someone hasn't used: the bubble beside the control, the ring on it, × or a press spends it for good. New id M17 <i>sample-hand</i>, after Mana Balance in the Moments order, so it waits its turn and never shows with another. Copy: <i>Sample hand draws 7 from this deck under Stats: mulligan, draw a few turns, and see the land odds. Free.</i> It shows only on a deck of 7 or more cards, and not while Stats is open."),
 ("D2", "<b>A steady door in Mana Balance, under Lands.</b> The place a player already goes to ask \"do I have enough lands?\". Drawn as a folded Mana Balance section: <i>Sample hand</i>, one mono line from the deck (<i>76% of opening 7s hold 2 to 4 of your 39 lands</i>) and <i>Draw a hand ›</i>. The press opens Your deck › Stats scrolled to the hand, the same way the Ramp and Draw cards already open Stats at the curve."),
 ("D3", "<b>Why not What's new or a tour stop.</b> What's new only carries catalog, Wizards and friend news; there is no app-news kind, and adding one is a bigger call than this tool. A catch-up tour stop would repeat the Moment, which already reaches existing players and new ones."),
]
b = head("R2: how players find it (D1 superseded by R3)", "Hugh's worry: the box is buried in Stats. R3 moves the Moment onto a header button; the Mana Balance door (D2) stays.")
b += panel("The calls", calls(D_CALLS))
b += h2("D1 · the Moment", "Your deck › All, first visit after release.")
b += row(f("h2-p-moment", "Phone 390", "", "D1", show=390), f("h2-d-moment", "Desktop 1300", "", "D1", show=900), gap=40)
b += h2("D2 · the Mana Balance door", "Tuning › Mana Balance, then the press.")
b += row(f("h2-p-mana", "Phone 390", "Under Lands.", "D2", show=390), f("h2-p-landed", "After the press", "Stats, at the hand.", "D2", show=390), gap=40)
b += row(f("h2-d-mana", "Desktop 1300", "", "D2", show=900))
b += row(f("h2-d-landed", "After the press", "", "D2", show=900))
R2_H = 4000
R2 = page("R2: finding it", 1450, R2_H, b)

E_CALLS = [
 ("E1", "<b>A Sample hand button in the deck header, at every width.</b> Where Moxfield and Archidekt put theirs. Desktop: a ghost pill before Export, so Export stays the row's one filled button at its end: <i>Update from a list · Sample hand · Export · ⋯</i>. Phone: Export's look (hairline, 44px, mono), glyph alone under 480px so Update, Sample hand, Export and ⋯ hold one line; the label stays its name for screen readers."),
 ("E2", "<b>The label shows only where the row holds it on one line.</b> The header's text column starts 592px into the band from 1200px wide, so on a 1300 window a worded button would push Export and ⋯ onto a second line. There it's a 32px glyph square (the Moment names it on the first visit); from about a 1360px window it reads <i>Sample hand</i> (1440 below). At 768 the row was already tight before this: <i>Update from a list</i> squeezes into a clipped column today (shipped frame, left). That's an existing bug, separate from this round."),
 ("E3", "<b>The press opens Your deck › Stats at the hand, with a fresh 7.</b> One home for the box (first in Stats, as R1), so there's nothing to keep in step. Pressed with Stats already open it deals again. The page lands with the box's band clear of the pinned tab bar. Instant, no server."),
 ("E4", "<b>The Moment (M17) moves to this button.</b> Same copy, now without the \"under Stats\": <i>Sample hand deals 7 from this deck: mulligan, draw a few turns, and see how often it finds its lands. Free.</i> Once, on a deck of 7 or more cards. The Stats segment goes back to how it ships."),
 ("E5", "<b>Shown on any deck with cards</b>, like Update from a list. Under 7 cards it still opens the box, which says why there's no hand (H8). The glyph is two fanned cards in Export's stroke."),
]
E_QS = [
 ("Q4", "<b>Keep the Mana Balance door (R2 D2)?</b> With the header button it's a second way in, placed where a player is already asking \"enough lands?\". <b>My recommendation:</b> keep it; it costs one folded band."),
]
b = head("R3: a button in the deck header", "Hugh chose the deck header (Moxfield/Archidekt style). Every frame is the live deck page from current main plus proposal.diff.")
b += row(panel("The calls", calls(E_CALLS)), panel("Open question", calls(E_QS), w=480), gap=32)
b += h2("Phone 390", "At rest, the first visit, and after the press.")
b += row(f("h3-p-plain", "At rest", "Update · Sample hand · Export · ⋯, the hand as a glyph.", "E1", show=390), f("h3-p-head", "First visit", "The Moment, once.", "E4", show=390), f("h3-p-press", "After the press", "Stats, at a fresh hand.", "E3", show=390), gap=40)
b += h2("Desktop 1300", "")
b += row(f("h3-d-plain", "At rest, 1300", "The glyph square.", "E1 E2", show=1300))
b += row(f("h3-w-plain", "At rest, 1440", "Worded.", "E1 E2", show=1300))
b += row(f("h3-d-head", "First visit", "", "E4", show=1300))
b += row(f("h3-d-press", "After the press", "", "E3", show=1300))
b += h2("768", "")
b += row(f("h3-base-t-plain", "Today, shipped", "Update from a list already squeezes.", show=600), f("h3-t-plain", "With the button", "Glyph alone.", "E2", show=600), gap=40)
R3_H = 6740
R3 = page("R3: header button", 1450, R3_H, b)

F_CALLS = [
 ("F1", "<b>A new mark: two cards, the back one drawn only where it shows</b> and stopping short of the front card, so no line crosses another. A diamond pip on the front card makes it read as a playing card rather than Copy. Same 2px stroke and --fg-faint as Export's mark; 14px on desktop, 16px on the phone."),
 ("F2", "<b>Desktop says <i>Sample hand</i> wherever the row holds one line.</b> To make room, <i>Update from a list</i> takes its existing short label, <i>Update</i> (the one phones use under 390px), only at widths where the full label would wrap the row. Its accessible name stays \"Update {deck} from a list\"."),
 ("F3", "<b>The glyph square remains only in two narrow bands</b> where even <i>Update · Sample hand</i> would wrap: windows under 1072px, and 1264–1299px (the header's text column jumps from 364px to 592px at a 1200px band). The first-visit Moment names it there."),
 ("F4", "<b>Nothing gets worse at narrow widths.</b> Measured every 4px from 768 to 1600 (deck header with the Zimone deck): main already wraps the row under 1000px; with this change it wraps under 980px, because the short Update label frees room."),
]
TABLE = """<table style='width:100%;border-collapse:collapse;font:13px/1.5 var(--mono, monospace);color:#e8e1d6'>
<tr style='color:#a89f91;text-align:left'><th style='padding:6px 10px'>Window</th><th style='padding:6px 10px'>Update</th><th style='padding:6px 10px'>Sample hand</th><th style='padding:6px 10px'>Row</th><th style='padding:6px 10px'>Main today</th></tr>
<tr><td style='padding:6px 10px'>768–979</td><td style='padding:6px 10px'>Update</td><td style='padding:6px 10px'>glyph</td><td style='padding:6px 10px'>two lines</td><td style='padding:6px 10px'>two lines (to 999)</td></tr>
<tr><td style='padding:6px 10px'>980–1071</td><td style='padding:6px 10px'>Update</td><td style='padding:6px 10px'>glyph</td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line from 1000</td></tr>
<tr><td style='padding:6px 10px'>1072–1135</td><td style='padding:6px 10px'>Update</td><td style='padding:6px 10px'><b>Sample hand</b></td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line</td></tr>
<tr><td style='padding:6px 10px'>1136–1263</td><td style='padding:6px 10px'>Update from a list</td><td style='padding:6px 10px'><b>Sample hand</b></td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line</td></tr>
<tr><td style='padding:6px 10px'>1264–1299</td><td style='padding:6px 10px'>Update</td><td style='padding:6px 10px'>glyph</td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line</td></tr>
<tr><td style='padding:6px 10px'>1300–1363</td><td style='padding:6px 10px'>Update</td><td style='padding:6px 10px'><b>Sample hand</b></td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line</td></tr>
<tr><td style='padding:6px 10px'>1364 and up</td><td style='padding:6px 10px'>Update from a list</td><td style='padding:6px 10px'><b>Sample hand</b></td><td style='padding:6px 10px'>one line</td><td style='padding:6px 10px'>one line</td></tr>
</table>"""
b = head("R4: the icon, and words on desktop", "Hugh: the icon's lines overlap; the desktop button should say what it is, measured so narrower windows don't suffer. Replaces R3's E1 and E2; E3 to E5 stand.")
b += panel("The calls", calls(F_CALLS))
b += h2("The mark", "200px, then 28, 16 and 14px on the page ground.")
b += row(f("h4-icon", "Two cards, no crossings", "", "F1", show=800))
b += h2("Measured, every 4px", "Deck header, rig at current main plus proposal.diff.")
b += panel("What the header row shows", TABLE)
b += h2("The header row at five widths", "Cropped to the header's right side.")
b += row(f("h4-hd-base1300", "Main today, 1300", "", show=640), f("h4-hd-x1300", "1300", "Update · Sample hand", "F2", show=640), gap=40)
b += row(f("h4-hd-x1024", "1024", "Update · glyph", "F3", show=640), f("h4-hd-x1100", "1100", "Update · Sample hand", "F2", show=640), gap=40)
b += row(f("h4-hd-x1264", "1264", "Update · glyph", "F3", show=640), f("h4-hd-w", "1440", "Update from a list · Sample hand", "F2", show=640), gap=40)
b += h2("First visit, with the new mark", "")
b += row(f("h4-p-plain", "Phone 390, at rest", "", "F1", show=390), f("h4-p-head", "Phone 390, first visit", "", "F1", show=390), gap=40)
b += row(f("h4-hd-dhead", "1300, first visit", "The Moment on the worded button.", "F2", show=700))
R4_H = 4030
R4 = page("R4: icon + words", 1450, R4_H, b)

files = {"R4.dc.html": (R4, "R4: icon + words", 1450, R4_H), "R3.dc.html": (R3, "R3: header button", 1450, R3_H), "R2.dc.html": (R2, "R2: finding it", 1450, R2_H), "Main.dc.html": (MAIN, "The calls", 1600, MAIN_H), "Phone.dc.html": (PH, "Phone", 1450, PH_H), "Desktop.dc.html": (DE, "Desktop", 1450, DE_H)}
os.makedirs(out, exist_ok=True)
x = 0; boards = {}
for k, (html, t, w, h) in files.items():
    open(os.path.join(out, k), "w").write(html)
    boards[k] = {"x": x, "y": 0, "w": w, "h": h, "title": t}; x += w + 80
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-17T15:20:00Z"}, "title": "Sample hand with land odds", "launch": {"view": "canvas"}, "pages": [],
       "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"))
print({k: v["h"] for k, v in boards.items()})
