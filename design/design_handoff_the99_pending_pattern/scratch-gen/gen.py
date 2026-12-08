# Pending pattern (2026-12-08): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html
mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"
def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:32px">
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
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{t}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1500px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px;white-space:nowrap">{t}</span>'

def fig(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    sw = show or w
    sh = round(h * sw / w)
    lab = (tag(t) if t else "") + f'<p style="margin:0;font:600 14px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p>'
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{lab}</div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1500px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;min-width:30px;text-align:center;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''


def para(t):
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'
boards, order = {}, []
def emit(name, title, w, h, body, x, y):
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}
    order.append(name)

THEMES = [("amonkhet", "Amonkhet"), ("kamigawa", "Kamigawa"), ("ixalan", "Ixalan"), ("phyrexia", "Phyrexia"), ("eldraine", "Eldraine"), ("kaldheim", "Kaldheim")]


def table(headers, rows, widths):
    th = "".join(f'<th style="text-align:left;padding:10px 12px;font:600 12px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD;border-bottom:1px solid #262A35;width:{w}px">{h}</th>' for h, w in zip(headers, widths))
    trs = ""
    for r in rows:
        trs += "<tr>" + "".join(f'<td style="vertical-align:top;padding:10px 12px;font-size:13.5px;line-height:1.55;color:#C9CDDA;border-bottom:1px solid #1C1F29">{c}</td>' for c in r) + "</tr>"
    return f'<table style="border-collapse:collapse;width:100%;table-layout:fixed"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>'

# ---------------- Main: the rule ----------------
main = head("One pending pattern: nothing waiting or unavailable is dimmed",
    "A control that can&#8217;t be pressed is in one of two states, and they never share a look. <b>Waiting</b>: a write on this thing is out, so it keeps the look it had and draws the busy edge, the app&#8217;s one loader. <b>Unavailable</b>: there is nothing to send yet, so it gives up its fill or underline for a dashed outline and muted ink. Neither ever drops below full opacity. The specimen is main&#8217;s own <code>ui/button</code>, <code>ui/checkbox</code> and receipt link with the proposal applied (scratch-gen/proposal.diff).")
main += row(panel("The rule (K1&#8211;K8)", "".join([
    rule("K1", "<b>Waiting keeps its look and draws the edge.</b> A pressed control keeps its pressed look (an open wash, a held hover ground). A control held by a press elsewhere on the same thing keeps its rest look, minus hover and press washes. Full opacity, plus the busy edge along its foot (under the words on a text press)."),
    rule("K2", "<b>Everything stays legible.</b> Label, figure, icon and ink unchanged; the control never changes width. No <i>Adding&#8230;</i>, <i>Checking decks&#8230;</i> or <i>Undoing&#8230;</i> swaps: those words become what a screen reader hears."),
    rule("K3", "<b>Only the edge moves.</b> Its 40% segment sweeps after the shared 120&#8239;ms beat. Reduced motion: a still full-width strip. No opacity transition, no layout shift."),
    rule("K4", "<b>It can&#8217;t be pressed twice, and nothing else locks.</b> aria-busy + aria-disabled and a click guard, never native disabled (focus stays on it). Other rows, Cancel and fields the write doesn&#8217;t read stay live (P2)."),
    rule("K5", "<b>Unavailable is an outline, not a fade.</b> Filled: no fill, 1px dashed --border-strong, label --fg-muted. Outlined: border goes dashed, label --fg-muted. Text press: --fg-muted, no underline. Checkbox: dashed box. Matches the About diagrams&#8217; &#8220;dim = dashed, no opacity&#8221; (si3) and the filter chassis (no opacity on an unlit pip). --fg-muted reads 5.2:1 to 7.4:1 in every theme."),
    rule("K6", "<b>The answer.</b> The edge stops. Answered: the answered state. Refused: back at rest and pressable, the refusal placed by error placement W1&#8211;W4."),
    rule("K7", "<b>A waiting region stays at full ink.</b> A sheet saving or a list re-reading never takes opacity or pointer-events-none over its contents; fields the write reads go read-only at full ink, and the pressed control carries the edge."),
    rule("K8", "<b>Content isn&#8217;t a control.</b> A card taken out or a result set aside follows the same no-opacity rule, with a line-through or dashed edge (si3), but is not this pattern."),
]), w=1060), panel("Confirmed and retired", "".join([
    para("<b>The decklist pending row&#8217;s exception (A8): retired.</b> Yesterday&#8217;s handoff already replaced the 0.6 row and 0.75 tag with the open wash plus the edge, and it&#8217;s on main. Nothing in it dims. K1 is that look, written for every control."),
    para("<b>The Undo-in-flight tag (A9, 0.45)</b> and <b>the &#8220;Bought this card?&#8221; door (45%)</b> are the two left: drawn on the next two boards."),
    para("<b>How engineering tells them apart:</b> <code>aria-busy</code> means waiting (the global strip in globals.css already draws the edge for it); native <code>disabled</code> means unavailable, styled once in the primitives (<code>UNAVAILABLE_FILLED</code>, <code>_OUTLINED</code>, <code>_TEXT</code>). Callers drop their own <code>disabled:opacity-*</code>."),
    para("<b>No new copy.</b> The spoken waiting lines reuse shipped strings (<code>gotItCopy.row.pending</code>, <code>receipt.checking</code>, <code>receipt.undoing</code>, <code>row.refused</code>)."),
])))
main += h2("The specimen", "Every class at rest, waiting and unavailable, from the real primitives. Checkboxes are Instant (the tick lights at the press), so they have no waiting look.")
main += row(fig("pp-spec", "Amonkhet", "", show=1140))
main += h2("All six themes", "The same specimen in each theme. The edge draws in each theme&#8217;s --busy-ink; the unavailable label in its --fg-muted.")
main += row(*[fig(f"pp-ths-{k}", n, "", show=570) for k, n in THEMES], gap=32)
emit("Main.dc.html", "The pending pattern", 2000, 2250, main, 0, 0)

