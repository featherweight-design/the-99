# Friend trades: a side with many cards in the trade box, R1 (2026-12-01).
# python3 gen.py <root> --files  -> <root>/project/*.dc.html + canvas.json (art at <root>/project/art/*.jpg)
# head.py: the picker-search generator (approved), unchanged; this file redraws the box's sides on top of it.
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "head.py")).read())


KICK = "MANY CARDS ON A SIDE · R1 · 2026-12-01"

# How many slots a side's row holds: whole cards only (phone cell 153px of 64px cards, desktop 270px of 78px cards).
SLOTS = {"phone": 2, "desk": 3}
def dev_of(g): return "phone" if g is G["phone"] else "desk"

I_MINUS = svg('<path d="M6 12h12"/>', 14, 2)
I_TAKE = svg('<path d="M7 7l10 10M17 7L7 17"/>', 14, 1.9, FAINT)

def more_tile(g, hidden, total, who, opened=False):
    # Card-shaped, so the row reads as "and more cards"; the house disclosure's words (Show all N / Show fewer) are its name.
    tw, th = g["thumb"], thumb_h(g)
    bc = ACC if opened else BS
    inner = (f'<span style="font:600 {17 if dev_of(g) == "phone" else 18}px/1 {SANS};color:{ACC if opened else FG};font-variant-numeric:tabular-nums">+{hidden}</span>'
             f'<span style="font:500 9.5px/1.3 {MONO};letter-spacing:.08em;text-transform:uppercase;color:{FAINT}">more</span>')
    aria = "Show fewer" if opened else f"Show all {total} cards {who}"
    return (f'<li style="flex:none;list-style:none"><a href="#" role="button" aria-expanded="{"true" if opened else "false"}" aria-label="{e(aria)}" '
            f'style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;width:{tw}px;height:{th}px;box-sizing:border-box;'
            f'border-radius:4.5%/3.2%;border:1px solid {bc};background:{"color-mix(in oklab," + ACC + " 8%," + SUNK + ")" if opened else SUNK};text-decoration:none">{inner}</a></li>')

def side_cell_many(g, label, keys, who, first=False, opened=False):
    th, tw = thumb_h(g), g["thumb"]
    slots = SLOTS[dev_of(g)]
    gap = 8 if dev_of(g) == "phone" else 10
    if len(keys) <= slots:
        shown, extra = keys, ""
    else:
        shown = keys[: slots - 1]
        extra = more_tile(g, len(keys) - len(shown), len(keys), who, opened)
    cells = "".join(f'<li style="flex:none;list-style:none">{card_img(k, tw)}</li>' for k in shown) + extra
    row = f'<ul style="margin:0;padding:0;display:flex;gap:{gap}px;height:{th}px" aria-label="{e(label)} cards">{cells}</ul>'
    priced = [C[k][2] for k in keys if C[k][2] is not None]
    tot = money(sum(priced)) if priced else "No prices"
    note = "1 card" if len(keys) == 1 else f"{len(keys)} cards"
    line2 = f"{len(priced)} of {len(keys)} priced" if 0 < len(priced) < len(keys) else ""
    left = "" if first else f"border-left:1px solid {BORDER};"
    return (f'<div style="min-width:0;display:flex;flex-direction:column;gap:8px;padding:14px {g["cell_px"]}px 12px;{left}">'
            f'<span style="{LBL}">{e(label)}</span>{row}'
            f'<div style="margin-top:2px;display:flex;flex-direction:column">'
            f'<span style="display:flex;align-items:baseline;gap:8px;height:22px"><span style="font:600 17px/22px {SANS};font-variant-numeric:tabular-nums;color:{FG}">{tot}</span>'
            f'<span style="{NOTE};color:{FAINT}">{note}</span></span>'
            f'<span style="{NOTE};height:16.5px;color:{FAINT}">{e(line2) or "&nbsp;"}</span></div></div>')

