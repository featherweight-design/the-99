# Focus rule R1 (2026-12-11): canvas boards. python3 gen.py canvas <outdir> | repo <outdir> | keys
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "")
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BP = os.path.join(HERE, "..", "blobs.json")
BLOB = json.load(open(BP)) if os.path.exists(BP) else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
USED = []
def src(k):
    USED.append(k)
    return BLOB.get(k, "MISSING") if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)
def k(tree, w, target, state, theme=None):
    return f"fr-{tree}-{theme + '-' if theme else ''}{w}-{target}-{state}"
TD = "padding:7px 16px 7px 0;vertical-align:top;border-top:1px solid #262A35"
def table(head_, rows, widths=None):
    h = "".join(f'<td style="padding:4px 16px 8px 0;color:#959AAD;font-weight:600">{c}</td>' for c in head_)
    body = "".join("<tr>" + "".join(f'<td style="{TD}">{c}</td>' for c in r) + "</tr>" for r in rows)
    return f'<table style="border-collapse:collapse;font:13.5px/1.5 \'IBM Plex Sans\',sans-serif;color:#C9CDDA;max-width:1300px">{h and "<tr>"+h+"</tr>"}{body}</table>'

RULE_ROWS = [
 ["Small text button or link<br><i>deck name in card details, receipt links</i>", "No ring", "2px accent ring <b>hugging the words</b>, 2px off, radius 3. The 44px hit stays, drawn by a pseudo-element, so the ring never wraps it."],
 ["Icon button<br><i>✕ hide, steppers, menu ⋯</i>", "No ring", "A <b>32px square centred on the glyph</b>, radius 8, at both widths: 6px inside the phone's 44px box, on the desktop's 32px box. A bordered icon button rings its border, 2px off."],
 ["Chip<br><i>quick filters, filter values, tags that press</i>", "No ring", "Ring on the <b>drawn pill</b>, 2px off, fully rounded. Never on the 44px box the pill sits in."],
 ["Segment in a switch", "No ring", "Ring on the segment, 2px off; <b>2px inside</b> when the well scrolls and would clip it (shipped)."],
 ["Row<br><i>list rows, combo lines, sheet rows</i>", "No ring", "Ring on the row, 2px off, radius 6 (desktop rows keep their 8)."],
 ["Tile<br><i>precon, deck, card, spare tiles</i>", "No ring", "Ring on the <b>tile's edge</b>, 2px off, following its radius; drawn by the tile (it clips its art), never on the name inside it."],
 ["Button<br><i>Primary (bone), Ghost</i>", "No ring", "Ring 2px off the button. On the bone button it sits on the dark ground, with a 2px dark gap, never on the bone."],
 ["Text field<br><i>search, inputs, text areas</i>", "<b>Field look</b> (exception F2)", "Same as pointer: accent border + 3px accent halo at 16% (<code>AFFIX_FOCUS</code>). Typing follows, so a field shows it either way."],
]
CALLS = [
 ("F1", "<b>A pointer press draws no ring, on any control.</b> Only keyboard focus (<code>:focus-visible</code>) draws one. No ring is written on <code>active:</code> or on a bare <code>focus:</code>. A new guard test (<code>ui/focus-rule.test.ts</code>) fails any that comes back. Measured on main: three controls rang on a press (card details' deck name, the deck Combos sheet's near-combo row, a friend's Spares tile)."),
 ("F2", "<b>Text fields are the one exception.</b> A tap or click in a field shows the field's own focus look, because typing follows; browsers match <code>:focus-visible</code> on every field focus. Unchanged."),
 ("F3", "<b>One ring:</b> 2px solid <code>--accent</code>, 2px off the control's drawn edge, following its radius. Inside (−2px) only where an ancestor clips it, and only on a dark fill. No new colour, no new token."),
 ("F4", "<b>The ring goes on what's drawn, never on the hit area.</b> A hit that reaches past the drawn shape is a pseudo-element (<code>TOUCH_HIT</code>, <code>TOUCH_HIT_INLINE</code>, the chip's <code>after:</code>). Where the focused element is bigger than what's drawn, the ring moves to the drawn shape: the words, the pill (<code>group-focus-visible</code>), the tile (<code>has-[…:focus-visible]</code>), the 32px icon square."),
 ("F5", "<b>Focus set by script rings only after a keyboard press</b>: a sheet handing focus back, the next ✕ after a hide. That's the feed ✕'s shipped <code>data-ring</code> pattern; a plain <code>el.focus()</code> after a tap draws none in Chromium (measured)."),
 ("F6", "<b>Dark and light surfaces.</b> Accent on bone is 1.58–3.38:1, under 3:1 in five themes, so the ring never sits on a bone fill or on card art. It stays outside them, on the dark ground, where it's 3.89–9.42:1."),
 ("F7", "<b>Waiting and unavailable are unchanged.</b> A waiting control stays focusable (<code>aria-disabled</code>) and rings at full accent beside its busy edge; it never dims. An unavailable control is native <code>disabled</code> at 0.5 and takes no focus, so it draws no ring."),
]
CONTRAST = table(["Theme", "accent", "on --bg", "on --surface", "on --elevated", "on bone (--fg)"], [
 ["Low Sun (Amonkhet)", "#CF8745", "6.45", "5.94", "5.27", "<span style='color:#E8A25C'>2.35</span>"],
 ["Neon Rain (Kamigawa)", "#FF4D9A", "6.18", "5.72", "5.12", "<span style='color:#E8A25C'>2.53</span>"],
 ["Ixalan", "#A3C445", "9.42", "8.53", "7.42", "<span style='color:#E8A25C'>1.58</span>"],
 ["Phyrexia", "#52827A", "4.51", "4.25", "3.89", "3.38"],
 ["Eldraine", "#AE88E6", "6.78", "6.22", "5.49", "<span style='color:#E8A25C'>2.14</span>"],
 ["Kaldheim", "#6C97DB", "6.30", "5.54", "4.56", "<span style='color:#E8A25C'>1.91</span>"],
])
EXC = table(["", "Exception", "Why it stays"], [
 ["E1", "Text fields (F2)", "Typing follows the tap; browsers ring every field focus."],
 ["E2", "A friend's Spares tile stays ringed <b>while its sheet is open</b>", "That ring marks which tile is open, not focus. Only its focus ring moves to keyboard focus."],
 ["E3", "Filter panel search field: 2px outline, not the halo", "Shipped on purpose: focus never leaves that field while the panel is open, and the halo would stack on the row's ring."],
 ["E4", "Segments in a scrolling well: ring 2px inside", "The well clips anything past its 2px padding (shipped)."],
 ["E5", "<b>Open question:</b> a held press that is focusable and dimmed (<code>aria-disabled</code> at 0.5)", "Its ring dims with it. Rare; I'd leave it as is and fix it if one turns up (Q1)."],
])
SWEEP = table(["Surface", "Class", "Today on keyboard focus", "In"], [
 ["Card details · deck name (<code>combo-where-line.tsx</code>)", "text", "152×51 ring round 10px words; also on every press", "proposal"],
 ["Deck · Combos sheet near-combo row (<code>combos-close-sheet.tsx</code>)", "row", "ring on every press", "proposal"],
 ["Friend · Spares tile (<code>friend-spares-tab.tsx</code>)", "tile", "ring after every tap", "proposal"],
 ["What's new / feed ✕ (<code>feed/dismiss.tsx</code>)", "icon", "48×48 ring on a 13px ✕", "proposal"],
 ["Collection quick filters (<code>quick-filter-strip.tsx</code>)", "chip", "square 44px box, clipped to two bars on phones", "proposal"],
 ["Precons tile (<code>precon-tile.tsx</code>)", "tile", "ring on the set name, not the tile", "proposal"],
 ["Arrival strip link, precon pick receipt link", "text", "ring wraps 11px of hit padding above and below", "sweep"],
 ["I got it receipt text press, What's new Show button", "text", "44px-tall ring round 13px words", "sweep"],
 ["Tour card ✕, Commanders hide", "icon", "44px ring on a glyph", "sweep"],
])