# ---------------- Undo-in-flight tag ----------------
U = [("u-wait", "Waiting", "Undo pressed in the receipt. The tag keeps its idle wash and draws the edge; it takes no press. Undo keeps its word and ink and draws the edge too; History steps aside, as shipped (C3).", "U1 U2"),
     ("u-answered", "Answered", "The edges stop. The receipt reads its shipped Undone line; the tag is at rest and pressable.", "U3"),
     ("u-refused", "Refused", "The edges stop, the tag is pressable again, and the answer stays in the receipt that held the Undo, as shipped (Couldn&#8217;t undo that, Open History).", "U4")]
und = head("The tag while an Undo is out", "Ghalta was bought for an older deck, so its row stays on this Shopping list. Undo is pressed in the deck toast; until the server answers, a second I got it would go stale (A9). Each frame shows the row and the toast from the same screen.")
und += h2("Close up", "2&#215; from the phone. Shipped on the left of each pair.")
und += row(fig("pp-z-tag-base", "Tag, shipped", "Plate at 45%.", show=380), fig("pp-z-tag-prop", "Tag, proposed", "Idle wash, full opacity, busy edge.", "U1", show=380),
           fig("pp-z-undo-base", "Undo, shipped", "Label swaps to Checking decks&#8230; then Undoing&#8230;, ink --fg-muted at 80%.", show=280), fig("pp-z-undo-prop", "Undo, proposed", "Keeps Undo in --accent-text; the edge under it. The swap is spoken.", "U2", show=280))
und += h2("Phone &#183; 390")
und += row(fig("pp-base-u-wait-390", "Shipped today", "Tag at 45%; Undo swaps its word.", show=390), *[fig(f"pp-prop-{k}-390", l, c, t, show=390) for k, l, c, t in U])
und += h2("Desktop &#183; 1300", "The list and the toast from the same screen; the space between them is cut.")
und += row(fig("pp-base-u-wait-1300", "Shipped today", "", show=740), fig("pp-prop-u-wait-1300", U[0][1], U[0][2], U[0][3], show=740))
und += row(*[fig(f"pp-prop-{k}-1300", l, c, t, show=740) for k, l, c, t in U[1:]])
und += h2("All-decks cart line", "The same tag in cart-line.tsx during an Undo. Cart rows have no hover ground, so only the tag changes.")
und += row(fig("pp-base-cart-390", "Shipped, phone", "", show=390), fig("pp-prop-cart-390", "Proposed, phone", "", "U1", show=390),
           fig("pp-base-cart-1300", "Shipped, desktop", "", show=560), fig("pp-prop-cart-1300", "Proposed, desktop", "", "U1", show=560))
