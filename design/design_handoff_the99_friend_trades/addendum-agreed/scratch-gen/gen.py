# Friend trades: a copy the friend already agreed to give you, on a partly promised card in the picker, R1 (2026-11-30).
# python3 gen.py <root> --files  -> <root>/project/*.dc.html + canvas.json (art at <root>/project/art/*.jpg)
# head.py (picker-search), promised.py (promised addendum), wanted.py (wanted addendum lines 10-49): approved generators, unchanged.
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "head.py")).read())
exec(open(os.path.join(HERE, "promised.py")).read())
exec(open(os.path.join(HERE, "wanted.py")).read())

KICK = "ACCEPTED + ASKED · R4 · APPROVED 2026-11-30"

# Colin holds 3 Miku; he said yes to YOUR ask for one (Hugh's Earthshaker Dreadmaw). Ool: 1 of 2 promised to someone else.
THEIRS_P["miku"] = dict(spare=3, promised=1, to_me=1)
THEIRS_P["ool"] = dict(spare=2, promised=1)
# R3: your open asks to Colin, not yet answered (the Spares tab shows ● Asked on both). Avatar Aang a deck wants; Jace not wanted.
ASKED = {"c-avatar-aang", "jace"}
THEM_P = ["ghalta", "miku", "ashling", "c-avatar-aang", "sai", "ool", "gisa", "jace", "killian"]
THEM_D = THEM_P + ["quintorius", "rootha", "tchalla"]

def agreed_chip(size="picker"):
    # The Spares tab's TileChip tone="success": ✓ + "Accepted" (friendPage.spares.chipYours)
    fs, px, h = (11.5, 6, 22) if size == "spares" else (11, 4, 20)
    return (f'<span style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;gap:4px;height:{h}px;padding:0 {px}px;border-radius:4px;'
            f'font:500 {fs}px/1 {SANS};white-space:nowrap;color:{SUCC};background:color-mix(in oklab,{SUCC} 14%,transparent)">'
            f'<span style="flex:none;font-size:11px">✓</span>{txt("Accepted")}</span>')

def asked_chip():
    # The Spares tab's TileChip tone="accent": a 6px dot + "Asked" (friendPage.spares.chipAsked), picker size
    return (f'<span style="flex:1;flex-basis:0;min-width:0;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 4px;border-radius:4px;'
            f'font:500 11px/1 {SANS};white-space:nowrap;color:{ACC};background:color-mix(in oklab,{ACC} 14%,transparent)">'
            f'<i style="display:block;flex:none;width:6px;height:6px;border-radius:50%;background:currentColor"></i>{txt("Asked")}</span>')

def want_glyph_chip(kind):
    # Beside another chip on a phone the wanted chip keeps its glyph and drops the word (the key line names it), as Wants does beside Offered
    col, pct = (ACC, 14) if kind in ("wish", "both") else (MUT, 12)
    glyph = I_WISH + (DOT if kind == "both" else "") if kind != "deck" else DOT
    return (f'<span style="flex:none;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 5px;border-radius:4px;'
            f'color:{col};background:color-mix(in oklab,{col} {pct}%,transparent)">{glyph}</span>')

_chips_wanted = chips_html
def chips_html(g, key, side, pop=None):
    if side == "them":
        m = THEIRS_P.get(key, {})
        free, _ = free_of(side, key)
        asked = key in ASKED
        if (m.get("to_me") and free) or asked:
            k = WANTED.get(key)
            cs = [agreed_chip() if m.get("to_me") else asked_chip()]
            if k: cs.append(want_glyph_chip(k) if g is G["phone"] else want_chip(k).replace("flex:1;flex-basis:0;min-width:0;", "flex:none;"))
            if len(cs) == 1: cs = [cs[0]]  # alone, it fills the width
            return f'<div aria-hidden="true" style="margin-top:6px;display:flex;gap:4px;min-width:0">{"".join(cs)}</div>'
    return _chips_wanted(g, key, side, pop)


