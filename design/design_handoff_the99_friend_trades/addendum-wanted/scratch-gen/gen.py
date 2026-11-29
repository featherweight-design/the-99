# Friend trades: the wanted mark on the friend's side of the trade picker, R1 (2026-11-29).
# python3 gen.py <root> --files  -> <root>/project/*.dc.html + canvas.json (art at <root>/project/art/*.jpg)
# head.py = approved picker-search generator (unchanged); promised.py = the approved promised addendum's helpers
# (friend-trades-promised/scratch-gen/gen.py lines 11-164, unchanged). Below: this addendum on top of both.
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "head.py")).read())
exec(open(os.path.join(HERE, "promised.py")).read())

KICK = "WANTED MARK · R1 · 2026-11-29"
SCROLL["phone"] = 350  # one more line (the key) sits over Colin's side, so the phone frame scrolls a little less

# Colin's spares the reader wants: the Spares tab's facts (onWishlist, deckNeed), Spares tab order (wishlist, then a deck, then name)
WANTED = {"ghalta": "both", "miku": "wish", "ashling": "deck", "c-avatar-aang": "deck"}
THEM_P = ["ghalta", "miku", "ashling", "c-avatar-aang", "sai", "ool", "gisa", "jace", "killian"]
THEM_D = THEM_P + ["quintorius", "rootha", "tchalla"]

I_WISH = ('<svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" '
          'stroke-linejoin="round" style="flex:none"><path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/></svg>')
I_WISH12 = I_WISH.replace('width="11" height="11"', 'width="12" height="12"')
DOT = '<i aria-hidden="true" style="display:block;flex:none;width:8px;height:8px;box-sizing:border-box;border-radius:50%;border:1px dashed currentColor"></i>'

def want_chip(kind, size="picker"):
    # The Spares tab's TileChip, word for word: accent "Wishlist" (bookmark, + the deck dot when a deck needs it too), else muted "A deck"
    col, pct = (ACC, 14) if kind in ("wish", "both") else (MUT, 12)
    glyph = I_WISH + (DOT if kind == "both" else "") if kind != "deck" else DOT
    word = "A deck" if kind == "deck" else "Wishlist"
    fs, px, h = (11.5, 6, 22) if size == "spares" else (11, 4, 20)
    return (f'<span style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;gap:4px;height:{h}px;padding:0 {px}px;border-radius:4px;'
            f'font:500 {fs}px/1 {SANS};white-space:nowrap;color:{col};background:color-mix(in oklab,{col} {pct}%,transparent)">{glyph}{txt(word)}</span>')

_chips_you = chips_html
def chips_html(g, key, side, pop=None):
    if side == "them":
        k = WANTED.get(key)
        # Their side only ever has this one chip, so it fills the tile's width (the Spares tab's rule: one fills, two share)
        return f'<div aria-hidden="true" style="margin-top:6px;display:flex;min-width:0">{want_chip(k)}</div>' if k else ""
    return _chips_you(g, key, side, pop)

def picker2(g, side, picked, keys, pop=None):
    out = [switch(g, side), f'<div style="margin-top:10px">{search_field("")}</div>']
    if side == "you":
        out.append(f'<p style="{MONO11};margin-top:10px">2 are on Colin’s wishlist, listed first.</p>')
        out.append(key_line([(I_PEOPLE, FACT, "wants it"), (I_OUT, MUT, "already offered"), (I_LOCK, MUT, "promised")]))
    else:
        out.append(f'<p style="{MONO11};margin-top:10px">Colin has 3 cards you want, listed first.</p>')
        out.append(key_line([(I_WISH12, ACC, "on your wishlist"), (DOT, FAINT, "a deck needs it")]))
    out.append(grid2(g, keys, side, picked, pop))
    return "".join(out)

