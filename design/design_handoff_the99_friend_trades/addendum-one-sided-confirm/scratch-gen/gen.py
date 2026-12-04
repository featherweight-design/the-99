# Trade confirm sheet + Traded rows that collapse, R1 (2026-12-04).
# python3 gen.py <root> --files -> <root>/project/*.dc.html + canvas.json (art at <root>/project/art/*.jpg)
# head.py: the friend-trades picker-search generator (approved): tokens, page(), card_img(), frame chrome.
# Geometry read from trade-rows.tsx (ROW, FILLED, LINK, KIND), edit-toast-frame.tsx (ToastFrame center), sheet-grabber.tsx,
# trade-sheet.tsx (head), and the approved T9/L1 renders in design_handoff_the99_friend_trades/art.
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "head.py")).read())

KICK = "TRADE CONFIRM · R1 · 2026-12-04"
ELEV, WARN, DANGER = "#29241F", "#DEAA29", "#C6533F"
I_CHECK = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14, 2.2, SUCC)

# The trade: Colin gives Ghalta and Sai, Hugh gives Lathliss. Printing and finish come from the giver's spare row.
PRINT = {
 "ghalta": ("Rivals of Ixalan", "130", "Nonfoil"),
 "sai": ("Magic Origins", "76", "Foil"),
 "lathliss": ("Core Set 2019", "149", "Nonfoil"),
}
ADD, REM = ["ghalta", "sai"], ["lathliss"]

# ---------------- the confirm sheet ----------------
def conf_row(dev, k, sign):
    name = C[k][0]
    st, num, fin = PRINT[k]
    ph = dev == "phone"
    col = SUCC if sign == "+" else MUT
    glyph = "+1" if sign == "+" else "−1"
    return (f'<li style="list-style:none;display:flex;align-items:center;gap:12px;min-height:{56 if ph else 52}px;padding:6px 0;box-sizing:border-box;border-top:1px solid {BORDER};min-width:0">'
            f'{card_img(k, 30)}'
            f'<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px">'
            f'<span style="font:500 14px/1.25 {SANS};color:{FG};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(name)}</span>'
            f'<span style="font:400 11px/1.25 {MONO};color:{FAINT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(st)} · #{num} · {fin}</span></span>'
            f'<span style="flex:none;font:500 12px/1 {MONO};font-variant-numeric:tabular-nums;color:{col}">{glyph}</span></li>')

def conf_section(dev, label, keys, sign):
    cnt = "1 card" if len(keys) == 1 else f"{len(keys)} cards"
    return (f'<section style="display:flex;flex-direction:column">'
            f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding-bottom:8px">'
            f'<h3 style="margin:0;{LBL}">{e(label)}</h3><span style="{NOTE};color:{FAINT}">{cnt}</span></div>'
            f'<ul style="margin:0;padding:0">{"".join(conf_row(dev, k, sign) for k in keys)}</ul></section>')

def btn(label, kind, h, grow=False, disabled=False):
    base = (f"display:inline-flex;align-items:center;justify-content:center;height:{h}px;box-sizing:border-box;padding:0 {22 if h > 40 else 18}px;"
            f"border-radius:{10 if h > 40 else 8}px;font:{'600' if kind == 'fill' else '500'} {15 if h > 40 else 14}px/1 {SANS};text-decoration:none;white-space:nowrap;"
            f"{'flex:1;' if grow else 'flex:none;'}")
    if kind == "fill":
        st = f"background:{FG};color:{BG};" + ("opacity:.55;" if disabled else "")
    else:
        st = f"border:1px solid {BS};color:{FG};" + ("opacity:.45;" if disabled else "")
    return f'<a href="#" style="{base}{st}">{e(label)}</a>'

def conf_body(dev, state="ready"):
    ph = dev == "phone"
    h = 46 if ph else 40
    secs = conf_section(dev, "Add to your collection", ADD, "+") + f'<div style="height:{20 if ph else 22}px"></div>' + conf_section(dev, "Remove from your collection", REM, "-")
    note = f'<p style="margin:{16 if ph else 18}px 0 0;font:400 13px/1.5 {SANS};color:{MUT}">Only your collection changes.</p>'
    alert = ""
    if state == "failed":
        alert = (f'<div role="alert" style="margin-top:16px;padding:12px 14px;border-radius:10px;border:1px solid color-mix(in oklab,{DANGER} 55%,transparent);'
                 f'background:color-mix(in oklab,{DANGER} 10%,transparent);display:flex;flex-direction:column;gap:4px">'
                 f'<span style="font:600 13.5px/1.4 {SANS};color:{FG}">We couldn’t update your collection.</span>'
                 f'<span style="font:400 13px/1.45 {SANS};color:{BODY}">Nothing changed. Try again.</span></div>')
        note = ""
    busy = state == "busy"
    main = "Updating…" if busy else ("Try again" if state == "failed" else "Confirm")
    foot = (f'<div style="display:flex;align-items:center;gap:10px;margin-top:{18 if ph else 20}px;padding-top:{14 if ph else 16}px;border-top:1px solid {BORDER};'
            f'{"" if ph else "justify-content:flex-end"}">'
            f'{btn("Not now", "line", h, False, busy)}{btn(main, "fill", h, ph, busy)}</div>')
    return secs + note + alert + foot

