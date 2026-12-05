# LG: larger card previews in the confirm sheet, R1 (2026-12-05). Reuses gen.py's shells; writes a NEW canvas root.
# python3 gen_lg.py <root> --files  -> <root>/project/*.dc.html + canvas.json
import os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
_root = sys.argv[1]
sys.argv[1] = tempfile.mkdtemp()
exec(open(os.path.join(HERE, "gen.py")).read())
sys.argv[1] = _root
ROOT = _root
P = os.path.join(ROOT, "project"); os.makedirs(P, exist_ok=True)
BOARDS.clear()
KICK = "CONFIRM CARD PREVIEWS · R1 · 2026-12-05"

# set code, number, finish (fixture). None = a name-only holding (no printing).
PR = {"ghalta": ("RIX", "130", "nonfoil"), "sai": ("ORI", "76", "foil"), "lathliss": ("M19", "149", "nonfoil"),
      "miku": ("FDN", "112", "nonfoil"), "ashling": ("LRW", "248", "foil"), "gisa": ("C14", "26", "nonfoil"),
      "zada": ("BFZ", "160", "nonfoil"), "killian": ("SLD", "331", "etched"), "dina": None}
GLINT = ('<svg width="12" height="12" viewBox="0 0 16 16" style="display:block;flex:none" aria-hidden="true"><defs><linearGradient id="fg{i}" x1="0" y1="0" x2="1" y2="1">'
         '<stop offset="24%" stop-color="#FF8CC6"/><stop offset="38%" stop-color="#FFD66E"/><stop offset="50%" stop-color="#8FEBD2"/><stop offset="62%" stop-color="#8CB4FF"/><stop offset="76%" stop-color="#C79BFF"/></linearGradient></defs>'
         '<path d="M8 .5C9.2 4.9 11.1 6.8 15.5 8C11.1 9.2 9.2 11.1 8 15.5C6.8 11.1 4.9 9.2 .5 8C4.9 6.8 6.8 4.9 8 .5Z" fill="url(#fg{i})"/></svg>')
_gi = [0]
def glint():
    _gi[0] += 1
    return GLINT.replace("{i}", str(_gi[0]))

def tile(k, sign):
    name = C[k][0]
    p = PR[k]
    line = "No set listed" if p is None else f"{p[0]} · #{p[1]}"
    foil = p is not None and p[2] != "nonfoil"
    col_ = SUCC if sign == "+" else MUT
    return (f'<li style="list-style:none;display:flex;flex-direction:column;gap:7px;min-width:0">'
            f'<span style="position:relative;display:block;width:100%;aspect-ratio:63/88;border-radius:4.5%/3.2%;overflow:hidden;border:1px solid {BORDER};box-sizing:border-box;background:{SUNK}">'
            f'<img src="{src(k)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block"></span>'
            f'<span style="display:flex;flex-direction:column;gap:3px;min-width:0">'
            f'<span style="font:500 12.5px/1.25 {SANS};color:{FG};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{e(name)}</span>'
            f'<span style="display:flex;align-items:center;gap:5px;min-width:0">'
            f'<span style="font:400 10.5px/1.3 {MONO};color:{FAINT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">{line}</span>'
            f'{glint() if foil else ""}<span style="flex:1"></span>'
            f'<span style="flex:none;font:600 11.5px/1 {MONO};font-variant-numeric:tabular-nums;color:{col_}">{"+1" if sign == "+" else "−1"}</span></span></span></li>')

def conf_section(dev, label, keys, sign):
    ph = dev == "phone"
    cnt = "1 card" if len(keys) == 1 else f"{len(keys)} cards"
    return (f'<section style="display:flex;flex-direction:column">'
            f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding-bottom:10px">'
            f'<h3 style="margin:0;{LBL}">{e(label)}</h3><span style="{NOTE};color:{FAINT}">{cnt}</span></div>'
            f'<ul style="margin:0;padding:0;display:grid;grid-template-columns:repeat({3 if ph else 4},minmax(0,1fr));column-gap:12px;row-gap:16px">'
            f'{"".join(tile(k, sign) for k in keys)}</ul></section>')

def lists(dev, add_, rem_):
    ph = dev == "phone"
    return (conf_section(dev, "Add to your collection", add_, "+") + f'<div style="height:{22 if ph else 24}px"></div>'
            + conf_section(dev, "Remove from your collection", rem_, "-"))

def foot(dev):
    ph = dev == "phone"
    h = 46 if ph else 40
    return (f'<div style="padding:{12 if ph else 14}px {20 if ph else 24}px {26 if ph else 20}px;border-top:1px solid {BORDER};background:{SURF}">'
            f'<p style="margin:0 0 12px;font:400 13px/1.5 {SANS};color:{MUT}">Only your collection changes.</p>'
            f'<div style="display:flex;align-items:center;gap:10px;{"" if ph else "justify-content:flex-end"}">{btn("Not now", "line", h)}{btn("Confirm", "fill", h, ph)}</div></div>')