# ---------------- W1 their side ----------------
w1 = board("W1 · Colin’s spares: the cards you want are marked", KICK,
           "Colin’s side of your picker. The four cards you want were already listed first; now each says why, with the Spares tab’s own chip under its press: "
           "<b>Wishlist</b> (accent, bookmark; plus the deck dot when a deck needs it too) or <b>A deck</b> (muted, deck dot). "
           "It’s the only chip this side ever carries, so it fills the tile’s width, as a lone chip does on the Spares tab. "
           "The line above names what’s first and the Spares tab’s key line says what the marks mean. Promised, ✓ In the trade and “+ Add · 1 free” keep the chip.",
           two("W1 · DESKTOP 1300 · SCROLLED", "W1 · PHONE 390 · SCROLLED",
               fr("desk", "them", THEM_D, label="Colin's spares, desktop"), fr("phone", "them", THEM_P, H=1000, label="Colin's spares, phone"),
               "Row 1: Ghalta (on your wishlist and a deck needs it; promised to someone else) · Miku (wishlist; 1 of 2 promised: + Add · 1 free) · Ashling (a deck needs it; in this trade) · Avatar Aang (a deck needs it). Row 2 on: cards you don’t want, no chip, as today.",
               "Full width, “Wishlist” and both glyphs fit a 3-up phone tile."))
add("W1-Their-side.dc.html", "W1 · Colin’s spares: what you want, marked", 1878, 1460, w1)

# ---------------- W2 same chip as the Spares tab ----------------
def zoom(inner, w): return f'<div style="zoom:2;width:{w}px">{inner}</div>'
def spares_tab_tile(key, kind, w=176):
    cnt = '<span style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;height:22px;padding:0 6px;border-radius:4px;' \
          f'font:500 11.5px/1 {SANS};color:{MUT};background:color-mix(in oklab,{MUT} 12%,transparent)">1 spare</span>'
    return (f'<div style="display:flex;flex-direction:column;gap:6px;width:{w}px">{card_img(key, w)}'
            f'<div style="display:flex;gap:4px;min-width:0">{cnt}{want_chip(kind, "spares")}</div></div>')
def pick_tile(key):
    g = G["phone"]; w = tile_w(g)
    return f'<ul style="margin:0;padding:0;width:{round(w,2)}px">{tile2(g, key, "them", {"ashling"}, w=w)}</ul>'
def cell(capt, inner, note=""):
    nt = f'<p style="margin:0;font:400 13px/1.5 {SANS};color:#B9B1A3;max-width:250px">{note}</p>' if note else ""
    return f'<div style="display:flex;flex-direction:column;gap:10px">{cap(capt)}{inner}{nt}</div>'
ref_row = "".join(cell(c, zoom(spares_tab_tile(k, kind), 176), "") for c, k, kind in [
    ("SPARES TAB · WISHLIST", "miku", "wish"), ("SPARES TAB · BOTH", "ghalta", "both"), ("SPARES TAB · A DECK", "c-avatar-aang", "deck")])
pick_row = "".join(cell(c, zoom(pick_tile(k), round(tile_w(G["phone"]), 2)), n_) for c, k, n_ in [
    ("PICKER · WISHLIST, PART PROMISED", "miku", "Live press, “· 1 free”; the chip is unchanged."),
    ("PICKER · BOTH, PROMISED", "ghalta", "Art at half strength, flat Promised label; still marked, since you still want it."),
    ("PICKER · A DECK, IN THE TRADE", "ashling", "Picked: ✓ In the trade; the chip stays."),
    ("PICKER · A DECK", "c-avatar-aang", ""),
])
w2 = board("W2 · The same chip as the Spares tab, at 2×", KICK,
           "Top: the Spares tab today (reference, unchanged): count, then why you want it. Bottom: the picker at phone size. "
           "Same tone, glyphs and word; the picker drops the count (Add and “· N free” already say it) and keeps the picker’s chip height and type size.",
           f'<div style="display:flex;flex-direction:column;gap:40px"><div style="display:flex;gap:48px;align-items:flex-start">{ref_row}</div>'
           f'<div style="display:flex;gap:48px;align-items:flex-start">{pick_row}</div></div>')