def conf_head(dev):
    ph = dev == "phone"
    grab = (f'<div aria-hidden="true" style="display:flex;justify-content:center;padding-top:10px"><span style="width:40px;height:4px;border-radius:99px;background:{BS}"></span></div>' if ph else "")
    return (f'{grab}<div style="position:relative;padding:{10 if ph else 22}px {20 if ph else 24}px {14 if ph else 16}px;border-bottom:1px solid {BORDER}">'
            f'<p style="margin:0;font:500 10.5px/1 {MONO};letter-spacing:.14em;color:{ACC}">TRADE WITH COLIN · NOV 27</p>'
            f'<h2 style="margin:8px 0 0;font:700 {22 if ph else 20}px/1.15 {DISP};font-variant:small-caps;letter-spacing:.02em;color:{FG}">Update your collection</h2>'
            f'<a href="#" aria-label="Close" style="position:absolute;right:{12 if ph else 16}px;top:{6 if ph else 14}px;width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:{MUT}">{I_X}</a></div>')

def conf_frame(dev, state="ready", H=None):
    if dev == "phone":
        W, H = 390, H or 844
        bg = f'<img src="{src("bg-phone")}" alt="" style="position:absolute;left:0;top:0;width:390px;height:500px;display:block">'
        sheet = (f'<div role="dialog" aria-label="Update your collection" style="position:absolute;left:0;right:0;bottom:0;border-radius:16px 16px 0 0;'
                 f'border-top:1px solid {BS};background:{SURF};box-sizing:border-box">{conf_head(dev)}'
                 f'<div style="padding:16px 20px 26px">{conf_body(dev, state)}</div></div>')
    else:
        W, H = 1300, H or 820
        bg = f'<img src="{src("bg-desk")}" alt="" style="position:absolute;left:0;top:0;width:1300px;height:1000px;display:block">'
        sheet = (f'<div role="dialog" aria-label="Update your collection" style="position:absolute;left:390px;width:520px;top:150px;border-radius:14px;'
                 f'border:1px solid {BS};background:{SURF};box-shadow:0 24px 60px rgba(0,0,0,.55);box-sizing:border-box">{conf_head(dev)}'
                 f'<div style="padding:18px 24px 22px">{conf_body(dev, state)}</div></div>')
    return (f'<div style="position:relative;width:{W}px;height:{H}px;overflow:hidden;border-radius:10px;background:{BG};flex:none">{bg}'
            f'<div style="position:absolute;inset:0;background:rgba(8,6,4,.66)"></div>{sheet}</div>')

# ---------------- rows (trade-rows.tsx) ----------------
def picture(theirs="ghalta", yours="lathliss"):
    return (f'<span aria-hidden="true" style="position:relative;display:block;width:46px;height:64px;flex:none">'
            f'<img src="{src(yours)}" alt="" style="position:absolute;left:-5px;top:1px;width:43px;height:60px;object-fit:cover;border-radius:3px;transform:rotate(-9deg);opacity:.9;box-shadow:0 2px 6px rgba(0,0,0,.45)">'
            f'<img src="{src(theirs)}" alt="" style="position:relative;display:block;width:46px;height:64px;object-fit:cover;border-radius:3px;transform:rotate(3deg);box-shadow:0 2px 8px rgba(0,0,0,.55)">'
            f'<span style="position:absolute;bottom:-5px;right:-6px;width:24px;height:24px;border-radius:7px;overflow:hidden;border:1.5px solid {INSET};background:{ELEV}">'
            f'<img src="{src("giada")}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 22%;transform:scale(2.1);transform-origin:50% 25%"></span></span>')

KIND_CSS = f"font:500 9.5px/1 {MONO};text-transform:uppercase;letter-spacing:.12em;white-space:nowrap"
I_DISMISS = svg('<path d="M7 7l10 10M17 7L7 17"/>', 14, 1.8, FAINT)

def row(dev, kind, ink, age, title, line, press=None, clear=False, diamond=False, theirs="ghalta", yours="lathliss", hl=False):
    ph = dev == "phone"
    k = (f'<p style="margin:0;display:flex;align-items:center;gap:7px">'
         + (f'<span style="width:6px;height:6px;background:{ACC};transform:rotate(45deg);flex:none"></span>' if diamond else "")
         + f'<span style="{KIND_CSS};color:{ink}">{e(kind)}</span><small style="font:400 11px/1 {MONO};color:{FAINT}">· {e(age)}</small></p>')
    text = (f'<div style="display:flex;flex-direction:column;gap:3px;min-width:0;{"padding-right:30px;" if clear else ""}">{k}'
            f'<p style="margin:0;font:600 14px/1.35 {SANS};color:{FG}">{e(title)}</p>'
            f'<p style="margin:0;font:400 12.5px/1.5 {SANS};color:{BODY}">{e(line)}</p></div>')
    act = ""
    if press:
        lab, pk = press
        if pk == "fill":
            p = (f'<a href="#" style="display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 16px;border-radius:8px;border:1px solid {FG};'
                 f'background:{FG};color:{BG};font:500 13px/1 {SANS};text-decoration:none;white-space:nowrap">{e(lab)}</a>')
        else:
            p = f'<a href="#" style="display:inline-flex;align-items:center;min-height:32px;font:500 13px/1 {SANS};color:{ACC};text-decoration:none;white-space:nowrap">{e(lab)}</a>'
        act = (f'<div style="margin-top:5px">{p}</div>' if ph else f'<div style="flex:none;display:flex;justify-content:flex-end">{p}</div>')
    x = (f'<a href="#" aria-label="Clear this trade" style="position:absolute;right:4px;top:6px;width:32px;height:32px;display:flex;align-items:center;justify-content:center">{I_DISMISS}</a>' if clear else "")
    pad = "12px 14px" if ph else "12px 16px"
    hlcss = f"box-shadow:inset 3px 0 0 {ACC};" if hl else ""
    if ph:
        inner = (f'<div style="display:grid;grid-template-columns:46px minmax(0,1fr);column-gap:12px">{picture(theirs, yours)}'
                 f'<div style="min-width:0">{text}{act}</div></div>')
    else:
        inner = (f'<div style="display:grid;grid-template-columns:46px minmax(0,1fr) auto;column-gap:14px;align-items:center">{picture(theirs, yours)}{text}{act}</div>')
    return f'<li style="list-style:none;position:relative;padding:{pad};border-top:1px solid {BORDER};{hlcss}">{inner}{x}</li>'