def list_row(g, k, compose):
    name, typ, c = C[k]
    ph = dev_of(g) == "phone"
    price = f'<span style="flex:none;font:400 11px/1 {MONO};font-variant-numeric:tabular-nums;color:{MUT}">{money(c)}</span>' if c is not None else ""
    take = (f'<a href="#" aria-label="Take {e(name.split(",")[0])} out of the trade" style="flex:none;display:flex;align-items:center;justify-content:center;'
            f'width:{36 if ph else 28}px;height:{44 if ph else 32}px;margin-right:-8px;color:{FAINT}">{I_TAKE}</a>') if compose else ""
    return (f'<li style="list-style:none;display:flex;align-items:center;gap:10px;min-height:{52 if ph else 46}px;padding:5px 0;box-sizing:border-box;border-top:1px solid {BORDER};min-width:0">'
            f'{card_img(k, 28 if ph else 26)}'
            f'<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px">'
            f'<span style="font:500 13.5px/1.25 {SANS};color:{FG};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(name)}</span>'
            f'<span style="font:400 11px/1.25 {SANS};color:{FAINT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(typ)}</span></span>'
            f'{price}{take}</li>')

def list_panel(g, label, keys, compose=True):
    ph = dev_of(g) == "phone"
    head = (f'<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:{40 if ph else 34}px">'
            f'<span style="{LBL}">{e(label)} · all {len(keys)}</span>'
            f'<a href="#" role="button" aria-expanded="true" style="display:inline-flex;align-items:center;min-height:{44 if ph else 32}px;font:500 13px/1 {SANS};color:{ACC};text-decoration:none">Show fewer</a></div>')
    cols = 1
    rows = "".join(list_row(g, k, compose) for k in keys)
    return (f'<div style="padding:4px {g["cell_px"]}px 12px;border-top:1px solid {BORDER};background:color-mix(in oklab,{SUNK} 60%,{INSET})">{head}'
            f'<ul style="margin:0;padding:0;display:grid;grid-template-columns:repeat({cols}, minmax(0, 1fr));column-gap:24px">{rows}</ul></div>')

def answer_foot(g, friend="Colin"):
    ph = dev_of(g) == "phone"
    h = 44 if ph else 36
    b = f"display:inline-flex;align-items:center;justify-content:center;height:{h}px;box-sizing:border-box;padding:0 16px;border-radius:8px;font:500 13px/1 {SANS};text-decoration:none;flex:none"
    return (f'<a href="#" style="{b};background:{FG};color:{BG}">Yes</a><a href="#" style="{b};border:1px solid {BS};color:{FG}">No</a>'
            f'<a href="#" style="{b};height:36px;border:1px solid color-mix(in oklab,{ACC} 55%,transparent);color:{ACC}">Counter</a>'
            f'<span style="font:400 11px/1 {MONO};color:{FAINT}">14 days left</span>')

def box_many(g, theirs, yours, opened=None, state="draft", friend="Colin"):
    compose = state == "draft"
    title = f"Propose a trade to {friend}" if compose else f"{friend}’s offer"
    if compose:
        foot = (f'<a href="#" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;box-sizing:border-box;padding:0 16px;border-radius:8px;'
                f'background:{FG};color:{BG};font:500 13px/1 {SANS};text-decoration:none;flex:none">Send offer</a>'
                f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{MUT}">{friend} has 14 days to answer.</p>')
    else:
        foot = answer_foot(g, friend)
    prov = "single-copy prices on Mana Pool · last checked Monday"
    prov_h = 33 if g is G["phone"] else 16.5
    them_lbl, you_lbl = f"From {friend}", "From you"
    panel = ""
    if opened == "them": panel = list_panel(g, them_lbl, theirs, compose)
    if opened == "you": panel = list_panel(g, you_lbl, yours, compose)
    return (f'<section aria-label="{e(title)}" style="position:relative;border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">'
            f'<div style="display:flex;align-items:center;gap:14px;height:{g["box_head"]}px;padding:0 {g["cell_px"] + 4}px;border-bottom:1px solid {BORDER}">{DIAMOND}'
            f'<h3 style="margin:0;font:700 {g["box_title"]}px/1 {DISP};font-variant:small-caps;letter-spacing:.02em;color:{FG}">{e(title)}</h3></div>'
            f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr))">'
            f'{side_cell_many(g, them_lbl, theirs, "from " + friend, True, opened == "them")}{side_cell_many(g, you_lbl, yours, "from you", False, opened == "you")}</div>'
            f'{panel}'
            f'<p style="margin:0;padding:{12 if panel else 0}px {g["cell_px"]}px 12px;min-height:{prov_h}px;{NOTE};color:{FAINT}">{prov}</p>'
            f'<div style="display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;min-height:44px;padding:12px {g["cell_px"]}px;border-top:1px solid {BORDER}">{foot}</div>'
            f'</section>')

