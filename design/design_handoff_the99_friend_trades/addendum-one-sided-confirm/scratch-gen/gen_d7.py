# D7: one-sided trade confirm, R1 (2026-12-04). Reuses gen.py's shells (sheet, toast, rows); writes a NEW canvas root.
# python3 gen_d7.py <root> --files  -> <root>/project/*.dc.html + canvas.json
import os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
_root = sys.argv[1]
sys.argv[1] = tempfile.mkdtemp()  # gen.py writes its own boards there; we keep only its helpers
exec(open(os.path.join(HERE, "gen.py")).read())
sys.argv[1] = _root
ROOT = _root
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
BOARDS.clear()
KICK = "ONE-SIDED CONFIRM · D7 · R1 · 2026-12-04"
DAY = "Dec 4"

# The confirm sheet opened by the first mark: the day is the mark's day.
def conf_head(dev):
    ph = dev == "phone"
    grab = (f'<div aria-hidden="true" style="display:flex;justify-content:center;padding-top:10px"><span style="width:40px;height:4px;border-radius:99px;background:{BS}"></span></div>' if ph else "")
    return (f'{grab}<div style="position:relative;padding:{10 if ph else 22}px {20 if ph else 24}px {14 if ph else 16}px;border-bottom:1px solid {BORDER}">'
            f'<p style="margin:0;font:500 10.5px/1 {MONO};letter-spacing:.14em;color:{ACC}">TRADE WITH COLIN · {DAY.upper()}</p>'
            f'<h2 style="margin:8px 0 0;font:700 {22 if ph else 20}px/1.15 {DISP};font-variant:small-caps;letter-spacing:.02em;color:{FG}">Update your collection</h2>'
            f'<a href="#" aria-label="Close" style="position:absolute;right:{12 if ph else 16}px;top:{6 if ph else 14}px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:{MUT}">{I_X}</a></div>')

# ---- rows ----
def R_accepted(dev, hl=False):
    return row(dev, "Accepted", SUCC, "1d ago", "Colin accepted your trade", "Hand them over, then mark it traded.", ("Mark traded", "fill"), hl=hl)
def R_you_open(dev, hl=False):  # you marked, not confirmed (Not now)
    return row(dev, "Traded by you", SUCC, "now", "You marked the trade with Colin done", "Update your collection to match.", ("Update collection", "fill"), hl=hl)
def R_you_done(dev, hl=False):  # you marked and confirmed, Colin hasn't marked
    return row(dev, "Traded by you", SUCC, "now", "You marked the trade with Colin done", "Your collection is updated. Waiting on Colin to mark it too.", ("Open ›", "link"), hl=hl)
def R_traded_done(dev, hl=False):  # both marked, you confirmed earlier
    return row(dev, "Traded", SUCC, "now", "You and Colin traded", "Ghalta and Sai for Lathliss · Dec 6. Your collection is updated.", None, clear=True, hl=hl)
def R_traded_open(dev, hl=False):
    return row(dev, "Traded", SUCC, "now", "You and Colin traded", "Update your collection to match.", ("Update collection", "fill"), hl=hl)
# Colin's side: Hugh (the friend) marked first
def R_colin_them(dev, hl=False):
    return row(dev, "Traded by Hugh", SUCC, "2d ago", "Hugh marked the trade done", "Mark it too once yours are in hand.", ("Mark traded", "fill"), theirs="lathliss", yours="ghalta", hl=hl)
def R_other(dev):
    return row(dev, "Traded by Chris", SUCC, "1d ago", "Chris marked the trade done", "Mark it too once yours are in hand.", ("Mark traded", "fill"), theirs="miku", yours="dina")

def list_frame(dev, rows_html, H, toast_=""):
    return page_frame(dev, H, trades_box(dev, rows_html, foot=False), toast_)