def row_collapsed(dev, confirmed=True, friend="Colin", what="Ghalta and Sai for Lathliss", day="Nov 27", hl=False):
    ph = dev == "phone"
    mark = (f'<span aria-hidden="true" style="flex:none;width:18px;height:18px;display:flex;align-items:center;justify-content:center">{I_CHECK}</span>')
    words = (f'<span style="flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;white-space:nowrap;overflow:hidden">'
             f'<span style="font:500 13.5px/1.3 {SANS};color:{FG};flex:none">Traded with {e(friend)}</span>'
             f'<span style="font:400 12.5px/1.3 {SANS};color:{FAINT};overflow:hidden;text-overflow:ellipsis">{"" if ph else e(what) + " · "}{e(day)}</span></span>')
    if confirmed:
        end = f'<a href="#" aria-label="Clear this trade" style="flex:none;width:32px;height:32px;margin-right:-8px;display:flex;align-items:center;justify-content:center">{I_DISMISS}</a>'
    else:
        end = f'<a href="#" style="flex:none;display:inline-flex;align-items:center;min-height:32px;font:500 13px/1 {SANS};color:{ACC};text-decoration:none;white-space:nowrap">Update collection ›</a>'
    hlcss = f"box-shadow:inset 3px 0 0 {ACC};" if hl else ""
    return (f'<li style="list-style:none;display:flex;align-items:center;gap:10px;min-height:44px;padding:4px {14 if ph else 16}px;box-sizing:border-box;border-top:1px solid {BORDER};{hlcss}">'
            f'{mark}{words}{end}</li>')

# the five states, as row() arguments
def R_before(dev, hl=False):
    return row(dev, "Traded", SUCC, "2h ago", "You and Colin traded", "Update your collection to match.", ("Update collection", "fill"), hl=hl)
def R_after(dev, hl=False):
    return row(dev, "Traded", SUCC, "2h ago", "You and Colin traded", "Ghalta and Sai for Lathliss · Nov 27. Your collection is updated.", None, clear=True, hl=hl)
def R_marked(dev):
    return row(dev, "Traded by Chris", SUCC, "1d ago", "Chris marked the trade done", "Mark it too once yours are in hand.", ("Mark traded", "fill"), theirs="miku", yours="dina")

def trades_box(dev, rows_html, foot=True):
    ph = dev == "phone"
    tab = lambda t, c, on=False: (f'<span style="display:inline-flex;align-items:center;gap:7px;height:{38 if ph else 40}px;padding:0 {12 if ph else 16}px;border-radius:8px;'
                                  f'{"background:" + ELEV + ";" if on else ""}font:{"600" if on else "400"} {13.5 if ph else 14}px/1 {SANS};color:{ACC if on or t.startswith("Waiting") else MUT}">'
                                  f'{t}<span style="font:400 11.5px/1 {MONO};color:{ACC if on else FAINT}">{c}</span></span>')
    head = (f'<div style="padding:8px"><div style="display:{"flex" if ph else "inline-flex"};justify-content:space-between;padding:3px;border:1px solid {BORDER};border-radius:10px">'
            f'{tab("Waiting on you", 2)}{tab("Your requests", 1)}{tab("Trades", 13, True)}</div></div>')
    f = (f'<div style="display:flex;justify-content:space-between;align-items:center;padding:12px {14 if ph else 18}px;border-top:1px solid {BORDER}">'
         f'<span style="font:500 13.5px/1 {SANS};color:{ACC}">◆ 1 more waiting on you · 8 in all</span>'
         f'<span style="font:500 13.5px/1 {SANS};color:{FG}">Request history ›</span></div>') if foot else ""
    return (f'<section style="border:1px solid {BORDER};border-radius:14px;background:{INSET};overflow:hidden">{head}'
            f'<ul style="margin:0;padding:0">{rows_html}</ul>{f}</section>')