# ---------------- R4: the picker's keys on the house key (KEY_BOX + MarkKey, keys addenda #3480 / #3487) ----------------
S_ASKED = f'<i style="display:block;flex:none;width:6px;height:6px;border-radius:50%;background:{ACC}"></i>'
S_ACC = f'<span style="color:{SUCC};font-size:11px;line-height:1">✓</span>'
def mk(dev, entries, boxed=True, mt=10):
    # MarkKey phoneColumns={2}: grid-cols-2 below md, a wrapping line from md; gap-x 12 gap-y 6; mono 10 / 10.5; sample + word at 5px
    d = dev == "desk"
    lay = "display:flex;flex-wrap:wrap" if d else "display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"
    items = "".join(f'<span style="display:inline-flex;align-items:center;gap:5px;min-width:0"><span style="display:inline-flex;align-items:center;color:{c}">{gly}</span><span>{t}</span></span>' for gly, c, t in entries)
    key = f'<div style="{lay};align-items:center;column-gap:12px;row-gap:6px;font:400 {10.5 if d else 10}px/1.5 {MONO};color:{FAINT}">{items}</div>'
    return (f'<div style="margin-top:{mt}px;border:1px solid {BORDER};border-radius:12px;padding:11px {16 if d else 14}px;display:flex;flex-direction:column;gap:8px">{key}</div>') if boxed else key
THEM_KEY = [(I_WISH12, ACC, "on your wishlist"), (DOT, FAINT, "a deck needs it"), (S_ASKED, ACC, "you asked"), (S_ACC, SUCC, "accepted")]
YOU_KEY = [(I_PEOPLE, FACT, "wants it"), (I_OUT, MUT, "already offered"), (I_LOCK, MUT, "promised")]
def picker2(g, side, picked, keys, pop=None):
    dev = "phone" if g is G["phone"] else "desk"
    out = [switch(g, side), f'<div style="margin-top:10px">{search_field("")}</div>']
    if side == "you":
        out.append(f'<p style="{MONO11};margin-top:10px">2 are on Colin’s wishlist, listed first.</p>')
        out.append(mk(dev, YOU_KEY))
    else:
        out.append(f'<p style="{MONO11};margin-top:10px">Colin has 3 cards you want, listed first.</p>')
        out.append(mk(dev, THEM_KEY))
    out.append(grid2(g, keys, side, picked, pop))
    return "".join(out)

# ---------------- A1 Colin’s side ----------------
a1 = board("A1 · Colin’s spares: copies he accepted, and copies you’ve asked for", KICK,
           "Colin holds three Miku and said yes to your ask for one. Today the tile reads “+ Add · 2 free” and nothing says the yes was yours. "
           "Now the Spares tab’s <b>✓ Accepted</b> chip sits in the chips row, beside the wanted chip, exactly as that tile pairs them on the Spares tab. "
           "Add stays live: you can still trade for another copy. Someone else’s yes (Auntie Ool, 1 of 2) still names nobody and draws no chip. <b>R3:</b> an ask you sent that Colin hasn’t answered (Avatar Aang, Jace) now carries the Spares tab’s <b>● Asked</b> chip the same way: beside the wanted chip, or alone and full width.",
           two("A1 · DESKTOP 1300 · SCROLLED", "A1 · PHONE 390 · SCROLLED",
               fr("desk", "them", THEM_D, label="Colin's spares, desktop"), fr("phone", "them", THEM_P, H=1060, label="Colin's spares, phone"),
               "Row 1: Ghalta (someone else’s yes, every copy: Promised) · <b>Miku (your yes on 1 of 3: + Add · 2 free, ✓ Accepted | Wishlist)</b> · Ashling (in this trade) · Avatar Aang. Row 2: Sai (his yes to you, his only copy: ✓ Accepted label, unchanged) · Auntie Ool (1 of 2 to someone else: + Add · 1 free, no chip) · <b>Avatar Aang (asked, a deck needs it: ● Asked | A deck)</b> · <b>Jace (asked, not wanted: ● Asked fills)</b>.",
               "Two chips share the row on a 3-up phone tile, so the wanted chip keeps its bookmark, drops the word (as Wants does beside Offered) and hugs the glyph, leaving “✓ Accepted” whole; the key line above names it."))
add("A1-Their-side.dc.html", "A1 · Colin’s spares: accepted and asked", 1878, 1460, a1)

