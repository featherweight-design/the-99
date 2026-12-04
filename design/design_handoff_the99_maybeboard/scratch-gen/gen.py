# Maybeboard R2 (2026-12-04): writes the canvas boards (/_blob urls) or the repo copy (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html
mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js" if mode == "canvas" else "../support.js"
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Cinzel:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#D98A45"
def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="{SUPPORT}"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0F0D0B;font-family:'IBM Plex Sans',sans-serif;color:#EDE6DC;display:flex;flex-direction:column;gap:32px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def head(t, sub):
    return f'''<div style="display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0;font:700 34px 'Cinzel',serif;color:#EDE6DC">{t}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B9AFA2;max-width:1200px">{sub}</p>
</div>'''
def tag(t, today=False):
    c = "#8C8377" if today else A
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.1em;color:{c};border:1px solid {c};border-radius:4px;padding:2px 6px">{t}</span>'
def fig(key, w, h, label, cap, show_w=None, t="PROPOSED"):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{sw}px;flex:none">
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #2E2923">
<figcaption style="display:flex;flex-direction:column;gap:6px">
<p style="margin:0;display:flex;gap:10px;align-items:center;font:600 15px 'IBM Plex Sans',sans-serif;color:#EDE6DC">{tag(t)}{label}</p>
<p style="margin:0;font-size:13px;line-height:1.55;color:#A39A8E">{cap}</p>
</figcaption>
</figure>'''
def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"
def para(t, c="#C9C0B4", size=15):
    return f'<p style="margin:0;font-size:{size}px;line-height:1.6;color:{c}">{t}</p>'
def call(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0F0D0B;background:{A};border-radius:6px;padding:3px 7px;min-width:22px;text-align:center">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#D6CEC3">{t}</p>
</div>'''
def panel(title, inner, w):
    return f'''<section style="width:{w}px;box-sizing:border-box;flex:none;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #2E2923;border-radius:14px;background:#17140F">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#EDE6DC">{title}</h2>
{inner}
</section>'''
COPY = [
 ("box.label", "Maybeboard", "Box band (R2: renamed)"),
 ("box.note", "not in the 99 · not counted", "Band note (desktop right, phone sub-line)"),
 ("box.empty", "None yet. Send a card here from search, card details or Tuning.", "Empty box"),
 ("row.add / addShort", "Add to deck · Add (phone)", "Row press; aria: Add {card} to the deck"),
 ("row.removeAria", "Remove {card} from the Maybeboard", "Row ✕ (aria only)"),
 ("send", "Send to Maybeboard", "Proposed cuts rows, Suggested changes lines"),
 ("sentTag", "Sent", "Answered row tag / line toggle place; aria: Sent to Maybeboard"),
 ("line.sentAdd", "On the Maybeboard, not in the deck.", "Sent addition line, beside Undo"),
 ("line.sentCut", "Left the deck for the Maybeboard.", "Sent cut line, beside Undo"),
 ("toast.added", "{card} is in your deck · Off the Maybeboard.", "Add to deck receipt"),
 ("toast.removed", "Removed {card} · From the Maybeboard.", "✕ receipt"),
 ("toast.movedOut", "{card} left the deck · It’s on the Maybeboard.", "Sent from Proposed cuts or a Suggested changes cut"),
 ("toast.parked", "{card} is on the Maybeboard · Not in the deck.", "Sent from a Suggested changes addition"),
 ("toast.undo", "Undo · Undoing… · {card} is back", "Every receipt"),
]
def copy_table():
    rows = "".join(f'<tr><td style="padding:7px 12px 7px 0;font:500 12px \'IBM Plex Mono\',monospace;color:#A39A8E;vertical-align:top;white-space:nowrap">{html.escape(k)}</td><td style="padding:7px 12px;font-size:13.5px;color:#EDE6DC;vertical-align:top">{html.escape(s)}</td><td style="padding:7px 0 7px 12px;font-size:12.5px;color:#A39A8E;vertical-align:top">{html.escape(w)}</td></tr>' for k, s, w in COPY)
    return f'<table style="border-collapse:collapse;width:100%"><thead><tr><th style="text-align:left;font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.08em;color:#8C8377;padding-bottom:6px">KEY</th><th style="text-align:left;font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.08em;color:#8C8377;padding:0 12px 6px">STRING (DRAFT)</th><th style="text-align:left;font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.08em;color:#8C8377;padding:0 0 6px 12px">WHERE</th></tr></thead><tbody>{rows}</tbody></table>'