def page_frame(dev, H, inner, toast=""):
    ph = dev == "phone"
    W = 390 if ph else 1300
    if ph:
        top = (f'<div style="height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid {BORDER}">'
               f'<span style="font:700 20px/1 {DISP};color:{FG}"><span style="font:500 8px/1 {MONO};letter-spacing:.3em;color:{FAINT};margin-right:4px">THE</span>99</span>'
               f'<span style="width:30px;height:30px;border-radius:9px;border:1px solid {ACCDIM};display:flex;align-items:center;justify-content:center;font:500 11px/1 {MONO};color:{ACC}">HH</span></div>'
               f'<div style="padding:16px 14px 0"><h1 style="margin:0 0 14px;font:700 22px/1 {DISP};font-variant:small-caps;color:{FG}">Friends</h1>{inner}</div>')
        tabbar = (f'<div style="position:absolute;left:0;right:0;bottom:0;height:64px;border-top:1px solid {BORDER};background:{BG};display:flex;justify-content:space-around;align-items:center">'
                  + "".join(f'<span style="font:400 9.5px/1 {MONO};color:{ACC if t == "Friends" else FAINT}">{t}</span>' for t in ["Home", "Collection", "Commanders", "Decks", "Friends"]) + '</div>')
        tst = f'<div style="position:absolute;left:16px;right:16px;bottom:80px">{toast}</div>' if toast else ""
    else:
        rail = (f'<div style="position:absolute;left:0;top:0;bottom:0;width:72px;border-right:1px solid {BORDER};display:flex;flex-direction:column;align-items:center;padding-top:22px">'
                f'<span style="font:700 22px/1 {DISP};color:{FG}">99</span></div>')
        top = (f'{rail}<div style="position:absolute;left:120px;top:36px;width:668px"><h1 style="margin:0 0 22px;font:700 28px/1 {DISP};font-variant:small-caps;color:{FG}">Friends</h1>{inner}</div>')
        tabbar = ""
        tst = f'<div style="position:absolute;left:calc(50% - 210px);width:420px;bottom:24px">{toast}</div>' if toast else ""
    return f'<div style="position:relative;width:{W}px;height:{H}px;overflow:hidden;border-radius:10px;background:{BG};flex:none">{top}{tabbar}{tst}</div>'

# ---------------- the toast (ToastFrame, center) ----------------
I_CLOSE = svg('<path d="M7 7l10 10M17 7L7 17"/>', 14, 1.8, MUT)
def toast(title, detail="", action="", alert=False):
    bc = f"color-mix(in oklab,{DANGER} 55%,{BS})" if alert else BS
    det = f'<span style="font:400 11px/1.4 {MONO};color:{MUT}">{detail}</span>' if detail else ""
    act = (f'<a href="#" style="flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 12px;font:600 13.5px/1 {SANS};color:{ACC};text-decoration:underline;text-underline-offset:2px">{e(action)}</a>'
           if action and action != "Undoing…" else
           (f'<span style="flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 12px;font:600 13.5px/1 {SANS};color:{FAINT}">Undoing…</span>' if action else ""))
    return (f'<div role="{"alert" if alert else "status"}" style="display:flex;align-items:center;gap:14px;padding:4px 6px 4px 16px;border-radius:10px;border:1px solid {bc};'
            f'background:{ELEV};box-shadow:0 12px 40px rgba(0,0,0,.5)">'
            f'<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;padding:8px 0"><span style="font:400 13.5px/1.35 {SANS};color:{FG}">{title}</span>{det}</span>'
            f'{act}<a href="#" aria-label="Close" style="flex:none;width:36px;height:36px;display:flex;align-items:center;justify-content:center">{I_CLOSE}</a></div>')

T_SAVED = ("Saved. 2 added, 1 removed.", "Trade with Colin", "Undo")
T_SKIP = ("Saved. 2 added.", "Lathliss skipped: it’s not in your collection.", "Undo")
T_UNDOING = ("Saved. 2 added, 1 removed.", "Trade with Colin", "Undoing…")
T_UNDONE = ("Undone. Your collection is as it was.", "", "")
T_FAIL = ("We couldn’t undo that.", "Check History before you try again.", "History")

# ---------------- boards ----------------
def note(t): return t

PH_H = 844
s_cols = (col("PHONE · READY", conf_frame("phone"), "Pre-filled from the trade. Rows read only: printing and finish come from the giver’s spare row. One Confirm for your side.")
          + col("PHONE · CONFIRMING", conf_frame("phone", "busy"), "Confirm holds “Updating…” and both presses lock until the write answers. The sheet closes on success and the toast takes over.")
          + col("PHONE · THE WRITE FAILED", conf_frame("phone", "failed"), "Nothing was written. The note gives way to the alert, and Confirm becomes Try again."))
add("S1-Phone.dc.html", "S1 · Phone: the confirm sheet", 3 * 390 + 2 * 60 + 128, 1100,
    board("The confirm sheet, phone", KICK,
          "Opens from the Traded row’s Update collection, from the Traded trade sheet, or right after your Mark traded completes the trade. Bottom sheet with the shared grabber.", s_cols, 3 * 390 + 2 * 60 + 128))

d_cols = (col("DESKTOP · READY", conf_frame("desk"), "The app’s 520px dialog over the page: same head, same rows, presses right-aligned (Not now, Confirm).")
          + col("DESKTOP · THE WRITE FAILED", conf_frame("desk", "failed"), ""))
add("S2-Desktop.dc.html", "S2 · Desktop: the confirm dialog", 2 * 1300 + 60 + 128, 1060,
    board("The confirm dialog, desktop", KICK, "Same content and states as the phone. Escape, the ✕, Not now and a press outside write nothing.", d_cols, 2 * 1300 + 60 + 128))

# toasts over the Trades list (the row behind already shows its after state)
def t_ph(t, behind):
    return page_frame("phone", 560, trades_box("phone", behind, foot=False), toast(*t[:2], t[2], alert=(t is T_FAIL)))