b = head("Focus rule for small controls, R1",
  "Rendered from current main (007834cf) and from the proposal, with the shipped components: card details' combo lines, the feed ✕, Collection's quick filters, a switch, the ways-to-add rows, a precon tile, search and the two buttons. Low Sun unless a frame says otherwise. Phone 390 and desktop 1300.")
b += panel("The rule", table(["Control class", "After a pointer press", "Keyboard focus"], RULE_ROWS))
b += panel("The calls", calls(CALLS))
b += h2("Card details, deck name (what you found)", "Pressing the deck name drew the accent outline round its whole 44px hit area: 152×51 around 10px words, over the partner names above and below.")
b += row(f(k("base", 390, "deck-link", "held"), "Today, pointer press", "The ring wraps the hit area, not the name."),
         f(k("prop", 390, "deck-link", "held"), "Proposed, pointer press", "No ring.", "F1"),
         f(k("prop", 390, "deck-link", "key"), "Proposed, keyboard focus", "152×21: the words plus 2px.", "F4"), gap=32)
b += h2("Ring colour on dark and light surfaces", "Contrast of the ring (--accent) against each ground. The ring needs 3:1. Every theme is dark, so the light surfaces are the bone button and card art.")
b += CONTRAST
b += para("So the ring always stays outside a bone or art fill, on the dark ground (F6). The Surfaces board shows it in Phyrexia (the lowest dark contrast) and Ixalan (the lowest on bone).")
b += h2("Exceptions")
b += EXC
b += h2("Where it applies today")
b += SWEEP
b += para("“proposal” = changed in this round's proposal diff (8 files plus the guard test). “sweep” = the same fix, left for a follow-up sweep. The guard catches F1. F4 is a rule for review, not a test.")
MAIN = page("Focus rule", 1400, 3900, b)