def body_many(dev, theirs, yours, opened=None, state="draft", side="them", rows=2):
    g = G[dev]
    pick = (f'<div style="margin-top:18px;display:flex;flex-direction:column">{picker(g, side, "", list(theirs), list(yours), rows)}</div>') if state == "draft" else ""
    return box_many(g, list(theirs), list(yours), opened, state) + pick

# Newest pick first, so a pick always lands in the row (B4's "a card added comes into view", without the scroll).
T6 = ["c-avatar-aang", "sai", "ashling", "miku", "ghalta", "ool"]
T15 = ["c-avatar-aang", "sai", "ashling", "miku", "ghalta", "ool", "gisa", "jace", "killian", "quintorius", "rootha", "tchalla", "zada", "c-sokka", "c-hakoda"]
Y2 = ["lathliss", "dina"]
Y9 = ["lathliss", "dina", "zimone", "giada", "doom", "c-alibou", "c-atreus", "c-beorn", "c-cayth"]

PH = 1060
p1 = col("PHONE · 6 FROM COLIN, 2 FROM YOU", frame("phone", PH, body_many("phone", T6, Y2)),
         "Two slots fit a phone half. Past two, one card shows and the second slot says how many more. The box keeps its height (B1).")
p2 = col("PHONE · 15 FROM COLIN", frame("phone", PH, body_many("phone", T15, Y2)),
         "The same row at 15: nothing shrinks, the count does the work.")
p3 = col("PHONE · SHOW ALL 15", frame("phone", 1500, body_many("phone", T15, Y2, opened="them")),
         "+14 opens the side’s list under the two cells: art, name, type, price, and × to take a card out. The open tile stays tinted; Show fewer (or the tile again) closes it.")
p4 = col("PHONE · COLIN’S OFFER, READ", frame("phone", 1500, body_many("phone", T15, Y9, opened="them", state="theirs")),
         "Reading an offer, the list has no ×. Both sides can be long; one list opens at a time.")
add("M1-Phone.dc.html", "M1 · Phone: many cards on a side", 1878 + 140, 1700,
    board("A side with many cards, phone", KICK,
          "Hugh’s screenshots: 6 and 15 cards from Colin squeezed into one row until they’re specks. Cards keep their size; the row shows what fits whole, "
          "then a +N tile; Show all opens a readable list of that side inside the box.",
          p1 + p2 + p3 + p4, 2018), )

D_H = 1000
d1 = col("DESKTOP · 15 FROM COLIN, 9 FROM YOU", frame("desk", D_H, body_many("desk", T15, Y9)),
         "Three slots fit a desktop half: two cards and +13 / +7. Same box height as an empty draft.")
d2 = col("DESKTOP · SHOW ALL 15", frame("desk", 1280, body_many("desk", T15, Y9, opened="them")),
         "One column on desktop too, so names and type lines read whole. Opening the other side’s +7 swaps the list to that side.")