after_rows_ph = R_after("phone") + R_marked("phone")
before_rows_ph = R_before("phone") + R_marked("phone")
t_cols = (col("PHONE · RECEIPT", t_ph(T_SAVED, after_rows_ph), "Five seconds, held on hover and focus, ✕ or swipe ends it (TOAST_MS). The row behind is already in its after state.")
          + col("PHONE · A GIVEN CARD WAS SKIPPED", t_ph(T_SKIP, after_rows_ph), "Edge case, drawn light: the sheet looked the same. The detail line names the skip; the count leaves it out.")
          + col("PHONE · UNDOING", t_ph(T_UNDOING, after_rows_ph), "Undo reverses the whole confirm: removed cards back, added cards dropped. The clock holds while it runs.")
          + col("PHONE · UNDONE", t_ph(T_UNDONE, before_rows_ph), "The row goes back to Update collection, so the reader can confirm again later.")
          + col("PHONE · UNDO FAILED", t_ph(T_FAIL, after_rows_ph), "An alert, so it stays until closed (walkthrough 12.11). Undo gives way to History, as I got it’s failed undo."))
add("T1-Toast-Phone.dc.html", "T1 · Phone: the receipt toast and Undo", 5 * 390 + 4 * 60 + 128, 900,
    board("The receipt toast with Undo, phone", KICK, "The shared center toast (ToastFrame). Title says what changed, the mono line says which trade.", t_cols, 5 * 390 + 4 * 60 + 128))

def t_dk(t, behind):
    return page_frame("desk", 560, trades_box("desk", behind, foot=False), toast(*t[:2], t[2], alert=(t is T_FAIL)))
after_rows_dk = R_after("desk") + R_marked("desk")
td_cols = (col("DESKTOP · RECEIPT", t_dk(T_SAVED, after_rows_dk), "")
           + col("DESKTOP · A GIVEN CARD WAS SKIPPED", t_dk(T_SKIP, after_rows_dk), "")
           + col("DESKTOP · UNDONE", t_dk(T_UNDONE, R_before("desk") + R_marked("desk")), "")
           + col("DESKTOP · UNDO FAILED", t_dk(T_FAIL, after_rows_dk), ""))
add("T2-Toast-Desktop.dc.html", "T2 · Desktop: the receipt toast and Undo", 2 * 1300 + 60 + 128, 1560,
    board("The receipt toast with Undo, desktop", KICK, "Bottom centre, 420px, as every center toast. Undoing draws as on the phone.", td_cols, 2 * 1300 + 60 + 128))

# rows
def rows_col(dev, title, rows, H, txt):
    return col(title, page_frame(dev, H, trades_box(dev, rows)), txt)
DAY3 = ("Nov 24")
r_cols = (rows_col("phone", "PHONE · BEFORE YOU CONFIRM", R_before("phone", True) + R_marked("phone"), 520,
                   "Both marked it, you haven’t confirmed. Waits on you: sorts with the waiting rows, no ✕. Update collection opens the sheet.")
          + rows_col("phone", "PHONE · AFTER YOU CONFIRM", R_after("phone", True) + R_marked("phone"), 520,
                     "The line says it’s done; ✕ clears it, as every ended trade. Nothing says whether Colin has confirmed: that’s Colin’s collection.")
          + rows_col("phone", "PHONE · COLLAPSED, 3 DAYS ON", R_marked("phone") + row_collapsed("phone", True, hl=True)
                     + row_collapsed("phone", True, "Peter", "Miku for Dina", "Nov 22") , 560,
                     "Three days after the trade reached Traded, the row folds to one 44px line: tick, who, when, ✕. Order is unchanged.")
          + rows_col("phone", "PHONE · COLLAPSED, NOT CONFIRMED", R_marked("phone") + row_collapsed("phone", False, hl=True)
                     + row_collapsed("phone", True, "Peter", "Miku for Dina", "Nov 22"), 560,
                     "A player who never confirmed still folds, but keeps Update collection in place of ✕, so the step is never lost."))
add("R1-Rows-Phone.dc.html", "R1 · Phone: Traded rows, before, after, collapsed", 4 * 390 + 3 * 60 + 128, 900,
    board("Traded rows, phone", KICK, "Friends › Trades and the friend page’s Trades with Colin draw the same rows (trade-rows.tsx). The highlighted row is the one that changed.", r_cols, 4 * 390 + 3 * 60 + 128))

rd_cols = (rows_col("desk", "DESKTOP · BEFORE YOU CONFIRM", R_before("desk", True) + R_marked("desk"), 300, "")
           + rows_col("desk", "DESKTOP · AFTER YOU CONFIRM", R_after("desk", True) + R_marked("desk"), 300, "")
           + rows_col("desk", "DESKTOP · COLLAPSED, 3 DAYS ON", R_marked("desk") + row_collapsed("desk", True, hl=True) + row_collapsed("desk", True, "Peter", "Miku for Dina", "Nov 22"), 300,
                      "On desktop the folded line has room for what was traded.")
           + rows_col("desk", "DESKTOP · COLLAPSED, NOT CONFIRMED", R_marked("desk") + row_collapsed("desk", False, hl=True) + row_collapsed("desk", True, "Peter", "Miku for Dina", "Nov 22"), 300, ""))
add("R2-Rows-Desktop.dc.html", "R2 · Desktop: Traded rows, before, after, collapsed", 2 * 1300 + 60 + 128, 1000,
    board("Traded rows, desktop", KICK, "Same four states. The press sits at the row’s end, as Mark traded does today.", rd_cols, 2 * 1300 + 60 + 128))