und += h2("All six themes", "The waiting tag on the phone row.")
und += row(*[fig(f"pp-th-{k}", n, "", show=390) for k, n in THEMES], gap=24)
emit("UndoTag.dc.html", "Undo-in-flight tag", 2000, 3150, und, 2080, 0)

# ---------------- Door ----------------
D = [("d-add-wait", "Waiting on Add", "The confirm closed before the answer. The link keeps its ink and underline and draws the edge under its words; it takes no press, and keeps focus.", "B1"),
     ("d-undo-wait", "Waiting on Undo", "The same look while an Undo of this card is out (A9).", "B1"),
     ("d-answered", "Answered", "As shipped: the receipt reads &#215;1, and the link is live again while the list still bills the card.", "B2"),
     ("d-refused", "Refused", "The edge stops, the link is pressable, and the line goes under the receipt&#8217;s label line, in the card (W1: the press was made in this modal). The row gets its own line when the card closes.", "B3")]
door = head("&#8220;Bought this card?&#8221; in card details", "The second way into I got it: card details opened from a Shopping row. Shipped, it goes to native disabled at 45% while the card&#8217;s Add or Undo is out, which also drops keyboard focus to the page.")
door += h2("Close up", "1.5&#215; from desktop.")
door += row(fig("pp-z-door-base", "Shipped", "45%, native disabled.", show=660), fig("pp-z-door-prop", "Waiting on Add", "", "B1", show=660))
door += row(fig("pp-z-door-undo", "Waiting on Undo", "", "B1", show=660), fig("pp-z-door-refused", "Refused", "Shipped row.refused copy, MutationError look.", "B3", show=660))
door += h2("Phone &#183; 390", "Card details at All details.")
door += row(fig("pp-base-d-add-wait-390", "Shipped today", "", show=360), fig("pp-prop-d-rest-390", "At rest", "", show=360), *[fig(f"pp-prop-{k}-390", l, c, t, show=360) for k, l, c, t in D])
door += h2("Desktop &#183; 1300")
door += row(fig("pp-base-d-add-wait-1300", "Shipped today", "", show=900), fig("pp-prop-d-add-wait-1300", D[0][1], D[0][2], D[0][3], show=900))
door += row(*[fig(f"pp-prop-{k}-1300", l, c, t, show=900) for k, l, c, t in D[1:3]])
door += row(fig("pp-prop-d-refused-1300", D[3][1], D[3][2], D[3][3], show=900))
emit("Door.dc.html", "I got it door", 2000, 5040, door, 4160, 0)