# ---- the trade sheet's Accepted box, by state ----
def box(dev, line, presses, band="Accepted", friend="Colin", theirs=("ghalta", "sai"), yours=("lathliss",)):
    ph = dev == "phone"
    g = G["phone" if ph else "desk"]
    cards = lambda ks: "".join(card_img(k, g["thumb"]) for k in ks)
    return (f'<section style="border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">'
            f'<div style="display:flex;align-items:center;gap:14px;height:{g["box_head"]}px;padding:0 {g["cell_px"] + 4}px;border-bottom:1px solid {BORDER}">{DIAMOND}'
            f'<h3 style="margin:0;font:700 {g["box_title"]}px/1 {DISP};font-variant:small-caps;color:{FG}">{band}</h3></div>'
            f'<div style="display:grid;grid-template-columns:1fr 1fr">'
            f'<div style="padding:14px {g["cell_px"]}px 12px;display:flex;flex-direction:column;gap:8px"><span style="{LBL}">From {friend}</span><div style="display:flex;gap:8px">{cards(theirs)}</div></div>'
            f'<div style="padding:14px {g["cell_px"]}px 12px;display:flex;flex-direction:column;gap:8px;border-left:1px solid {BORDER}"><span style="{LBL}">From you</span><div style="display:flex;gap:8px">{cards(yours)}</div></div></div>'
            f'<div style="display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:14px {g["cell_px"]}px;border-top:1px solid {BORDER}">'
            + (f'<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">{presses}</div>' if presses else "")
            + f'<p style="margin:0;font:400 14px/1.5 {SANS};color:{BODY}">{e(line)}</p></div></section>')

def sheet(dev, body, H=560, title="Trade with Colin"):
    return frame("phone" if dev == "phone" else "desk", H, body)

UPD = lambda dev: btn("Update collection", "fill", 44 if dev == "phone" else 36)
MARK = lambda dev: btn("Mark traded", "fill", 44 if dev == "phone" else 36)
RESC = lambda dev: btn("Rescind trade", "line", 44 if dev == "phone" else 36)

# ================= A: the first mark =================
def a_cols(dev):
    w = 390 if dev == "phone" else 1300
    H = 560 if dev == "phone" else 470
    out = []
    out.append(col(f'{"PHONE" if dev == "phone" else "DESKTOP"} · 1 · ACCEPTED, NEITHER MARKED', list_frame(dev, R_accepted(dev, True) + R_other(dev), H),
                   "As shipped. Mark traded is the press that matters." if dev == "phone" else ""))
    out.append(col(f'{"PHONE" if dev == "phone" else "DESKTOP"} · 2 · YOUR MARK OPENS THE CONFIRM', conf_frame(dev),
                   "Your mark writes, then the confirm opens at once, whether or not Colin has marked. Same sheet, same rows; the eyebrow day is your mark’s day." if dev == "phone" else ""))
    out.append(col(f'{"PHONE" if dev == "phone" else "DESKTOP"} · 3 · CONFIRMED, COLIN HASN’T MARKED',
                   list_frame(dev, R_you_done(dev, True) + R_other(dev), H, toast(*T_SAVED[:2], T_SAVED[2])),
                   "The receipt as drawn. The row stays Traded by you: its line says your collection is updated and that it waits on Colin. Open ›, no ✕ (the trade is still live)." if dev == "phone" else ""))
    out.append(col(f'{"PHONE" if dev == "phone" else "DESKTOP"} · 4 · NOT NOW', list_frame(dev, R_you_open(dev, True) + R_other(dev), H),
                   "Closed without confirming: the row carries Update collection and waits on you, as C7 does after Traded." if dev == "phone" else ""))
    return out

pa = a_cols("phone")
add("A1-First-Mark-Phone.dc.html", "A1 · Phone: the first mark opens the confirm", 4 * 390 + 3 * 60 + 128, 1100,
    board("The first mark opens the confirm, phone", KICK,
          "Hugh marks first. A player’s collection is their own: Mark traded opens the confirm without waiting for Colin. 1 → 2 → 3 is Confirm; 4 is Not now.", "".join(pa), 4 * 390 + 3 * 60 + 128))
da = a_cols("desk")
add("A2-First-Mark-Desktop.dc.html", "A2 · Desktop: the first mark opens the confirm", 2 * 1300 + 60 + 128, 1900,
    board("The first mark opens the confirm, desktop", KICK, "Same four steps at 1300. The dialog is the 520px confirm.", "".join(da), 2 * 1300 + 60 + 128))

# ================= B: the trade sheet's foot while waiting on Colin =================
def b_cols(dev):
    tag = "PHONE" if dev == "phone" else "DESKTOP"
    note = (lambda t: t) if dev == "phone" else (lambda t: "")
    return [
        col(f"{tag} · YOU MARKED, NOT CONFIRMED", sheet(dev, box(dev, "You marked it traded. Your collection hasn’t changed yet.", UPD(dev))),
            note("Update collection opens the confirm in this sheet’s place (as C10). No Rescind: once either side has marked, the cards have changed hands.")),
        col(f"{tag} · YOU MARKED AND CONFIRMED", sheet(dev, box(dev, "You marked it traded. Your collection is updated. Waiting on Colin.", "")),
            note("Nothing to press. When Colin marks, the band turns Traded and the foot reads C10’s “Your collection is updated.”")),
    ]