# the Traded trade sheet's foot (T9), before and after
def t9_foot(dev, confirmed):
    ph = dev == "phone"
    g = G["phone" if ph else "desk"]
    line = "Traded Nov 27. Your collection is updated." if confirmed else "Traded Nov 27. Your collection hasn’t changed yet."
    press = (f'<a href="#" style="display:inline-flex;align-items:center;font:500 14px/1 {SANS};color:{ACC};text-decoration:none">Propose a new trade</a>' if confirmed else
             f'{btn("Update collection", "fill", 44 if ph else 36)}<a href="#" style="display:inline-flex;align-items:center;font:500 14px/1 {SANS};color:{ACC};text-decoration:none">Propose a new trade</a>')
    box = (f'<section style="border:1px solid {BORDER};border-radius:12px;background:{INSET};overflow:hidden">'
           f'<div style="display:flex;align-items:center;gap:14px;height:{g["box_head"]}px;padding:0 {g["cell_px"] + 4}px;border-bottom:1px solid {BORDER}">{DIAMOND}'
           f'<h3 style="margin:0;font:700 {g["box_title"]}px/1 {DISP};font-variant:small-caps;color:{FG}">Traded</h3></div>'
           f'<div style="display:grid;grid-template-columns:1fr 1fr">'
           f'<div style="padding:14px {g["cell_px"]}px 12px;display:flex;flex-direction:column;gap:8px"><span style="{LBL}">From Colin</span><div style="display:flex;gap:8px">{card_img("ghalta", g["thumb"])}{card_img("sai", g["thumb"])}</div></div>'
           f'<div style="padding:14px {g["cell_px"]}px 12px;display:flex;flex-direction:column;gap:8px;border-left:1px solid {BORDER}"><span style="{LBL}">From you</span><div style="display:flex;gap:8px">{card_img("lathliss", g["thumb"])}</div></div></div>'
           f'<div style="display:flex;flex-direction:{"column" if ph else "row"};align-items:{"flex-start" if ph else "center"};gap:12px 18px;padding:14px {g["cell_px"]}px;border-top:1px solid {BORDER}">'
           f'<p style="margin:0;flex:1;font:400 14px/1.5 {SANS};color:{BODY}">{line}</p><div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">{press}</div></div></section>')
    return frame("phone" if ph else "desk", 560 if ph else 560, box)
f_cols = (col("PHONE · TRADED, NOT CONFIRMED", t9_foot("phone", False), "The sheet’s foot carries the same press. It closes the trade sheet and opens the confirm in its place.")
          + col("PHONE · TRADED, CONFIRMED", t9_foot("phone", True), "tradedFoot’s old “stays as it is until you change it” is no longer true, so it changes.")
          + col("DESKTOP · TRADED, NOT CONFIRMED", t9_foot("desk", False), ""))
add("F1-Trade-Sheet.dc.html", "F1 · The Traded trade sheet’s foot", 2 * 390 + 1300 + 2 * 60 + 128, 820,
    board("The Traded trade sheet’s foot", KICK, "T9 today says your collection stays as it is. It now points to the confirm until you’ve done it.", f_cols, 2 * 390 + 1300 + 2 * 60 + 128))


# ---------------- Request history › Trades (Hugh R1 note: a permanent record) ----------------
def hist_frame(dev, H, rows_html):
    ph = dev == "phone"
    seg = lambda t, on=False: (f'<span style="flex:1;display:flex;align-items:center;justify-content:center;height:{40 if ph else 36}px;border-radius:8px;'
                               f'{"background:" + ELEV + ";" if on else ""}font:{"600" if on else "400"} 14px/1 {SANS};color:{FG if on else MUT}">{t}</span>')
    inner = (f'<p style="margin:0;font:400 14px/1 {SANS};color:{MUT}">‹ Friends</p>'
             f'<h1 style="margin:14px 0 0;font:700 {24 if ph else 28}px/1.1 {DISP};font-variant:small-caps;color:{FG}">Request history</h1>'
             f'<p style="margin:4px 0 0;font:400 13px/1.5 {SANS};color:{MUT}">Every spare you’ve asked for or offered, and every one asked of you or offered to you. Newest first.</p>'
             f'<div style="margin-top:18px;display:flex;padding:3px;border:1px solid {BS};border-radius:10px">{seg("From you")}{seg("To you")}{seg("Trades", True)}</div>'
             f'<section style="margin-top:18px;border:1px solid {BORDER};border-radius:14px;background:{INSET};overflow:hidden"><ul style="margin:0;padding:0">{rows_html}</ul></section>')
    W = 390 if ph else 1300
    if ph:
        top = (f'<div style="height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid {BORDER}">'
               f'<span style="font:700 20px/1 {DISP};color:{FG}"><span style="font:500 8px/1 {MONO};letter-spacing:.3em;color:{FAINT};margin-right:4px">THE</span>99</span>'
               f'<span style="width:30px;height:30px;border-radius:9px;border:1px solid {ACCDIM};display:flex;align-items:center;justify-content:center;font:500 11px/1 {MONO};color:{ACC}">HH</span></div>'
               f'<div style="padding:22px 16px 0">{inner}</div>')
    else:
        top = (f'<div style="position:absolute;left:0;top:0;bottom:0;width:72px;border-right:1px solid {BORDER};display:flex;justify-content:center;padding-top:22px;box-sizing:border-box">'
               f'<span style="font:700 22px/1 {DISP};color:{FG}">99</span></div><div style="position:absolute;left:290px;top:36px;width:720px">{inner}</div>')
    return f'<div style="position:relative;width:{W}px;height:{H}px;overflow:hidden;border-radius:10px;background:{BG};flex:none">{top}</div>'