def cls_board(title, sub, target, today, cap_today, cap_key, cap_held, extra=""):
    b = head(title, sub)
    for w in (390, 1300):
        figs = []
        if today: figs.append(f(k("base", w, target, "key"), f"Today, keyboard · {w}", cap_today))
        figs.append(f(k("prop", w, target, "held"), f"Proposed, pointer press · {w}", cap_held, "F1"))
        figs.append(f(k("prop", w, target, "key"), f"Proposed, keyboard · {w}", cap_key, "F3"))
        b += row(*figs, gap=32)
    return b + extra

TEXT = page("Small text", 1900, 1400, cls_board("Small text button or link", "Card details' combo lines: the deck name under “with Thassa's Oracle”. Its hit stays 44px tall, now drawn by a pseudo-element.",
  "deck-link", True, "The ring wraps the 44px hit area: 152×51.", "The words plus 2px, radius 3: 152×21.", "No ring. Today a press also draws the 152×51 ring (Main board)."))
ICON = page("Icon button", 1900, 800, cls_board("Icon button", "The feed's ✕. The phone box is 44px, the desktop's 32px; the ring is a 32px square at both.",
  "dismiss", True, "A 48×48 ring on the phone, around a 13px ✕.", "A 32px square, radius 8: 6px inside the phone's box, on the desktop's.", "No ring (shipped)."))
CHIP = page("Chip", 1900, 800, cls_board("Chip", "Collection's quick filters, focus on Two-card combos. The pill sits in a 44px box (its hit).",
  "chip", True, "On the 44px box: square corners, and on the phone the scroller clips it to two bars.", "On the pill, 2px off, fully rounded.", "No ring (shipped)."))
TILE = page("Tile", 1300, 2000, cls_board("Tile", "A precon tile. The whole tile is the press (a link stretched over it).",
  "tile", True, "Only the set name rings.", "The tile's edge, 2px off, following its 9px/10px radius. On the dark ground, never on the art.", "No ring (shipped)."))
def unchanged(title, sub, targets):
    b = head(title, sub)
    for t, nm, ck, ch in targets:
        for w in (390, 1300):
            b += row(f(k("prop", w, t, "held"), f"{nm}, pointer press · {w}", ch, "F1"),
                     f(k("prop", w, t, "key"), f"{nm}, keyboard · {w}", ck, "F3"), gap=32)
    return b
ROWS = page("Rows and segments", 1400, 3700, unchanged("Rows and segments", "Already on the rule: drawn here so every class has its frames. No change.", [
  ("combo-line", "Combo line", "The line, 2px off, radius 6 (#3869).", "No ring since #3869."),
  ("row", "Ways to add row", "The row; desktop rows keep their 8px radius.", "No ring."),
  ("segment", "Switch segment", "The segment, 2px off.", "No ring; the chosen fill is the pressed state.")]))
FIELD = page("Fields and buttons", 1400, 2700, unchanged("Fields and buttons", "Fields show their look on a tap too (F2). Buttons: the ring sits 2px off; the bone button keeps a dark gap (F6).", [
  ("field", "Search", "Accent border + 16% halo.", "The same look: a tap focuses the field for typing.", ),
  ("primary", "Primary", "2px off, on the dark ground.", "No ring."),
  ("ghost", "Ghost", "2px off.", "No ring.")]))
def surf():
    b = head("Dark and light surfaces", "The proposed keyboard rings in the two hardest themes: Phyrexia (accent 3.89–4.51:1 on its dark grounds) and Ixalan (1.58:1 on bone). The ring stays on the dark ground, outside bone and art.")
    for th, nm in (("phyrexia", "Phyrexia"), ("ixalan", "Ixalan")):
        b += h2(nm)
        b += row(*[f(k("prop", 390, t, "key", th), f"{lab} · 390", cap) for t, lab, cap in [
            ("primary", "Bone button", "Dark gap between ring and bone."),
            ("tile", "Tile", "Outside the art."),
            ("deck-link", "Text", "Hugs the words."),
            ("chip", "Chip", "On the pill."),
            ("dismiss", "Icon", "32px square.")]], gap=28)
    return b
SURF = page("Surfaces", 2300, 1500, surf())

files = {"Main.dc.html": MAIN, "Text.dc.html": TEXT, "Icon.dc.html": ICON, "Chip.dc.html": CHIP, "Tile.dc.html": TILE, "Rows.dc.html": ROWS, "Fields.dc.html": FIELD, "Surfaces.dc.html": SURF}
if mode == "keys":
    print("\n".join(sorted(set(USED)))); sys.exit()
os.makedirs(out, exist_ok=True)
for kk, v in files.items(): open(os.path.join(out, kk), "w").write(v)
print("wrote", list(files), "missing" if "MISSING" in "".join(files.values()) else "")