files = {}
calls = panel("Calls", "\n".join([
 call("C1", "<b>Where it lives.</b> A box at the foot of Your deck › All, after every type or role group and after Tokens. It is drawn as the Tokens box is (the deck box band, the fold, a note that says once it is not the deck), since Tokens is the shipped “here, but not the 99” pattern. Same place on phone and desktop. Not in Shopping, Stats or Notes."),
 call("C2", "<b>Outside the 99.</b> Nothing in the box moves the deck’s count, Analysis, the bracket, Shopping or the buy list. The ownership dot is a fact about your collection, never a claim on a copy."),
 call("C3", "<b>Fold.</b> The band folds the box, remembered per browser like Tokens (one choice for every deck). Open by default. The count stays on the folded band."),
 call("C4", "<b>Row.</b> The one-line card row (34 px): dot, name (opens card details), cost pips, then <b>Add to deck</b> (reads <b>Add</b> on a phone, where the row is a tight one) and the ✕ in the ✕’s own column (Remove). In Card view the box follows the deck: see C10."),
 call("C5", "<b>Empty (R2b).</b> The box stays, with one line that says where cards come from, in the cart’s small empty block: a dashed edge and a glyph. The glyph is the list’s own mark (the one its Send press carries), on a soft accent plate."),
 call("C6", "<b>At the 99 limit (R2).</b> Nothing extra. Add stays live, as a quick add does on a full deck, and the box reads exactly as it does under 99. The deck’s count and the deck state at the top already say 100 of 99, so the box has no line about it and the receipt no overage wording."),
 call("C7", "<b>Proposed cuts.</b> A third answer on the row’s foot, a quiet dashed press under the evidence so Cut and Keep keep their place. Sent, the card leaves the 99 for the list and the row answers <b>Sent</b> with Undo, as a cut row answers <b>Cut</b>."),
 call("C8", "<b>Suggested changes.</b> The same press on every line, both sides. An addition goes to the list and never to the deck. A cut leaves the 99 now. A sent line reads <b>Sent</b> in the Pick’s place, with its own Undo, and counts toward neither the picks nor Apply."),
 call("C9", "<b>Undo.</b> Every move (Add to deck, ✕, the three sends) shows the shared deck receipt (ToastFrame in the deck stack): title, one line, Undo reversing the whole move. Five receipts, one pattern."),
 call("C10", "<b>Card view (R2).</b> The box follows the deck’s List / Card switch, as Tokens does. In Card view each maybe is the deck’s own tile in the deck’s own grid: art, the dot and the name on the caption, the ✕ in the caption’s column (shown on hover on desktop, always on a phone, as a deck tile’s), and <b>Add to deck</b> across the tile’s foot, where a token tile carries its Shopping press."),
 call("C11", "<b>From the search bar (R3).</b> Each quick-add result gets a Maybeboard cell between the name and Add: a ghost square with the list’s mark (44 px on a phone, 36 from md), a press of its own so it never adds. Sent, the mark lights on an accent plate and the result stays open, so you can send several from one search; the receipt says it is on the Maybeboard, not in the deck. Add on that row still adds, which moves it off. A card already in the deck has no cell (its place stays, so Add keeps one column). On the keyboard the cell sits between details and Add (← →)."),
]), 760)
qs = panel("Open questions (recommendation first)", "\n".join([
 call("Q1", "Card details is still an entry point in your rulings that is not drawn (the search bar is now C11). <b>Rec:</b> the same mark and words in card details’ action row, as Send to Maybeboard."),
 call("Q2", "Proposed cuts’ lead counts a sent card as a cut (“One cut, zero kept”). <b>Rec:</b> count sends apart: “One sent to Maybeboard.”"),
 call("Q3", "A Suggested changes cut sent before Apply changes the deck under the run, so the bar’s “deck stays at 99” reads 98. <b>Rec:</b> the bar reads the live count, as it does after any edit."),
]), 760)
copyp = panel("Copy for /copy-review (US English, no em dashes)", copy_table(), 1560)
main = head("Maybeboard · R2", "R2 (Hugh’s notes): renamed Maybeboard; the over-99 line and the toast’s overage wording are gone (C6); Card view drawn (C10, Card view board). A per-deck parking spot for cards you are considering. Every frame is the shipped deck page and Tuning tools with the proposal built in (proposal.diff), on a fixture deck (Prime Time, Zimone). Draft tags mark proposed frames.") + \
  '<div style="display:flex;gap:40px;align-items:flex-start">' + \
  fig("LIST-phone", 780, 1688, "Phone · the box at the foot of Your deck", "Four cards, open. Add on the left of the ✕; the note sits under the title.", 390) + \
  '<div style="display:flex;flex-direction:column;gap:24px">' + calls + qs + "</div></div>" + \
  fig("LIST-desk", 1950, 1290, "Desktop · the same box", "Two columns, as the groups above it. The note sits at the band’s right.", 1560) + copyp