# ---------------- A2 the chip at 2x ----------------
def zoom(inner, w): return f'<div style="zoom:2;width:{w}px">{inner}</div>'
def spares_tab_tile(key, kind, w=176):
    return (f'<div style="display:flex;flex-direction:column;gap:6px;width:{w}px">{card_img(key, w)}'
            f'<div style="display:flex;gap:4px;min-width:0">{agreed_chip("spares")}{want_chip(kind, "spares")}</div></div>')
def pick_tile(dev, key, picked=()):
    g = G[dev]; w = tile_w(g)
    return f'<ul style="margin:0;padding:0;width:{round(w,2)}px">{tile2(g, key, "them", set(picked), w=w)}</ul>'
def cell(capt, inner, note=""):
    nt = f'<p style="margin:0;font:400 13px/1.5 {SANS};color:#B9B1A3;max-width:280px">{note}</p>' if note else ""
    return f'<div style="display:flex;flex-direction:column;gap:10px">{cap(capt)}{inner}{nt}</div>'
def no_wish(key):
    WANTED.pop(key, None)
saved = dict(WANTED)
row = cell("SPARES TAB TODAY · REFERENCE", zoom(spares_tab_tile("miku", "wish"), 176), "Your yes from Colin, on his Spares tab: ✓ Accepted takes the count chip’s half, Wishlist the other.")
row += cell("PICKER · PHONE", zoom(pick_tile("phone", "miku"), round(tile_w(G["phone"]), 2)), "+ Add · 2 free stays a press. ✓ Accepted | bookmark.")
row += cell("PICKER · DESKTOP", zoom(pick_tile("desk", "miku"), round(tile_w(G["desk"]), 2)), "Wider tile: both keep their words; Wishlist hugs its word so Accepted stays whole.")
row += cell("PICKER · IN THE TRADE", zoom(pick_tile("phone", "miku", ["miku"]), round(tile_w(G["phone"]), 2)), "Picked for another copy: ✓ In the trade; the yes still shows.")
WANTED.pop("miku")
row += cell("PICKER · NOT WANTED", zoom(pick_tile("phone", "miku"), round(tile_w(G["phone"]), 2)), "Off your wishlist: ✓ Accepted alone fills the row, as one chip does.")
WANTED.clear(); WANTED.update(saved)
row += cell("PICKER · ASKED · PHONE", zoom(pick_tile("phone", "c-avatar-aang"), round(tile_w(G["phone"]), 2)), "R3. Your open ask: ● Asked, then the wanted chip’s glyph. Add stays a press.")
row += cell("PICKER · ASKED · NOT WANTED", zoom(pick_tile("phone", "jace"), round(tile_w(G["phone"]), 2)), "R3. Alone, ● Asked fills the row.")
a2 = board("A2 · The Spares tab’s Accepted and Asked chips, in the picker, at 2×", KICK,
           "Left: the Spares tab tile today (unchanged). Right: the picker tile in each state it meets. Same tone, glyph and word; the picker’s chip height and type size.",
           f'<div style="display:flex;gap:40px;align-items:flex-start;flex-wrap:wrap">{row}</div>')
add("A2-Agreed-chip.dc.html", "A2 · Accepted and Asked chips at 2×", 2600, 1100, a2)


# ---------------- B1 the Spares tab call-out: Trade on its last row ----------------
RAIL, BSTR = "#1A1611", "#3A3229"
I_SPARE16 = svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M15.5 14.2c2.6-.3 4.6 1.3 5.1 4.3"/>', 16, 1.8)
I_WISH16 = I_WISH.replace('width="11" height="11"', 'width="16" height="16"')
def todo_row(dev, mark, fact, title, body, press):
    d = dev == "desk"
    mc = FACT if fact else ACC
    pr = (f'<span style="flex:none;display:flex;align-items:center;justify-content:center;gap:5px;width:{132 if d else 96}px;height:36px;box-sizing:border-box;border-radius:8px;'
          f'font:600 12.5px/1 {SANS};white-space:nowrap;color:{FG};border:1px solid {BSTR}">Trade<span style="font-weight:400;color:{FAINT}">›</span></span>') if press else ""
    txtcol = (f'<div style="flex:1;min-width:0;{"display:flex;flex-wrap:wrap;align-items:baseline;gap:0 12px" if d else ""}">'
              f'<p style="margin:0;font:600 13.5px/1.4 {SANS};color:{FG}">{title}</p>'
              f'<p style="margin:{0 if d else 2}px 0 0;font:400 {12.5 if d else 12}px/1.5 {SANS};color:{MUT}">{body}</p></div>')
    return (f'<div style="display:flex;align-items:center;gap:11px;padding:{"10px 16px" if d else "11px 14px"};border-top:1px solid {BORDER}">'
            f'<span style="flex:none;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;color:{mc};background:color-mix(in srgb,{mc} 14%,{BG})">{mark}</span>'
            f'{txtcol}{pr}</div>')