def hist_rows(dev):
    return (row(dev, "Countered", ACC, "5h ago", "Peter countered your trade", "Now Miku for your Dina and Zada · 9 days left", ("See the counter ›", "link"), diamond=True, theirs="miku", yours="dina")
            + row(dev, "Traded", SUCC, "Nov 27", "You and Colin traded", "Ghalta and Sai for Lathliss · Nov 27. Your collection hasn’t changed yet.", ("Update collection", "fill"), hl=True)
            + row(dev, "Traded", SUCC, "Nov 22", "You and Chris traded", "Miku for Dina · Nov 22. Your collection is updated.", ("Open ›", "link"), theirs="miku", yours="dina", hl=True)
            + row(dev, "Declined", FAINT, "Nov 18", "Max declined your trade", "Nothing else changes.", ("Open ›", "link"), theirs="sai", yours="lathliss", hl=True))

h_cols = (col("PHONE · REQUEST HISTORY › TRADES", hist_frame("phone", 1000, hist_rows("phone")),
              "Every trade you were part of, for all time, newest first, whether or not you cleared it on Friends. No ✕ here: this page is the record. Rows stay full height; nothing folds.")
          + col("DESKTOP · REQUEST HISTORY › TRADES", hist_frame("desk", 800, hist_rows("desk")),
                "Highlighted rows were cleared or folded on Friends and still read in full here. Every row opens its trade sheet; a Traded row you haven’t confirmed keeps Update collection."))