pb = b_cols("phone"); db = b_cols("desk")
add("B1-Sheet-Foot.dc.html", "B1 · The trade sheet while waiting on Colin", 2 * 390 + 2 * 1300 + 3 * 60 + 128, 820,
    board("The trade sheet while waiting on Colin", KICK, "The Accepted band, Hugh’s side, after Hugh’s mark. Phone then desktop.", "".join(pb + db), 2 * 390 + 2 * 1300 + 3 * 60 + 128))

# ================= C: the other player =================
def colin_conf(dev):
    global ADD, REM
    a, r = ADD, REM
    ADD, REM = ["lathliss"], ["ghalta", "sai"]
    out = conf_frame(dev).replace("TRADE WITH COLIN · DEC 4", "TRADE WITH HUGH · DEC 6")
    ADD, REM = a, r
    return out
def c_cols(dev):
    tag = "PHONE" if dev == "phone" else "DESKTOP"
    H = 560 if dev == "phone" else 470
    note = (lambda t: t) if dev == "phone" else (lambda t: "")
    return [
        col(f"{tag} · COLIN’S ROW, HUGH MARKED AND CONFIRMED", list_frame(dev, R_colin_them(dev, True) + R_other(dev), H),
            note("Colin’s row reads as it does today: Hugh marked it. Nothing says Hugh updated a collection (C8). No notice beyond the shipped Traded by Hugh row.")),
        col(f"{tag} · COLIN’S SHEET", sheet(dev, box(dev, "Hugh marked it traded. Mark it once you have yours.", MARK(dev), friend="Hugh", theirs=("lathliss",), yours=("ghalta", "sai"))).replace("Trade with Colin", "Trade with Hugh"),
            note("Mark traded alone: Rescind leaves once either side has marked (shipped T8 drew it beside Mark traded).")),
        col(f"{tag} · COLIN MARKS: COLIN’S CONFIRM OPENS", colin_conf(dev),
            note("C1 as shipped for the second mark: Colin adds Lathliss and removes Ghalta and Sai.")),
        col(f"{tag} · HUGH’S ROW WHEN COLIN MARKS", list_frame(dev, R_traded_done(dev, True) + R_other(dev), H),
            note("Hugh already confirmed, so Hugh’s row goes straight to C8: Traded, updated line, ✕. No Update collection, no second confirm.")),
    ]
pc = c_cols("phone"); dc = c_cols("desk")
add("C1-Other-Player-Phone.dc.html", "C1 · Phone: the other player", 4 * 390 + 3 * 60 + 128, 1100,
    board("The other player, phone", KICK, "Colin’s view after Hugh marked and confirmed, then both rows once Colin marks.", "".join(pc), 4 * 390 + 3 * 60 + 128))
add("C2-Other-Player-Desktop.dc.html", "C2 · Desktop: the other player", 2 * 1300 + 60 + 128, 1900,
    board("The other player, desktop", KICK, "Same four frames at 1300.", "".join(dc), 2 * 1300 + 60 + 128))

# ================= U: Undo =================
def u_cols(dev):
    tag = "PHONE" if dev == "phone" else "DESKTOP"
    H = 560 if dev == "phone" else 470
    note = (lambda t: t) if dev == "phone" else (lambda t: "")
    return [
        col(f"{tag} · UNDO WHILE COLIN HASN’T MARKED", list_frame(dev, R_you_open(dev, True) + R_other(dev), H, toast(*T_UNDONE[:2], T_UNDONE[2])),
            note("Undo reverses your collection only. Your mark stays (Undo is the confirm’s, not the mark’s); the row goes back to Update collection.")),
        col(f"{tag} · UNDO AFTER COLIN HAS MARKED", list_frame(dev, R_traded_open(dev, True) + R_other(dev), H, toast(*T_UNDONE[:2], T_UNDONE[2])),
            note("Colin marked inside the toast’s window, so the trade is Traded now. Undo still touches only your collection; the row is C7’s before state, folding on C9’s clock.")),
    ]
pu = u_cols("phone"); du = u_cols("desk")
add("U1-Undo.dc.html", "U1 · Undo after the other player has marked", 2 * 390 + 2 * 1300 + 3 * 60 + 128, 820,
    board("Undo, with Colin before and after Colin’s mark", KICK, "The receipt’s Undo, as drawn (C6). Phone then desktop.", "".join(pu + du), 2 * 390 + 2 * 1300 + 3 * 60 + 128))