files["Main.dc.html"] = (page("Maybeboard", 1680, 3600, main), 1680, 3600, "Main · calls, questions, copy")
PH = lambda k, l, c: fig(k, 780, 1688, l, c, 390)
deckp = head("Deck page · phone", "390 × 844, scrolled to the foot of Your deck › All. The quick-add bar and tab bar stay pinned below.") + row(
  PH("LIST-phone", "Four cards", "Rows: dot, name, pips, Add, ✕."),
  PH("EMPTY-phone", "Empty", "The list’s mark on an accent plate, one line, dashed edge."),
  PH("FOLD-phone", "Folded", "The band alone, count kept."),
  PH("LIMIT-phone", "Deck at 99", "Reads as it does under 99. Add stays live."),
  PH("LIMITADD-phone", "Added at 99", "The deck’s own count says 100 of 99 at the top; the receipt is the plain one."))
files["Deck-Phone.dc.html"] = (page("Deck page · phone", 2280, 1200, deckp), 2280, 1200, "Deck page · phone")
DK = lambda k, l, c: fig(k, 1950, 1290, l, c, 975)
deckd = head("Deck page · desktop", "1300 × 860, scrolled to the foot of Your deck › All.") + row(
  DK("LIST-desk", "Four cards", "Two columns, Add to deck and the ✕ in the ✕’s column."),
  DK("EMPTY-desk", "Empty", "Same block, one line."),
  DK("FOLD-desk", "Folded", "The band alone."),
  DK("LIMIT-desk", "Deck at 99", "No line; the box is unchanged."),
  DK("LIMITADD-desk", "Added at 99", "The top of the page says 100 of 99; plain receipt."))
files["Deck-Desktop.dc.html"] = (page("Deck page · desktop", 2140, 2500, deckd), 2140, 2500, "Deck page · desktop")
moves = head("Moves from the list · receipts", "Add to deck and ✕ (Remove). The shared deck receipt, bottom left on desktop and above the quick-add bar on a phone. Undo reverses the whole move.") + row(
  PH("ADDED-phone", "Add to deck", "The row leaves the list and the card joins its group in the 99."),
  PH("REMOVED-phone", "Remove (✕)", "Gone from the list; the deck is untouched."),
  DK("ADDED-desk", "Add to deck · desktop", ""),
  DK("REMOVED-desk", "Remove · desktop", ""))
files["Moves.dc.html"] = (page("Moves from the list", 2140, 1950, moves), 2140, 1950, "Moves · Add to deck and Remove receipts")
tunp = head("Tuning · phone", "Proposed cuts (deck 3 over) and Suggested changes v2 results, 390 × 844.") + row(
  PH("CUT-phone", "Proposed cuts", "Send sits under the evidence; Cut and Keep keep their place."),
  PH("CUTS-phone", "Proposed cuts · sent", "Sent row with Undo, as Cut’s; receipt."),
  PH("SC-phone", "Suggested changes", "Send on every line."),
  PH("SCA-phone", "Addition sent", "Sent in the Pick’s place; never in the deck."),
  PH("SCC-phone", "Cut sent", "Struck name; it left the 99 for the list."))