add("H1-History.dc.html", "H1 · Request history keeps every trade", 390 + 1300 + 60 + 128, 1300,
    board("Request history keeps every trade", KICK,
          "Hugh’s R1 note: history is the permanent record of offers, requests and trades. ✕ dismisses from the Friends pages only. Asks and offers already persist after ✕; trades now do too.", h_cols, 390 + 1300 + 60 + 128))

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
M = lambda s: f'<span style="font-family:{MONO}">{s}</span>'
CALLS = [
 ("C1", "<b>When it opens.</b> A trade reaches Traded when the second player marks it. For that player, Mark traded writes the mark and opens the confirm at once. The first player meets it as their row’s Update collection (and the Traded trade sheet’s foot). Each side has its own sheet."),
 ("C2", "<b>The sheet.</b> Head: TRADE WITH COLIN · NOV 27, title Update your collection, ✕. Two lists: Add to your collection (the cards you received) and Remove from your collection (the cards you gave), each with its count. Rows read only: art, name, then set · number · finish in mono, and +1 or −1."),
 ("C3", "<b>Printing and finish.</b> Added cards take the printing and finish from the giver’s spare row. Removed cards are your own spare copy (the one that made it a spare), so a deck’s copy is never touched."),
 ("C4", "<b>One Confirm, your side only.</b> Not now and Confirm. Confirm writes your collection at once and never waits on Colin. One line under the lists says so: “Only your collection changes.” Busy: Updating…, both presses locked. Failure: alert in the sheet, nothing written, Try again."),
 ("C5", "<b>A given card you no longer own is skipped.</b> No up-front row state: the sheet looks the same. The receipt’s detail line names it: “Lathliss skipped: it’s not in your collection.”"),
 ("C6", "<b>The receipt is the shared center toast</b> with Undo (TOAST_MS, held on hover and focus, ✕ and swipe). Undo reverses the whole confirm in place: Undoing…, then “Undone. Your collection is as it was.” and the row goes back to Update collection. A failed undo is an alert that points to History. After the toast, scan or manual add is the correction."),
 ("C7", "<b>Traded row, before you confirm:</b> kicker TRADED, “You and Colin traded”, line “Update your collection to match.”, filled Update collection where Mark traded sits. It waits on you (sorts first, counts in Waiting on you) and has no ✕."),
 ("C8", "<b>After you confirm:</b> the line becomes “Ghalta and Sai for Lathliss · Nov 27. Your collection is updated.” and ✕ clears it. The row never says whether Colin has confirmed."),
 ("C9", "<b>Collapse.</b> Three days after the trade reached Traded, the row folds to one 44px line: ✓, “Traded with Colin”, the cards (desktop only) and the day, ✕. Not confirmed yet, it still folds but keeps Update collection › in place of ✕. Order in the list is unchanged."),
 ("C10", "<b>The Traded trade sheet</b> (T9) foot: “Your collection hasn’t changed yet.” with Update collection, then “Your collection is updated.” after. Update collection closes the trade sheet and opens the confirm in its place."),
 ("C11", "<b>Request history is the record</b> (Hugh R1 note). Its Trades tab lists every trade you were part of, for all time, cleared on Friends or not, with no ✕. ✕ and folding are for the Friends pages (Friends › Trades and Trades with Colin); history rows stay full and open their trade sheet. Asks and offers already persist after ✕."),
]
COPY = [
 ("tradeCopy.confirm.eyebrow (NEW)", "Trade with Colin · Nov 27", "sheet eyebrow, uppercase by CSS"),
 ("tradeCopy.confirm.title (NEW)", "Update your collection", "sheet title"),
 ("tradeCopy.confirm.addHead (NEW)", "Add to your collection", "list label"),
 ("tradeCopy.confirm.removeHead (NEW)", "Remove from your collection", "list label"),
 ("tradeCopy.confirm.count(n) (NEW)", "1 card / 2 cards", "beside each label"),
 ("tradeCopy.confirm.printing (NEW)", "Rivals of Ixalan · #130 · Nonfoil", "row sub line"),
 ("tradeCopy.confirm.only (NEW)", "Only your collection changes.", "under the lists"),
 ("tradeCopy.confirm.confirm / busy / notNow (NEW)", "Confirm / Updating… / Not now", "foot presses"),
 ("tradeCopy.confirm.failedTitle / Body (NEW)", "We couldn’t update your collection. / Nothing changed. Try again.", "alert; Confirm reads Try again"),
 ("tradeCopy.confirm.saved(a, r) (NEW)", "Saved. 2 added, 1 removed.", "toast title; a part drops at 0"),
 ("tradeCopy.confirm.which(f) (NEW)", "Trade with Colin", "toast detail"),
 ("tradeCopy.confirm.skipped(card) (NEW)", "Lathliss skipped: it’s not in your collection.", "toast detail when a given card was skipped; 2+: “2 cards skipped: they’re not in your collection.”"),
 ("tradeCopy.confirm.undo / undoing (NEW)", "Undo / Undoing…", "toast action"),
 ("tradeCopy.confirm.undone (NEW)", "Undone. Your collection is as it was.", "toast, no action"),
 ("tradeCopy.confirm.undoFailed (NEW)", "We couldn’t undo that. / Check History before you try again.", "alert toast, History link"),
 ("tradeCopy.row.update (NEW)", "Update collection", "row press, sheet foot press"),
 ("tradeCopy.row.updateLine (NEW)", "Update your collection to match.", "row line before confirm"),
 ("tradeCopy.row.tradedLine (CHANGED)", "Ghalta and Sai for Lathliss · Nov 27. Your collection is updated.", "was “Your collection stays as it is.”"),
 ("tradeCopy.row.folded(f) (NEW)", "Traded with Colin", "collapsed row; then cards (desktop) and day"),
 ("tradeCopy.row.updateFolded (NEW)", "Update collection ›", "collapsed row, not confirmed"),
 ("tradeCopy.tradedFoot (CHANGED)", "Traded Nov 27. Your collection hasn’t changed yet. / …is updated.", "trade sheet foot, before / after"),
]
QS_HEAD = "All answered 2026-12-04: approved R1 with Q1–Q3 as recommended, Q4 Friends pages only."
QS = [
 ("Q1", "Collapse after 3 days from Traded? (rec: 3, counted from the second mark, the same for both players)."),
 ("Q2", "Does History list the confirm as one entry, “Trade with Colin”? (rec: yes, so the reader can see what changed, but with no revert past the toast, per your ruling)."),
 ("Q3", "An unconfirmed Traded row counts in Waiting on you? (rec: yes until it folds; folded rows stop counting)."),
 ("Q4", "Fold in Request history too? Answered: Friends pages only (Friends › Trades and Trades with Colin). History keeps full rows."),
]
ENG = [
 "Trade cards hold only an oracle id today (trade-reads.ts TradeCard). Snapshot each card’s printing and finish from the giver’s spare row when the trade is accepted, since a giver who confirms first removes that very row.",
 "One write per side: per-side confirmed_at on the trade; the write and its undo run as one collection write, like an upload entry.",
 "Rows need the reader’s confirmed state and the traded date for the fold.",
 "Request history’s Trades tab reuses loadTradeRows, which drops trades the reader cleared (proposer/recipient_cleared_at). History needs its own read: every trade, cleared or not, paged 30 at a time like the request tabs, rendered without ✕.",
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 12.5px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
h2 = lambda t, m=0: f'<h2 style="margin:{m}px 0 14px;font:700 22px/1.3 {SANS}">{t}</h2>'
ul = lambda items: f'<ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">' + "".join(li(i) for i in items) + "</ul>"
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1660px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · {KICK} · APPROVED</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">Confirm a trade into your collection</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1300px">Today, once both players mark a trade Traded, nothing changes in either collection. '
        f'Each player now gets a confirm sheet, pre-filled from the trade, that adds what they received and removes what they gave, with a toast Undo. Traded rows say whether you’ve done it and fold after three days. '
        f'Files when approved: {M("design/design_handoff_the99_friend_trades/addendum-trade-confirm/")}.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div>{h2("Calls")}<ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul>{h2("Questions", 24)}<p style="margin:0 0 12px;font:500 14px/1.5 {SANS};color:{SUCC}">{QS_HEAD}</p>' + ul([f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}' for k, t in QS])
        + f'{h2("For engineering", 24)}' + ul(ENG) +
        f'</div><div>{h2("Copy (for /copy-review)")}<table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'{h2("Boards", 28)}' + ul(["S1 phone sheet: ready, confirming, failed", "S2 desktop dialog: ready, failed",
                                   "T1 / T2 receipt toast: saved, skipped, undoing, undone, undo failed",
                                   "R1 / R2 Traded rows: before, after, collapsed, collapsed not confirmed",
                                   "F1 the Traded trade sheet’s foot, before and after", "H1 Request history keeps every trade (R1 note)"]) + "</div></div></div>")
add("Main.dc.html", "Main · calls, copy, questions · R1", 1800, 1900, main)

layout = ["Main.dc.html", "S1-Phone.dc.html", "S2-Desktop.dc.html", "T1-Toast-Phone.dc.html", "T2-Toast-Desktop.dc.html",
          "R1-Rows-Phone.dc.html", "R2-Rows-Desktop.dc.html", "F1-Trade-Sheet.dc.html", "H1-History.dc.html"]
boards, order, y = {}, [], 0
for name in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": 0, "y": y, "w": w, "h": h, "title": title}; order.append(name)
    y += h + 100
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T15:00:00Z"}, "title": "Trade confirm sheet and Traded rows", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