def scroll_body(dev, inner, H=None, shift=0, fade_top=False, fade_bot=False):
    ph = dev == "phone"
    pad = f'{16 if ph else 18}px {20 if ph else 24}px {18 if ph else 20}px'
    if H is None:
        return f'<div style="padding:{pad}">{inner}</div>'
    fades = ""
    if fade_top:
        fades += f'<div style="position:absolute;left:0;right:0;top:0;height:28px;background:linear-gradient({SURF},transparent)"></div>'
    if fade_bot:
        fades += f'<div style="position:absolute;left:0;right:0;bottom:0;height:36px;background:linear-gradient(transparent,{SURF})"></div>'
    bar_h = 90
    bar_top = 6 if shift == 0 else H - bar_h - 6
    bar = f'<div style="position:absolute;right:4px;top:{bar_top}px;width:3px;height:{bar_h}px;border-radius:2px;background:{BS}"></div>'
    return (f'<div style="position:relative;height:{H}px;overflow:hidden">'
            f'<div style="padding:{pad};{"" if shift == 0 else f"position:absolute;left:0;right:0;bottom:0"}">{inner}</div>{fades}{bar}</div>')

def frame_(dev, body, H_body=None):
    if dev == "phone":
        W, H = 390, 844
        bg = f'<img src="{src("bg-phone")}" alt="" style="position:absolute;left:0;top:0;width:390px;height:500px;display:block">'
        sheet = (f'<div role="dialog" aria-label="Update your collection" style="position:absolute;left:0;right:0;bottom:0;border-radius:16px 16px 0 0;'
                 f'border-top:1px solid {BS};background:{SURF};box-sizing:border-box;overflow:hidden">{conf_head(dev)}{body}{foot(dev)}</div>')
    else:
        W, H = 1300, 900
        bg = f'<img src="{src("bg-desk")}" alt="" style="position:absolute;left:0;top:0;width:1300px;height:1000px;display:block">'
        sheet = (f'<div role="dialog" aria-label="Update your collection" style="position:absolute;left:390px;width:520px;top:{64 if H_body else 120}px;border-radius:14px;'
                 f'border:1px solid {BS};background:{SURF};box-shadow:0 24px 60px rgba(0,0,0,.55);box-sizing:border-box;overflow:hidden">{conf_head(dev)}{body}{foot(dev)}</div>')
    return (f'<div style="position:relative;width:{W}px;height:{H}px;overflow:hidden;border-radius:10px;background:{BG};flex:none">{bg}'
            f'<div style="position:absolute;inset:0;background:rgba(8,6,4,.66)"></div>{sheet}</div>')

A2, R1_ = ["ghalta", "sai"], ["lathliss"]
A7, R2_ = ["ghalta", "sai", "miku", "ashling", "gisa", "zada", "killian"], ["lathliss", "dina"]
# phone: 844 - top gap 48 - head 79 - foot 132 = 585 body
PH_BODY = 585
DK_BODY = 900 - 64 * 2 - 79 - 120
s_cols = (col("PHONE · 2 IN, 1 OUT", frame_("phone", scroll_body("phone", lists("phone", A2, R1_))),
              "Three to a row, each card 109px wide: the art, frame and set symbol read at a glance. Under it, the name, then set code · number in mono, the foil glint when it’s foil, and +1 or −1.")
          + col("PHONE · 7 IN, 2 OUT, OPENED", frame_("phone", scroll_body("phone", lists("phone", A7, R2_), PH_BODY, 0, False, True)),
                "The sheet stops 48px under the status bar. Head and foot stay pinned; the lists scroll between them, with a fade at the cut edge.")
          + col("PHONE · 7 IN, 2 OUT, SCROLLED", frame_("phone", scroll_body("phone", lists("phone", A7, R2_), PH_BODY, 1, True, False)),
                "Scrolled to the end. Dina is a name-only holding: the card’s own image, and “No set listed” where the printing goes (Q1)."))
add("S1-Phone.dc.html", "S1 · Phone: card previews in the confirm sheet", 3 * 390 + 2 * 60 + 128, 1120,
    board("Card previews in the confirm sheet, phone", KICK,
          "Each list becomes a grid of whole cards in place of the 30px thumbnail rows. Everything else in the sheet is as approved.", s_cols, 3 * 390 + 2 * 60 + 128))