# ---------------- Audit ----------------
CL = [
 ("C1 Primary button", "ui/button PRIMARY, credit-button, sheet Saves", "K1 edge (global aria-busy strip)", "K5 filled"),
 ("C2 Ghost / hairline", "GHOST, HAIRLINE, Ask, Offer", "K1", "K5 outlined"),
 ("C3 Text press", "Bought this card?, Edit copies, Change, Open History", "K1 edge under the words", "K5 text"),
 ("C4 Tag or plate press", "buy tag, Fits stamps, spare markers", "K1 on the plate", "K5 outlined"),
 ("C5 Row press", "decklist row, picker rows, collection rows and tiles, signature picker", "K1 on the pressed row only; others stay live", "K5 text on the name"),
 ("C6 Toast action", "Undo in I got it, token held, partner add, deck upgrade, edit receipts", "K1, word kept", "not drawn"),
 ("C7 Checkbox, tick, toggle", "ui/checkbox, overflow ticks, share ticks", "Instant: lit at the press", "K5 checkbox"),
 ("C8 Stepper", "count-stepper, want-stepper", "Instant", "K5 outlined at floor or ceiling"),
 ("C9 Chip, pip, filter", "filter chassis, colour pips", "Instant", "already no opacity"),
 ("C10 Form submit", "feedback forms, delete account, settings and admin dialogs", "K1 on send", "K5 until ready"),
 ("C11 Sheet or region", "Add cards, Edit copies, Sync review, copy tray, games filters, precon pick", "K7", "n/a"),
 ("C12 Navigation press", "links, PendingReporter, PendingTrack", "already the link track (nav P2)", "n/a"),
 ("C13 Life tracker controls", "tracker sheet, spine, who-sheet, panel", "K1", "K5, not drawn (gap G1)"),
]
DM = [
 ("D1", "I got it receipt Undo: <i>Checking decks&#8230;</i> / <i>Undoing&#8230;</i> swap at --fg-muted 80%", "got-it-receipt.tsx", "K1 K2 (in this diff)"),
 ("D2", "Other receipt Undos: disabled + <i>Undoing&#8230;</i>, deck upgrade at 80%", "token-held-toast, partner-add-undo-toast, precons/upgrade/deck-upgrade, edit-toast", "K1 K2"),
 ("D3", "PENDING_OPACITY 0.55 on card triggers and commander rack while a fetch or navigation is out", "commanders/pending.ts and its 5 readers, card-detail-context, card-detail-flow-trigger", "K1; retire the constant"),
 ("D4", "Sheets frozen at 60% while saving (pointer-events-none opacity-60)", "add-cards-sheet, edit-copies-sheet, sync-review, copy-editor tray (55%)", "K7"),
 ("D5", "Collection rows and tiles at 0.55 while pending", "collection rows-view, grid-view", "K1"),
 ("D6", "Forms: not ready at 0.45, sending at 0.6&#8211;0.75", "feedback report-body, check-in-form, settings delete-account", "K5 / K1"),
 ("D7", "Other rows at 45% while one saves", "social signature-picker", "K4 (others live), K1 on the pressed row"),
 ("D8", "Whole regions at 60% while a filter reloads", "games-view, precon-pick-view", "K7"),
 ("D9", "Saving inline presses at 0.5&#8211;0.6", "resolution-expander, spine-desktop", "K1"),
 ("D10", "About 120 <code>disabled:opacity-*</code> and <code>aria-disabled:opacity-*</code> sites", "every class above; e.g. top-off-frame, pull-control, review-screen, receipt-modal, admin forms", "K5 through the primitives"),
 ("D11", "Deck statuses pending table row A still says &#8220;status colour at 50% opacity&#8221;", "design_handoff_the99_deck_statuses_pending/STATES-pending-mark.md", "already retired by its R5; mark superseded"),
 ("D12", "Content dims: trade line taken out 45%, ask results 45%", "social trade-tab, card-search ask-results", "K8"),
]
aud = head("Audit: where the pattern applies", "Every control class engineering sweeps against, and what is still dimmed in shipped handoffs and code. The README has the same lists with paths; docs/agents/pending-pattern.md carries the rule for engineering.")
aud += panel("Control classes (C1&#8211;C13)", table(["Class", "Where", "Waiting", "Unavailable"], [[f"<b>{a}</b>", b, c, d] for a, b, c, d in CL], [230, 700, 420, 420]))
aud += panel("Still dimmed, and what I&#8217;d change (D1&#8211;D12)", table(["", "Today", "Where", "Becomes"], [[f"<b>{a}</b>", b, c, d] for a, b, c, d in DM], [60, 700, 640, 370]))
aud += panel("Gaps I could not draw, and a settled question", "".join([
    rule("G1", "<b>Life tracker controls</b> (C13) dim to 35&#8211;42% on its own dark play surface. K5 applies, but the tracker has its own visual language; not drawn here."),
    rule("G2", "<b>Sheets and regions</b> (K7) are stated as a rule, not drawn: Add cards and Edit copies need a frame each once engineering picks them up."),
    rule("G3", "<b>Admin surfaces</b> follow K1 and K5 through the primitives; not drawn."),
    rule("Q1", "<b>Settled (Hugh, 2026-12-08): as shipped.</b> On a phone, an Undo pressed in the deck toast while card details are up answers in that toast. The press was made in the toast, which was on screen before the card opened, so its answer stays where it was pressed; W1 covers presses made inside a modal. The card shows its side through the door&#8217;s busy edge (B1)."),
]))
emit("Audit.dc.html", "Audit: classes and shipped dims", 2000, 1830, aud, 6240, 0)

idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-08T17:30:00Z"}, "title": "Pending pattern: no dims", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("ok", order)