add("M2-Desktop.dc.html", "M2 · Desktop: many cards on a side", 1300 * 2 + 60 + 128, 1540,
    board("A side with many cards, desktop", KICK, "Same rules as the phone: whole cards, a +N tile, and one list open at a time.", d1 + d2, 2788))

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
M = lambda s: f'<span style="font-family:{MONO}">{s}</span>'
CALLS = [
 ("C0", f"<b>Why it looks like this today.</b> The approved box (picker search B4) kept each card at 64px (78px desktop) and let the row scroll sideways. "
        f"The built card ({M('trade-tab.tsx')}, {M('Card')}) is {M('w-[64px] min-w-0')} inside a flex row with the default shrink, so the row squeezes every card to fit instead of scrolling. "
        f"That is a build bug ({M('flex-none')} fixes it), and it’s folded into this round."),
 ("C1", "<b>Cards never shrink.</b> A card in the box is always 64px wide on phone and 78px on desktop, picked or read."),
 ("C2", "<b>The row shows whole cards, then +N.</b> It holds what fits whole (measured, not hard-coded: two slots on a phone half, three on desktop). "
        "When a side has more, the last slot becomes a card-shaped tile: “+14”, “more” under it. No sideways scroll: on a phone nobody finds it, and 13 cards behind a fade read as missing."),
 ("C3", "<b>Order: newest pick first</b>, so the card you just added always shows (replaces B4’s scroll-into-view). Marked cards (Added, Taken out, Your yes, No longer available) go first in a counter or Needs a look, so a mark is never behind +N."),
 ("C4", "<b>Show all opens a list inside the box</b>, under the two cells and above the store line: the side’s label and “all 15”, Show fewer at the right, then one row per card: art (28px), name, type line, single-copy price (nothing when unpriced, as the picker tile), and × to take it out while composing. "
        "This is the house disclosure (Show all N / Show fewer), and the tile is its press too."),
 ("C5", "<b>One list at a time.</b> Opening the other side’s +N swaps the list. It stays open while you pick (a new pick joins the top), and closes on Show fewer, on Send, or when the sheet closes."),
 ("C6", "<b>Steady box, as approved.</b> Closed, the box keeps B1’s one height whatever the count, so picking never moves the picker. The list opening is the reader’s own press, so it may grow the box."),
 ("C7", "<b>Every box state.</b> Drafts, counters, Colin’s offer, accepted and traded all draw the same row and list; only composing shows ×. The Trades row picture is unchanged."),
]
COPY = [
 ("tradeCopy.moreTile(n) (NEW)", "+14", "the tile’s figure; “more” under it, mono uppercase by CSS"),
 ("tradeCopy.moreLabel (NEW)", "more", "under the figure (aria-hidden)"),
 ("tradeCopy.showAll(n, side) (NEW)", "Show all 15 cards from Colin / … from you", "the tile’s spoken name (house showAll wording)"),
 ("tradeCopy.listHead(n) (NEW)", "From Colin · all 15", "the list’s label (side label + count)"),
 ("tradeCopy.showFewer (NEW)", "Show fewer", "as changeCommander.showFewer"),
 ("tradeCopy.takeOutAria(card) (NEW)", "Take Sai out of the trade", "the row’s ×"),
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 13px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1460px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · {KICK}</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">The trade box with many cards on a side</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1200px">With 6 or 15 cards from Colin, the box squeezes the whole side into one row until the cards are specks. '
        f'This keeps every card full size, shows the ones that fit whole plus a +N tile, and opens a readable list of that side inside the box. '
        f'Files when approved: {M("design/design_handoff_the99_friend_trades/addendum-many-cards/")}.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Calls</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul></div><div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Copy</h2><table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'<h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Boards</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + li("M1 phone: 6 and 15 from Colin, the list open while composing, and Colin’s 15-card offer read")
        + li("M2 desktop: 15 and 9, then the list open") + "</ul></div></div></div>")
add("Main.dc.html", "Main · calls and copy · R1", 1600, 1300, main)

layout = [("Main.dc.html", 0, 0), ("M1-Phone.dc.html", 0, 1400), ("M2-Desktop.dc.html", 0, 3200)]
boards, order = {}, []
for name, x, y in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}; order.append(name)
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-01T02:00:00Z"}, "title": "Many cards on a trade side", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