def callout(dev, rows):
    d = dev == "desk"
    return (f'<div style="border-radius:10px;overflow:hidden;background:{RAIL};border:1px solid {BORDER}">'
            f'<p style="margin:0;padding:9px {16 if d else 14}px 2px;font:400 9.5px/1.5 {MONO};letter-spacing:.14em;text-transform:uppercase;color:{FAINT}">Wanted</p>'
            + "".join(rows) + '</div>')
WANT_BODY = "Ghalta, Primal Hunger, Miku, Song of the People, Ashling, the Limitless and 1 more. Ask from its tile, or trade for it."
def you_row(dev, press): return todo_row(dev, I_WISH16, False, "Colin has 4 cards you want", WANT_BODY, press)
def they_row(dev, press): return todo_row(dev, I_SPARE16, True, "Colin wants 2 of your spares", "Lathliss, Dragon Queen and Dina, Essence Brewer. Offer them in a trade.", press)
def ccell(capt, w, html_, note):
    return (f'<div style="display:flex;flex-direction:column;gap:12px;width:{w}px">{cap(capt)}'
            f'<div style="background:{BG};padding:16px;border-radius:12px">{html_}</div>'
            f'<p style="margin:0;font:400 13px/1.5 {SANS};color:#B9B1A3">{note}</p></div>')
b1_row1 = (ccell("TODAY · YOU WANT ONLY · DESKTOP", 860, callout("desk", [you_row("desk", False)]), "Shipped: Colin wants none of your spares, so the only row has no press. The tab has no way into a trade.")
          + ccell("R3 · YOU WANT ONLY · DESKTOP", 860, callout("desk", [you_row("desk", True)]), "Trade › on the row, as the other two rows carry it. It opens a blank new trade."))
b1_row2 = (ccell("R3 · YOU WANT ONLY · PHONE 390", 390, callout("phone", [you_row("phone", True)]), "96px press; the whole row is its hit area, as TodoRow does on phones.")
          + ccell("UNCHANGED · BOTH ROWS · PHONE 390", 390, callout("phone", [you_row("phone", False), they_row("phone", True)]), "Both rows: Trade stays on the last row only, one press per call-out.")
          + ccell("UNCHANGED · BOTH ROWS · DESKTOP", 860, callout("desk", [you_row("desk", False), they_row("desk", True)]), "As shipped."))
b1 = board("B1 · The Spares tab’s Wanted call-out: Trade on its last row, always", KICK,
           "Chris’s screenshot: he has cards you want but wants none of yours, so the call-out drew only the “you want” row, which carries no press, and the tab had no Trade. "
           "Now the call-out always carries one Trade › press, on its last row. Hidden as today while a trade with this friend is live or your offer waits unanswered.",
           f'<div style="display:flex;flex-direction:column;gap:40px"><div style="display:flex;gap:40px;align-items:flex-start">{b1_row1}</div>'
           f'<div style="display:flex;gap:40px;align-items:flex-start">{b1_row2}</div></div>')
add("B1-Callout-trade.dc.html", "B1 · Call-out: Trade on its last row", 1878, 900, b1)


