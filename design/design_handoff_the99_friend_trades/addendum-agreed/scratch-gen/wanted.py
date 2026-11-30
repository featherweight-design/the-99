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