# ================= F: fold and history =================
def tl():
    steps = [("Dec 4", "Hugh marks, confirms", "Hugh: Traded by you · updated · waiting on Colin. Colin: Traded by Hugh · Mark traded."),
             ("Dec 6", "Colin marks: Traded", "The trade reaches Traded (tradedAt = Dec 6, both sides). Hugh: Traded · updated · ✕. Colin: Colin’s confirm opens."),
             ("Dec 9", "Fold", "Both rows fold on the Friends pages, 3 days from Dec 6. Colin’s folds with Update collection › if Colin hasn’t confirmed.")]
    cells = "".join(f'<div style="flex:1;min-width:0;padding:18px 20px;border:1px solid {BORDER};border-radius:12px;background:{INSET};display:flex;flex-direction:column;gap:8px">'
                    f'<span style="font:500 11px/1 {MONO};letter-spacing:.12em;color:{ACC}">{e(d.upper())}</span>'
                    f'<span style="font:600 16px/1.3 {SANS};color:{FG}">{e(t)}</span><span style="font:400 14px/1.5 {SANS};color:{BODY}">{e(x)}</span></div>' for d, t, x in steps)
    return f'<div style="display:flex;gap:16px;width:1300px">{cells}</div>'
def hist_rows_d7(dev):
    return (row(dev, "Traded by you", SUCC, "Dec 4", "You marked the trade with Colin done", "Your collection is updated. Waiting on Colin to mark it too.", ("Open ›", "link"), hl=True)
            + row(dev, "Traded", SUCC, "Dec 1", "You and Chris traded", "Miku for Dina · Dec 1. Your collection is updated.", ("Open ›", "link"), theirs="miku", yours="dina"))
f_cols = (col("THE FOLD’S CLOCK", tl(), "Q1 holds: the fold counts from the trade reaching Traded (the second mark), the same day for both. A row waiting on the other player’s mark never folds, since the trade isn’t done.")
          + col("PHONE · REQUEST HISTORY › TRADES", hist_frame("phone", 640, hist_rows_d7("phone")),
                "C11 holds: history lists the trade from the first mark on, in its current state, full height, no ✕. The day on the kicker is the latest change."))
add("F1-Fold-History.dc.html", "F1 · The fold and Request history", 1300 + 390 + 60 + 128, 920,
    board("The fold and Request history when the sides differ", KICK, "Two marks on different days: one clock for the fold, one record in history.", f_cols, 1300 + 390 + 60 + 128))

# ================= Main =================
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
CALLS = [
 ("D1", "<b>The first mark opens the confirm.</b> Mark traded writes your mark, then opens your confirm sheet at once, whether or not the other player has marked. Your collection is yours; nothing waits on them. The second mark opens it too, as C1 shipped."),
 ("D2", "<b>Traded by you, confirmed:</b> kicker TRADED BY YOU, title “You marked the trade with Colin done”, line “Your collection is updated. Waiting on Colin to mark it too.”, Open ›. Not waiting on you, no ✕ (the trade is live)."),
 ("D3", "<b>Traded by you, not confirmed</b> (Not now, or Undo): same kicker and title, line “Update your collection to match.”, filled Update collection. Waits on you, no ✕."),
 ("D4", "<b>The trade sheet after your mark</b> (Accepted band): not confirmed, Update collection over “You marked it traded. Your collection hasn’t changed yet.”; confirmed, no press, “You marked it traded. Your collection is updated. Waiting on Colin.”"),
 ("D5", "<b>Rescind leaves once either side has marked.</b> A mark says the cards changed hands, and a confirmed side may already have written its collection. Accepted with no marks keeps Rescind beside Mark traded. Colin’s sheet after Hugh’s mark shows Mark traded alone."),
 ("D6", "<b>The other player sees no change.</b> Colin’s row and sheet read Traded by Hugh as shipped; nothing says Hugh confirmed (C8). No notice. Colin’s Mark traded opens Colin’s own confirm."),
 ("D7", "<b>When the second mark lands</b>, a side that already confirmed goes straight to C8 (Traded, updated line, ✕); one that hasn’t goes to C7 (Update collection). No second confirm."),
 ("D8", "<b>Undo reverses your collection only</b>, never your mark. Before the other mark the row returns to D3; after it, to C7. Either way the confirm can be done again."),
 ("D9", "<b>Fold and history.</b> The fold counts from the trade reaching Traded, the same day for both (Q1 unchanged); a row still waiting on the other mark never folds. History lists the trade from the first mark on, full height, current state (C11 unchanged)."),
]
CHANGES = [
 ("C1", "A trade reaches Traded at the second mark. For that player, Mark traded opens the confirm.", "EITHER mark opens the confirm for the player who pressed it (D1). Traded still means both marked."),
 ("C7", "Before you confirm (Traded): Update collection, waits on you, no ✕.", "Also before Traded: the Traded by you row carries Update collection and waits on you (D3); once confirmed it reads D2."),
 ("C10", "Traded foot: hasn’t changed yet / is updated.", "Unchanged. Adds the Accepted band’s foot after your mark (D4)."),
 ("Q1", "Fold 3 days after Traded, same for both.", "Unchanged; a row waiting on the other mark never folds (D9)."),
 ("C11", "History lists every trade, full rows, no ✕.", "Unchanged; the trade shows from the first mark in its current state (D9)."),
 ("T8 (shipped)", "Accepted after their mark: Mark traded + Rescind trade.", "Mark traded alone (D5)."),
]
COPY = [
 ("tradeCopy.youMarked(f) (CHANGED)", "You marked it traded. Your collection hasn’t changed yet. / …Your collection is updated. Waiting on Colin.", "Accepted foot after your mark, not confirmed / confirmed; was “You marked it traded. Waiting on Colin.”"),
 ("tradeCopy.row.youMarkedLine(f) (CHANGED)", "Your collection is updated. Waiting on Colin to mark it too.", "row line, confirmed; was “Waiting on Colin to mark it too.”"),
 ("tradeCopy.row.updateLine", "Update your collection to match.", "row line, not confirmed (shipped key)"),
 ("tradeCopy.confirm.update", "Update collection", "row and foot press (shipped key)"),
]
UNDRAWN = [
 "The other player never marks: Traded by you stays as drawn (an accepted trade never expires, as shipped) and never folds. Its ✕ waits for Traded.",
 "Unfriending mid-trade: as shipped for accepted trades.",
 "The confirm failing or a skipped card on the first mark: as C4 and C5, the same sheet and toast.",
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 12.5px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
chg_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:500 13px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                   f'<td style="padding:7px 14px 7px 0;font:400 13.5px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(a)}</td>'
                   f'<td style="padding:7px 0;font:500 13.5px/1.45 {SANS};color:{FG};vertical-align:top">{e(b)}</td></tr>' for k, a, b in CHANGES)