# ---------------- K1 the keys, today | proposed ----------------
def kcell(tag, capt, w, inner):
    tc = {"TODAY": "#9A917F", "PROPOSED": ACC}[tag]
    return (f'<div style="display:flex;flex-direction:column;gap:10px;width:{w}px">'
            f'<p style="margin:0;font:500 12px/1 {MONO};letter-spacing:.1em;color:#9A917F"><span style="color:{tc}">{tag}</span> · {e(capt)}</p>'
            f'<div style="background:{SURF};padding:14px;border-radius:12px">{inner}</div></div>')
def old_line(entries, mt=0):
    return key_line(entries).replace("margin:8px 0 0", f"margin:{mt}px 0 0")
SW_LINE = f'<p style="{MONO11}">Colin has 3 cards you want, listed first.</p>'
def pair(capt, today_p, prop_p, today_d, prop_d):
    return (f'<div style="display:flex;flex-direction:column;gap:14px">'
            f'<h3 style="margin:0;font:700 18px/1.3 {SANS};color:{FG}">{capt}</h3>'
            f'<div style="display:flex;gap:28px;align-items:flex-start">'
            + kcell("TODAY", "PHONE 390", 390, today_p) + kcell("PROPOSED", "PHONE 390", 390, prop_p)
            + kcell("TODAY", "DESKTOP SHEET", 632, today_d) + kcell("PROPOSED", "DESKTOP SHEET", 632, prop_d) + '</div></div>')
WANTED_OLD = [(I_WISH12, ACC, "on your wishlist"), (DOT, FAINT, "a deck needs it")]
k_rows = (
  pair("Trade picker · Colin’s spares",
       SW_LINE + old_line(WANTED_OLD, 8), SW_LINE + mk("phone", THEM_KEY), SW_LINE + old_line(WANTED_OLD, 8), SW_LINE + mk("desk", THEM_KEY))
  + pair("Trade picker · your spares",
       old_line(YOU_KEY), mk("phone", YOU_KEY, mt=0), old_line(YOU_KEY), mk("desk", YOU_KEY, mt=0))
  + pair("Spares tab · under the All / You want switch",
       old_line(WANTED_OLD), mk("phone", THEM_KEY, mt=0), old_line(WANTED_OLD), mk("desk", THEM_KEY, mt=0)))
k1 = board("K1 · The trade keys on the house key box", KICK,
           "Three keys still drew the old unboxed line from before the keys rounds (#3480, #3487). Each moves into the house key: KEY_BOX (hairline, 12px corners, no fill) around MarkKey, "
           "two columns on phones (as Rule 0’s key: at three, these words wrap mid-entry) and a wrapping line from md, mono 10 / 10.5, the real mark beside its word. Colin’s side and the Spares tab gain <b>you asked</b> and <b>accepted</b>, each shown only while a tile on screen draws that chip (MarkKey never glosses a mark the reader can’t find).",
           f'<div style="display:flex;flex-direction:column;gap:44px">{k_rows}</div>', w=2300)
add("K1-Keys.dc.html", "K1 · Keys, today and proposed", 2300, 1000, k1)