d_cols = (col("DESKTOP · 2 IN, 1 OUT", frame_("desk", scroll_body("desk", lists("desk", A2, R1_))),
              "Four to a row in the 520px dialog, each card 109px wide, the same size as the phone.")
          + col("DESKTOP · 7 IN, 2 OUT", frame_("desk", scroll_body("desk", lists("desk", A7, R2_), DK_BODY, 0, False, True), True),
                "The dialog grows to 64px from the window’s top and bottom, then its lists scroll with head and foot pinned."))
add("S2-Desktop.dc.html", "S2 · Desktop: card previews in the confirm dialog", 2 * 1300 + 60 + 128, 1160,
    board("Card previews in the confirm dialog, desktop", KICK, "Same tiles and rules as the phone.", d_cols, 2 * 1300 + 60 + 128))

CALLS = [
 ("L1", "<b>Whole cards, in a grid.</b> Add to your collection and Remove from your collection each become a grid of card images (63:88, the app’s card radius), in place of today’s 30px art-crop rows. Phone: 3 to a row; desktop dialog: 4 to a row. Cards are 109px wide at both."),
 ("L2", "<b>The image is the printing’s own card image</b> (printings.image_uri, the card’s image_uri when the printing has none), so set symbol, frame and art show what you’re getting. Foil and etched draw the shipped FoilMark glint (12px) on the line; nonfoil draws nothing."),
 ("L3", "<b>Under each card:</b> the name (12.5px, one line, truncates), then set code · number in mono and the sign, +1 in success or −1 in muted. The full set name and finish move to the spoken name: “Ghalta, Primal Hunger, Rivals of Ixalan #130, nonfoil, add one copy.”"),
 ("L4", "<b>Never a blank card.</b> No printing image → the card’s own image; no image at all → the card-shaped sunken well with the name in it (the app’s missing-art tile). A name-only holding (no set, no number) reads “No set listed” (Q1)."),
 ("L5", "<b>Many cards.</b> The sheet grows to 48px below the top on the phone, 64px from the window edges on desktop; then head and foot stay pinned and the lists scroll between them, with a fade at the cut edge. “Only your collection changes.” moves into the pinned foot, above Not now / Confirm."),
 ("L6", "<b>Unchanged:</b> head, sections and counts, read-only (tiles aren’t presses), busy, failed alert, the receipt toast and Undo, the rows and the D7 one-sided flow. Loading keeps its blank well, now one tile row tall."),
]
QS = [("Q1", "A name-only holding’s line reads “No set listed”. Answered 2026-12-05: approved R1 as recommended.")]
ENG = [
 "Your screenshot’s Remove rows (no art, “· # · Nonfoil”) were name-only holdings. #3692 (Dec 4, on staging and production) already draws those with the card’s own art and the finish alone; if you still see it after a refresh, it’s a build bug to send back.",
 "PreviewLine.art today is the art crop (printings.art_crop_uri). The tiles need the card image: add printings.image_uri with cards.image_uri as fallback to loadFaces.",
 "Copy: tradeCopy.confirm.printing / printingNoNumber move to the tile’s aria-label; new printingShort(setCode, number) for the visible line; new noSet “No set listed”.",
]
COPY = [
 ("tradeCopy.confirm.printingShort (NEW)", "RIX · #130", "tile line, set code uppercase"),
 ("tradeCopy.confirm.noSet (NEW)", "No set listed", "tile line, name-only holding (Q1)"),
 ("tradeCopy.confirm.tileAria (NEW)", "Ghalta, Primal Hunger, Rivals of Ixalan #130, nonfoil, add one copy", "spoken name per tile; uses printing + plusAria/minusAria"),
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 12.5px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1660px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · {KICK} · APPROVED</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">Bigger cards in Update your collection</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1300px">Hugh: seeing larger card previews is more helpful when updating. '
        f'The confirm sheet’s lists become grids of whole cards, so you can see the printing you’re adding or removing. '
        f'Files when approved: {M("design/design_handoff_the99_friend_trades/addendum-confirm-previews/")}.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div>{h2("Calls")}' + ul([f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}' for k, t in CALLS])
        + f'{h2("Question (answered)", 24)}' + ul([f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}' for k, t in QS])
        + f'</div><div>{h2("From your screenshot, and for engineering")}' + ul(ENG)
        + f'{h2("Copy (for /copy-review)", 24)}<table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        + f'{h2("Boards", 28)}' + ul(["S1 phone: 2 in 1 out, 7 in 2 out opened and scrolled", "S2 desktop: 2 in 1 out, 7 in 2 out"]) + "</div></div></div>")
add("Main.dc.html", "Main · calls, copy, question · R1", 1800, 1250, main)

layout = ["Main.dc.html", "S1-Phone.dc.html", "S2-Desktop.dc.html"]
boards, order, y = {}, [], 0
for name in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": 0, "y": y, "w": w, "h": h, "title": title}; order.append(name)
    y += h + 100
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T15:00:00Z"}, "title": "Card previews in the trade confirm", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