h2 = lambda t, m=0: f'<h2 style="margin:{m}px 0 14px;font:700 22px/1.3 {SANS}">{t}</h2>'
ul = lambda items: f'<ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">' + "".join(li(i) for i in items) + "</ul>"
th = lambda *c: "<tr>" + "".join(f'<th style="text-align:left;padding:0 14px 8px 0;font:500 11px/1 {MONO};letter-spacing:.1em;color:{FAINT}">{x}</th>' for x in c) + "</tr>"
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1660px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · {KICK} · APPROVED</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">Update your collection without waiting</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1300px">Built as drawn, the first player to mark sees “Waiting on Colin” and can’t update their collection. '
        f'Each player’s collection is their own fact, and the confirm only writes your side, so your mark now opens your confirm at once. '
        f'Files when approved: <span style="font-family:{MONO}">design/design_handoff_the99_friend_trades/addendum-one-sided-confirm/</span>.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div>{h2("Calls")}<ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul>{h2("Not drawn", 24)}' + ul(UNDRAWN) +
        f'</div><div>{h2("Rulings this changes")}<table style="border-collapse:collapse;width:100%">{th("RULE", "WAS", "NOW")}{chg_rows}</table>'
        f'{h2("Copy (for /copy-review)", 28)}<table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'{h2("Boards", 28)}' + ul(["A1 / A2 the first mark: accepted, confirm opens, confirmed, Not now",
                                   "B1 the trade sheet after your mark, not confirmed and confirmed",
                                   "C1 / C2 the other player: row, sheet without Rescind, Colin’s confirm, your row when Colin marks",
                                   "U1 Undo before and after the other mark",
                                   "F1 the fold’s clock and Request history"]) + "</div></div></div>")
add("Main.dc.html", "Main · one-sided confirm · D7 R1", 1800, 1500, main)

layout = ["Main.dc.html", "A1-First-Mark-Phone.dc.html", "A2-First-Mark-Desktop.dc.html", "B1-Sheet-Foot.dc.html",
          "C1-Other-Player-Phone.dc.html", "C2-Other-Player-Desktop.dc.html", "U1-Undo.dc.html", "F1-Fold-History.dc.html"]
boards, order, y = {}, [], 0
for name in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": 0, "y": y, "w": w, "h": h, "title": title}; order.append(name)
    y += h + 120
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T23:55:00Z"}, "title": "One-sided trade confirm", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