# ---------------- Main ----------------
def li(t): return f'<li style="margin:0 0 10px">{t}</li>'
CALLS = [
 ("C1", "<b>The yes shows where it’s true.</b> On the friend’s side, a card he holds more than one spare of, with a yes to <i>your</i> ask on some of them (<span style=\"font-family:monospace\">committedToReader &gt; 0</span>, free &gt; 0), carries the Spares tab’s <b>✓ Accepted</b> chip (TileChip success tone, <span style=\"font-family:monospace\">friendPage.spares.chipYours</span>) in the chips row."),
 ("C2", "<b>Add stays a press.</b> “+ Add · 2 free” as approved: another copy is fine. The chip is the reminder, not a stop."),
 ("C3", "<b>Beside the wanted chip, the two share the row</b> (the Spares tab’s rule: one fills, two share): ✓ Accepted left, the wanted chip right. On a 3-up phone tile the wanted chip keeps its glyph, drops the word (as Wants does beside Offered) and hugs it, so “✓ Accepted” keeps the rest of the row whole; desktop keeps both words, the wanted chip hugging its word so “✓ Accepted” stays whole. Not wanted: Accepted fills the width."),
 ("C4", "<b>Every state keeps it</b>: ✓ In the trade too. Every copy agreed to you is unchanged: the flat ✓ Accepted label (promised C5). Someone else’s yes is unchanged: no chip, no name."),
 ("C5", "<b>Spoken.</b> The chip is aria-hidden; Add’s name gains one sentence: “Colin already said yes to your ask for one.”"),
]
CALLS.insert(0, ("C0", "<b>R2: one word, Accepted.</b> The Requests page, request history, the trade rows and the request sheet all say Accepted; the Spares tab chip (and the picker label that reused it) was the one place saying Agreed. <span style=\"font-family:monospace\">friendPage.spares.chipYours</span> becomes “Accepted”, so the Spares tab, the picker’s full label and this chip all change with one string."))
CALLS += [
 ("C6", "<b>R3: Asked in the picker.</b> On the friend’s side, a card with your open ask to this friend (not yet answered) carries the Spares tab’s <b>● Asked</b> chip (TileChip accent, 6px dot, <span style=\"font-family:monospace\">friendPage.spares.chipAsked</span>), placed exactly as Accepted (C3): beside the wanted chip, or alone and full width. Add stays live; an ask holds no copies, so the free count is unchanged. Spoken: “You already asked Colin for one.”"),
 ("C7", "<b>R3: the call-out always has Trade.</b> The Spares tab’s Wanted call-out carries one Trade › press on its last row, whichever rows show: you-want only (new), they-want, both, or neither. Same rules as today: hidden while a trade with this friend is live or your offer waits unanswered."),
 ("C8", "<b>Friends with a spare: Trade is friends-only.</b> Trades are between friends, so the sheet draws Trade only beside a friend; a pod member who isn’t a friend gets Ask. No design change. If Max or Peter is your friend and still has no Trade, that’s a build bug for engineering."),
 ("ENG", "The picker needs your open asks per card for this friend (the request rows the Spares tab already reads for ● Asked), alongside <span style=\"font-family:monospace\">committedToReader</span>."),
]
CALLS += [
 ("C9", "<b>R4: the keys on the house key.</b> The picker’s two keys and the Spares tab’s wanted key leave their old unboxed line for KEY_BOX + MarkKey (phoneColumns 2, as Rule 0’s key, since three columns break “on your wishlist” and “already offered” in two), as every other key since #3480 / #3487 (board K1)."),
 ("C10", "<b>R4: Asked and Accepted in the keys.</b> Colin’s side and the Spares tab key add ● <b>you asked</b> and ✓ <b>accepted</b>, each only while a tile on screen draws it (MarkKey’s rule: never gloss a mark the reader can’t find). Your side keeps wants it · already offered · promised. The Spares tab key now shows whenever it has an entry, not only with the switch."),
]
CALLS += [
 ("C11", "<b>Icon colour sweep (Hugh, 2026-11-30).</b> The two-people spare glyph is <span style=\"font-family:monospace\">--fact</span> blue wherever it marks a spare or a want (Wanted call-out rows, Wants chip, sheet trade line, keys, empty states). One outlier: the friend’s Wishlist tab call-out, “You have 3 to spare” (<span style=\"font-family:monospace\">friend-wishlist-have.tsx</span> TodoRow), draws it accent because it lacks <span style=\"font-family:monospace\">markTone=\"fact\"</span>. Add it. Every other spare-glyph use already matches; the dimmed under-threshold glyph stays faint on purpose."),
]
QS = [
 ("Q1", "A Request history link from the chip (like the promise popover’s Open ›)? Recommended: no; the Spares tab’s chip isn’t a press, and the reminder is the point."),
]
COPY = [
 ("friendPage.spares.chipYours (CHANGED, was “Agreed”)", "Accepted", "the chip, with ✓; also the Spares tab chip and the picker’s full label, one string"),
 ("tradeCopy.agreedPartAria(f, n)", "Colin already said yes to your ask for one. / … for 2.", "appended to Add’s spoken name"),
 ("friendPage.spares.chipAsked (unchanged)", "Asked", "R3: the picker’s Asked chip, with the 6px dot"),
 ("tradeCopy.askedAria(f, n) (NEW)", "You already asked Colin for one. / … for 2.", "R3: appended to Add’s spoken name"),
 ("tradeCopy.callout.keyAsked (NEW)", "you asked", "R4: key entry beside the 6px dot, picker and Spares tab"),
 ("tradeCopy.callout.keyAccepted (NEW)", "accepted", "R4: key entry beside ✓ (as haveItCopy.key.accepted)"),
 ("tradeCopy.sheet.press (unchanged)", "Trade", "R3: the call-out’s press on the you-want row"),
]
copy_rows = "".join(f'<tr><td style="padding:7px 14px 7px 0;font:400 13px/1.45 {MONO};color:{ACC};vertical-align:top">{e(k)}</td>'
                    f'<td style="padding:7px 14px 7px 0;font:500 14px/1.45 {SANS};color:{FG};vertical-align:top">{e(v)}</td>'
                    f'<td style="padding:7px 0;font:400 13px/1.45 {SANS};color:#B9B1A3;vertical-align:top">{e(w)}</td></tr>' for k, v, w in COPY)