add("W2-Same-chip.dc.html", "W2 · Same chip as the Spares tab", 1878, 1420, w2)

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
CALLS = [
 ("C1", "<b>What “Wants” means today.</b> The Wants chip (blue, two people + the friend’s name) is on <i>your</i> side only: Colin wants your card. Colin’s side has had no mark at all; it was only sorted. This round marks Colin’s side, the other direction, so it doesn’t reuse Wants."),
 ("C2", "<b>The Spares tab’s chip, as is.</b> Wishlist (accent, bookmark) when it’s on your wishlist, with the deck dot added when a deck needs it too; A deck (muted, dashed deck dot) when only a deck needs it. Same words and glyphs as the Spares tab tile (tradeCopy.chipWishlist, chipDeck)."),
 ("C3", "<b>Where it sits.</b> The chips row under the press, like your side. Colin’s side never carries another chip, so it fills the tile’s width (the Spares tab’s rule: one fills, two share). At half width “Wishlist” plus a glyph would cut off on a 3-up phone tile."),
 ("C4", "<b>The line and the key.</b> “Add from Colin’s spares below.” becomes “Colin has 3 cards you want, listed first.” (the call-out’s words) when any are shown; the key line under it is the Spares tab’s: on your wishlist · a deck needs it. With none, the line stays as today and no key shows."),
 ("C5", "<b>Every state keeps it.</b> Promised (to someone else), ✓ Agreed, ✓ In the trade and “+ Add · 1 free” all keep the chip; the count in the line, like your side’s, leaves out cards that can’t be added."),
 ("C6", "<b>Order: the Spares tab’s Wanted first.</b> Wishlist, then a deck needs it, then the rest by name. Today the picker only lifts wishlist cards."),
]
QS = [
 ("Q1", "A card on your wishlist that a deck also needs draws two glyphs and a word (the Spares tab’s chip). Your R2 rule for the picker was one glyph per chip. Recommended: keep the Spares tab’s chip as is, since matching it is the point; the alternative is bookmark only in the picker."),
 ("Q2", "Engineering, not drawn: the picker’s read of Colin’s spares (loadTradeSheet → loadFriendSpareList) has onWishlist but not deckNeed. It needs the same deck-need read the Spares tab page does (withDeckNeed), and sortSpares’ wanted order instead of spareLineOrder."),
]
COPY = [
 ("tradeCopy.chipWishlist (existing)", "Wishlist", "chip, accent"),
 ("tradeCopy.chipDeck (existing)", "A deck", "chip, muted"),
 ("tradeCopy.youWantListed(f, n)", "Colin has 3 cards you want, listed first.", "line over Colin’s side; “1 card” for one"),
 ("tradeCopy.callout.keyWish / keyDeck (existing)", "on your wishlist · a deck needs it", "key line, Colin’s side"),
 ("tradeCopy.addAria(…) + reason", "Add Miku, Song of the People, $3.25 to the trade. 1 of 2 free. On your wishlist.", "the chip is aria-hidden; the press says why, as the Spares tab tile does"),
 ("sparesSearchCopy.tile.deck(n) (existing)", "a deck needs it", "spoken reason for a deck"),
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 13px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1460px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · R1 · 2026-11-29</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">The trade picker: Colin’s spares you want are marked</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1200px">The friend’s Spares tab marks each spare that’s on your wishlist or wanted by one of your decks. '
        f'The trade picker sorts those first but draws no mark, so unless you know the order, nothing says which cards you want. '
        f'This gives Colin’s side of the picker the Spares tab’s own chip. Your side, the box and the Spares tab don’t change. '
        f'Files when approved: <span style="font-family:{MONO}">design/design_handoff_the99_friend_trades/addendum-wanted/</span>.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Calls</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul><h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Open questions, drawn as recommended</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in QS) +
        f'</ul></div><div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Copy</h2>'
        f'<table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'<h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Boards</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(t) for t in [
            "W1 Colin’s spares in the picker, marked (desktop 1300, phone 390)",
            "W2 the chip beside the Spares tab’s, at 2×, across the picker’s press states",
        ]) + "</ul></div></div></div>")
add("Main.dc.html", "Main · calls, copy and questions · R1", 1600, 1080, main)

# ---------------- write ----------------
layout = [("Main.dc.html", 0, 0), ("W2-Same-chip.dc.html", 1680, 0), ("W1-Their-side.dc.html", 0, 1780)]
boards, order = {}, []
for name, x, y in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}; order.append(name)
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-29T02:00:00Z"}, "title": "Wanted cards in the trade picker", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