files["Tuning-Phone.dc.html"] = (page("Tuning · phone", 2280, 1200, tunp), 2280, 1200, "Tuning · phone")
TD = lambda k, l, c: fig(k, 1950, 1500, l, c, 975)
tund = head("Tuning · desktop", "1300 × 1000.") + row(
  TD("CUT-desk", "Proposed cuts", "Third answer on the row’s foot."),
  TD("CUTS-desk", "Proposed cuts · sent", "Sent row and receipt."),
  TD("SC-desk", "Suggested changes", "Both sides offer Send."),
  TD("SCA-desk", "Addition sent", "Sent, with its own Undo; receipt."),
  TD("SCC-desk", "Cut sent", "It left the 99 now; the picks are untouched."))
files["Tuning-Desktop.dc.html"] = (page("Tuning · desktop", 2140, 2800, tund), 2140, 2800, "Tuning · desktop")
TP = lambda k, l, c: fig(k, 780, 1920, l, c, 390)
TK = lambda k, l, c: fig(k, 1950, 1410, l, c, 975)
cardv = head("Card view · deck page", "The deck’s Card view (stored per browser), shown grouped by role. Phone 390 × 960 scrolled to the box; desktop 1300 × 940 scrolled to the last group.") + row(
  TP("TILE-phone", "Phone · four maybes", "Two across, as the deck’s tiles. ✕ in the caption column, Add to deck on the foot."),
  TP("TILEADD-phone", "Phone · Add to deck", "Tam leaves the box; plain receipt with Undo.")) + row(
  TK("TILE-desk", "Desktop · after the last group", "The deck’s grid declaration; the ✕ shows on hover, as a deck tile’s."),
  TK("TILEADD-desk", "Desktop · Add to deck", "Tam joins Threats & synergy; the box reads 3."))
srch = head("From the search bar · deck page", "The quick-add bar at the foot of the deck page, results open for “the” (Owned only off). Phone 390 × 844, desktop 1300 × 860.") + row(
  PH("QA-phone", "Phone · results", "The mark’s cell between the name and Add on every result."),
  PH("QASENT-phone", "Phone · sent", "Tam’s cell lit; results stay open; receipt with Undo."),
  DK("QA-desk", "Desktop · results", "Same cell, 36 px, before Add."),
  DK("QASENT-desk", "Desktop · sent", "Lit cell; the Maybeboard reads 1."))
files["Search.dc.html"] = (page("From the search bar", 2950, 1150, srch), 2950, 1150, "From the search bar (R3)")
files["Card-View.dc.html"] = (page("Card view", 2140, 2400, cardv), 2140, 2400, "Card view · deck tiles (R2)")
os.makedirs(out, exist_ok=True)
for name, (h, w, hh, t) in files.items():
    open(os.path.join(out, name), "w").write(h)
order = ["Main.dc.html", "Deck-Phone.dc.html", "Deck-Desktop.dc.html", "Moves.dc.html", "Tuning-Phone.dc.html", "Tuning-Desktop.dc.html", "Card-View.dc.html", "Search.dc.html"]
pos = {"Main.dc.html": (0, 0), "Deck-Phone.dc.html": (1800, 0), "Deck-Desktop.dc.html": (1800, 1320), "Moves.dc.html": (4200, 0), "Tuning-Phone.dc.html": (4200, 2070), "Tuning-Desktop.dc.html": (6560, 0), "Card-View.dc.html": (1800, 3940), "Search.dc.html": (4200, 3400)}
boards = {n: {"x": pos[n][0], "y": pos[n][1], "w": files[n][1], "h": files[n][2], "title": files[n][3]} for n in order}
json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T16:30:00Z"}, "title": "Maybeboard · R3", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", len(files))