main = (f'<div style="padding:56px 72px;display:flex;flex-direction:column;gap:28px;max-width:1460px">'
        f'<p style="margin:0;font:500 11px/1 {MONO};letter-spacing:.12em;color:#E0A15E">FRIEND TRADES · ADDENDUM · R4 · APPROVED 2026-11-30</p>'
        f'<h1 style="margin:0;font:700 40px/1.15 {SANS}">The trade picker: copies the friend accepted, and copies you’ve asked for</h1>'
        f'<p style="margin:0;font:400 17px/1.6 {SANS};color:#CFC7B8;max-width:1200px">Colin said yes to your ask for one Earthshaker Dreadmaw. He holds more spares, '
        f'so the picker shows “+ Add · 2 free”, as the promised addendum (#3478, C5) specified, and nothing says the yes was yours: you could propose a trade for a card '
        f'you’re already getting. This adds the Spares tab’s ✓ Accepted chip to that tile. Add stays live. R3 adds ● Asked for your unanswered asks (C6) and a Trade press on the Spares tab call-out whenever it shows (C7). R4 moves the trade keys onto the house key box and adds the two new statuses to them (C9, C10). '
        f'Files: <span style="font-family:{MONO}">design/design_handoff_the99_friend_trades/addendum-agreed/</span>.</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:48px">'
        f'<div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Calls</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in CALLS) +
        f'</ul></div><div><h2 style="margin:0 0 14px;font:700 22px/1.3 {SANS}">Open question, drawn as recommended</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + "".join(li(f'<span style="font-family:{MONO};color:{ACC}">{k}</span> {t}') for k, t in QS) +
        f'</ul><h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Copy</h2><table style="border-collapse:collapse;width:100%">{copy_rows}</table>'
        f'<h2 style="margin:28px 0 14px;font:700 22px/1.3 {SANS}">Boards</h2><ul style="margin:0;padding-left:20px;font:400 15px/1.55 {SANS};color:#D9D1C2">'
        + li("A1 Colin’s spares, desktop and phone, with the agreed copy beside Promised, Accepted and someone else’s partial yes")
        + li("A2 the chips at 2×: the Spares tab reference, then each picker state, Asked included")
        + li("B1 the Spares tab’s Wanted call-out, today and with Trade on its last row")
        + li("K1 the three trade keys, today and proposed, phone and desktop") + "</ul></div></div></div>")
add("Main.dc.html", "Main · calls, copy and question · R4", 1600, 1650, main)

layout = [("Main.dc.html", 0, 0), ("A2-Agreed-chip.dc.html", 1680, 0), ("A1-Their-side.dc.html", 0, 1600), ("B1-Callout-trade.dc.html", 1960, 1600), ("K1-Keys.dc.html", 1960, 2600)]
boards, order = {}, []
for name, x, y in layout:
    title, w, h, body, inter = BOARDS[name][:5]
    open(os.path.join(P, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}; order.append(name)
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-11-30T16:10:00Z"}, "title": "Accepted copy in the trade picker", "launch": {"view": "canvas"},
          "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(P, "canvas.json"), "w"), indent=1, ensure_ascii=False)
print("wrote", len(order), "boards")
