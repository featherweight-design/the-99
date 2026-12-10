# Shell motion + Collection foil (2026-12-10): canvas boards. python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "..", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
PROTO = "https://claude.ai/artifact/JPu6T6G55FBFJw7evCniqx"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or min(w, 1780), t=t)
def link(t): return f'<a href="{PROTO}" style="color:{A};font-weight:600">{t}</a>'

def bez(x1, y1, x2, y2, n=60):
    pts = []
    for i in range(n + 1):
        t = i / n
        x = 3*(1-t)**2*t*x1 + 3*(1-t)*t**2*x2 + t**3
        y = 3*(1-t)**2*t*y1 + 3*(1-t)*t**2*y2 + t**3
        pts.append((x, y))
    return pts
def curves_svg():
    W, H, L, B = 760, 330, 56, 40
    pw, ph = W - L - 24, H - B - 24
    def path(c, ms, col, dash=""):
        p = " ".join(f"{L + x*ms/320*pw:.1f},{24 + ph - y*ph:.1f}" for x, y in bez(*c))
        return f'<polyline points="{p}" fill="none" stroke="{col}" stroke-width="3" {dash}/>'
    ticks = "".join(f'<line x1="{L+t/320*pw:.1f}" y1="{24+ph}" x2="{L+t/320*pw:.1f}" y2="24" stroke="#262A35"/><text x="{L+t/320*pw:.1f}" y="{H-14}" fill="#959AAD" font-size="12" font-family="IBM Plex Mono" text-anchor="middle">{t}</text>' for t in (0, 80, 160, 200, 240, 320))
    return f'''<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="Easing curves against time in milliseconds" style="flex:none;background:#11131A;border:1px solid #262A35;border-radius:14px">
{ticks}<line x1="{L}" y1="24" x2="{L}" y2="{24+ph}" stroke="#3A3F4D"/>
<text x="{L-10}" y="30" fill="#959AAD" font-size="12" font-family="IBM Plex Mono" text-anchor="end">100%</text><text x="{L-10}" y="{24+ph}" fill="#959AAD" font-size="12" font-family="IBM Plex Mono" text-anchor="end">0</text>
{path((0.2,0.7,0.2,1), 200, A)}{path((0.45,0,0.55,1), 320, "#7FC8A9")}{path((0.45,0,0.55,1), 200, "#8FA7FF")}{path((0.4,0,1,1), 160, "#C96B6B", 'stroke-dasharray="6 5"')}
</svg>'''
def key(col, t, dash=False):
    sw = f'border-top:3px {"dashed" if dash else "solid"} {col}'
    return f'<div style="display:flex;gap:10px;align-items:center"><span style="width:28px;{sw}"></span><span style="font-size:14px;color:#C9CDDA">{t}</span></div>'
KEYS = key(A, "Nav highlight · 200ms <code>--motion-quick</code> · <code>--motion-ease-out</code>") + key("#7FC8A9", "Header back, Your deck bar, dock back · 320ms <code>--motion-duration</code> · <code>--motion-ease</code> (R2)") + key("#8FA7FF", "Header away, Your deck bar, dock away · 200ms <code>--motion-quick</code> · <code>--motion-ease</code>") + key("#C96B6B", "Today's header away · 160ms ease-in (retires)", True)

def table(rows, head):
    th = "".join(f'<th style="text-align:left;padding:8px 12px;font:600 13px \'IBM Plex Sans\';color:#959AAD;border-bottom:1px solid #262A35">{h}</th>' for h in head)
    tr = "".join("<tr>" + "".join(f'<td style="padding:9px 12px;font-size:14px;color:#C9CDDA;border-bottom:1px solid #1C1F28;vertical-align:top">{c}</td>' for c in r) + "</tr>" for r in rows)
    return f'<table style="border-collapse:collapse;width:100%;max-width:1780px"><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'

NCALLS = [
 ("N1", "<b>One wash per bar, and it travels.</b> The shipped chosen look (16% accent wash; 12px radius in the tab bar, 10px in the rail) is drawn once, under the slots, and goes to the slot that was <i>pressed</i>, on the frame of the press (engineering's lag fix sets it), else the current page's slot. The slots stop drawing a wash of their own."),
 ("N2", "<b>Timing.</b> <code>translate</code> and size over <code>--motion-quick</code> (200ms) on <code>--motion-ease-out</code>, no beat: it answers a press (Hugh 2026-10-12, press feedback eases only). The ink (icon to <code>--accent-text</code>, label to <code>--fg</code>, the old slot back to <code>--fg-faint</code>) turns over the same 200ms and curve, so wash and ink land together. The rail slides vertically, same numbers."),
 ("N3", "<b>Cancelled navigation</b> (Back, a refused or abandoned load, the press undone): the wash slides back to the current page's slot from wherever it is, same curve, never a snap. Cancelled mid-slide, it reverses and takes only the time it had travelled (about 180ms when cancelled 90ms in, the browser's own reversal)."),
 ("N4", "<b>Another press mid-slide</b> retargets from where the wash is, a fresh 200ms from there."),
 ("N5", "<b>A page with no slot</b> (Settings, a card's page): the wash fades where it stands over <code>--motion-exit-quick</code> (140ms). Arriving at a slotted page from none, it fades in at its slot over 200ms, no slide. A page load places it with no motion."),
 ("N6", "<b>Unchanged:</b> reduced motion jumps; the first-run locked bar keeps its own per-slot wash and a locked slot never moves the wash (it opens its note); locked slots keep their shipped look (the 0.5 dim rule is not touched); the 4px pending pip stays. The rail's hover-coloured pending fill retires: the wash is already on that slot."),
]
HCALLS = [
 ("H1", "<b>Header timing (R2).</b> Back over <code>--motion-duration</code> (320ms) on <code>--motion-ease</code>, the in-out curve: it starts gently instead of shooting in, which R1's ease-out did (half way in 60ms). Away over <code>--motion-quick</code> (200ms) on the same curve, replacing 160ms ease-in, which left at full speed and read as a cut. No beat. The shadow comes with it."),
 ("H2", "<b>One source.</b> <code>--header-ms</code> and <code>--header-ease</code> are written as the tokens themselves, so everything that rides under the header reads the same numbers."),
 ("H3", "<b>The Your deck bar moves WITH the header, not after it (R2: one clock).</b> <code>--header-offset</code> now changes in the same commit that moves the header, and the bar (<code>data-rides-header</code>) is handed the difference as a compositor <code>translate</code> that runs to 0 on the header's length and curve. Its top edge and the header's bottom edge are one moving line: measured gap 0px every frame, at full speed and at 4× and 6× CPU slowdown. R1's <code>top</code> transition started a frame early and ran on the main thread: 15px gap, 52px on a slow phone, which was the flash of card rows. Today the bar jumps 79px at once. Phone only: the desktop header never slides."),
 ("H3b", "<b>The other heads that ride under the header</b> take the same class in the build: Collection's filter bar, the announcements archive head, the admin heads. Same look, no new call."),
 ("H4", "<b>Deck search dock</b> (Add a card by name): the header's timing at the foot (away 200ms, back 320ms, both <code>--motion-ease</code>), and the header's travel (8px down sends it, 12px up from the lowest point brings it, today 6px each way), so the two leave and come back on the same stretch of scroll. Still always shown near the top and at the page's foot, and focus brings it back."),
 ("H5", "<b>Reduced motion:</b> header, bar and dock all jump, as shipped. The gap bug is engineering's separate fix; these frames assume the bar's top edge sits on the header's bottom edge."),
]
FCALLS = [
 ("F1", "<b>One rule, card-wide.</b> The glint shows when you own any foil or etched copy of the card, in any printing: the test the Foil quick chip already uses. Today it shows only when every copy of the drawn printing is foil, so pressing Foil lists cards with no mark (left frame below)."),
 ("F2", "<b>Every copy foil: the glint alone</b>, exactly as shipped. <b>Some copies foil: the glint, then how many</b>, 2px after it in the meta line's mono, <code>--fg-muted</code>, so <i>✦1</i> beside <i>×2</i> reads as one of two. Tile: first on the meta line (its shipped place), before the in-use chip or the TOKEN chip. Row: in the count column after <i>×N</i>, as shipped; on a phone a part tally after <i>×10</i> or more wraps under the count, so the name column is never reached."),
 ("F3", "<b>Etched</b> uses the same glint (R4: one ink for foil and etched); its tooltip and spoken name say etched. A mix of foil and etched counts both in the one number."),
 ("F4", "<b>The film over the art is unchanged:</b> only when every copy of the drawn printing shares one foil finish. A part-foil card gets the marker, never a partial film."),
 ("F5", "<b>Words.</b> Tooltip: <i>1 of your 2 copies is foil.</i> / <i>2 of your 3 copies are etched foil.</i> Spoken after the name: <i>, 1 of 2 foil</i>. The key's <i>foil</i> entry is unchanged."),
 ("F6", "<b>No art needed:</b> the marker is a fact about copies, not the film, so a card drawn on its colour ground carries it too. It still takes one mark's room on the meta line, as shipped."),
]

# ---------------- Main
b = head("Shell motion and Collection foil",
  "Three polish items for the Dec 12 soft launch, drawn on current main (f28a9cd7) and running in the real shell: the nav highlight travels, the header and Your deck bar move as one, and Collection marks a card with some foil copies. Every value is an existing motion token; phone and desktop share the same calls. "
  + link("Open the playable prototype") + " to press, scroll and cancel in both builds side by side.")
b += row(panel("Nav highlight", "\n".join(rule(c, t) for c, t in NCALLS)), panel("Header and Your deck bar", "\n".join(rule(c, t) for c, t in HCALLS)), gap=28)
b += panel("Foil in Collection", "\n".join(rule(c, t) for c, t in FCALLS))
b += h2("The timing, on the tokens", "Every curve is a shipped token. Nothing gets a beat (<code>--motion-delay</code>): each motion answers a press or the thumb. R2: the header family moved to the in-out curve.")
b += f'<div style="display:flex;gap:32px;align-items:center;flex-wrap:wrap">{curves_svg()}<div style="display:flex;flex-direction:column;gap:12px">{KEYS}</div></div>'
b += table([
 ["Nav wash, tab bar and rail", "200ms <code>--motion-quick</code>", "<code>--motion-ease-out</code>", "Instant jump after the page lands"],
 ["Nav ink (icon, label)", "200ms", "<code>--motion-ease-out</code>", "Instant"],
 ["Nav wash, no slot", "fade 140ms <code>--motion-exit-quick</code> / in 200ms", "<code>--motion-ease</code>", "Gone at once"],
 ["Header back", "320ms <code>--motion-duration</code>", "<code>--motion-ease</code> (R2)", "200ms ease-out"],
 ["Header away", "200ms <code>--motion-quick</code>", "<code>--motion-ease</code>", "160ms ease-in"],
 ["Your deck bar", "the header's, same commit, compositor", "the header's", "Jumps 79px on frame 1"],
 ["Deck search dock", "320ms back / 200ms away", "<code>--motion-ease</code> both", "200ms in-out both ways, 6px trigger"],
], ["Moving part", "Length", "Curve", "Today"])
b += h2("Checked against the constraints")
b += "\n".join(rule(c, t) for c, t in [
 ("C1", "<b>Motion tokens only:</b> <code>--motion-quick</code>, <code>--motion-duration</code>, <code>--motion-exit-quick</code>, <code>--motion-ease</code>, <code>--motion-ease-out</code>. No new token, no new number."),
 ("C2", "<b>Parity:</b> the wash runs the same in the phone tab bar and the desktop rail (touch and pointer rails). The header slide is phone only because only the phone has a sliding header; the desktop Your deck bar is pinned at the top and never moves. Foil marker drawn at 390 and 1300 in tiles and rows."),
 ("C3", "<b>0.5 dim:</b> no unavailable control is added or changed. Locked nav slots keep their shipped dim; nothing waiting dims."),
])
b += h2("Open questions (drawn with the recommendation)")
b += "\n".join(rule(c, t) for c, t in [
 ("Q1", "The deck page's tiles and rows also show nothing for a part-foil card. Same tally there? <b>Rec: yes, as a follow-up;</b> this brief is Collection."),
 ("Q2", "If 320ms back feels slow on a device, the next step down is 240ms, which is not a token. <b>Rec: ship 320 and judge it in the prototype first.</b>"),
])
MAIN = page("Shell motion and Collection foil", 1900, 2520, b)

# ---------------- Nav
b = head("The nav highlight travels", "Rendered from the proposal running in the real shell, frames stepped in time. The pressed slot gets the wash at the press; the page lands whenever the server answers. " + link("Try it in the prototype") + " with a slow server (2s) and the Cancel button.")
b += h2("Phone tab bar · Decks to Collection", "From the press. 50ms in it is most of the way there; 200ms it has landed, ink with it.")
b += f("n-navphone-go", "Press", "The wash leaves Decks on the press frame and lands on Collection at 200ms.", "N1 N2")
b += h2("Phone tab bar · cancelled", "Home was pressed from Decks, and the navigation cancelled 90ms in (frame 0 is the cancel). The wash turns round from where it is and is back on Decks in about 180ms.")
b += f("n-navphone-cancel", "Cancel", "Back to the page you are on, same curve, no snap.", "N3")
b += h2("Desktop rail · press, then a cancel", "The pointer rail at 1280: same 200ms, vertical. Right: Home pressed from Decks, cancelled 90ms in (the hover fill on Home is the pointer still over it).")
b += row(f("n-navrail-go", "Rail press", "Decks to Collection.", "N2", show=590), f("n-navrail-cancel", "Rail cancel", "Home, then back to Decks.", "N3", show=590))
b += h2("The calls")
b += "\n".join(rule(c, t) for c, t in NCALLS)
NAV = page("Nav highlight", 1900, 2200, b)

# ---------------- Header
b = head("Header and Your deck bar move as one (R2)", "Phone 390, the deck page from main with sample cards, frames stepped in time from the scroll that starts each move. Top of each pair is main today, bottom is R2. R2 fixes the flash of card rows between the header and the bar, and slows the entrance by moving it to the in-out curve. " + link("Scroll it yourself in the prototype") + " (Slow motion ×4 shows the curves).")
b += h2("What was wrong in R1, measured", "The gap between the header's bottom edge and the bar's top edge, sampled every frame while the header comes back (Chromium, 390 wide).")
b += table([
 ["Today (main)", "79px", "79px", "Bar jumps at once, header follows in 200ms"],
 ["R1", "15px", "52px", "Bar's <code>top</code> transition started a frame before the header and ran on the main thread"],
 ["R2", "0px", "0px (6× too)", "Offset written in the header's commit; bar moves by compositor <code>translate</code> on the header's clock"],
], ["Build", "Widest gap, full speed", "Widest gap, 4× CPU slowdown", "Why"])
b += h2("Header comes back (scroll up 40px)", "Today the bar drops 79px on the first frame and the header slides in over it. R2: the bar rides the header's bottom edge for 320ms, starting gently.")
b += f("h2-back-base", "Today", "Bar jumps at 0ms, header lands at 200ms.", show=1780)
b += f("h2-back-prop", "R2", "One edge, in-out over 320ms: 40ms in it has barely moved, 160ms it is half way.", "H1 H3", show=1780)
b += h2("Header goes away (scroll down)", "Today the bar jumps up under the header while it leaves at full speed. R2: both ease off together over 200ms.")
b += f("h2-away-base", "Today", "160ms ease-in; bar jumps to the top at once.", show=1780)
b += f("h2-away-prop", "R2", "200ms in-out; bar follows the header's edge.", "H1 H3", show=1780)
b += h2("Deck search dock", "At the foot, above the tab bar: away, then back.")
b += row(f("d-away-base", "Today, away", "200ms in-out.", show=880), f("d-back-base", "Today, back", "200ms in-out.", show=700), gap=40)
b += row(f("d-away-prop", "R2, away", "200ms <code>--motion-ease</code>.", "H4", show=880), f("d2-back-prop", "R2, back", "320ms <code>--motion-ease</code>.", "H4", show=700), gap=40)
b += h2("The calls")
b += "\n".join(rule(c, t) for c, t in HCALLS)
HEAD = page("Header and Your deck bar", 1900, 3600, b)

# ---------------- Foil
b = head("Foil in Collection", "Collection > Cards from main with the sample collection: Ghalta ×2 with 1 foil, Giada ×2 with 1 foil (in use), Jace ×1 foil, Lathliss ×1 etched, Miku ×3 with 2 etched, Zimone ×12 with 3 foil, Treasure (token) ×3 with 1 foil. Left of each pair is main today, right is the proposal.")
b += h2("Phone · 390 · grid", "Today only Jace and Lathliss carry the glint; Ghalta, Giada and Miku have foil copies and show nothing.")
b += row(f("f-grid390-base", "Today", "Part-foil tiles are blank.", show=390), f("f-grid390-prop", "Proposed", "✦1 on Ghalta and Giada (before none free), ✦2 on Miku; Jace and Lathliss unchanged.", "F1 F2 F3", show=390),
         f("f-rows390-base", "Today, rows", "", show=390), f("f-rows390-prop", "Proposed, rows", "×2 ✦1 in the count column.", "F2", show=390), gap=36)
b += h2("Phone · the Foil chip pressed", "The chip already counts part-foil cards (Foil 7). Today half the cards it lists carry no mark.")
b += row(f("f-foilq390-base", "Today", "Ghalta, Giada, Miku, Treasure, Zimone listed with no glint.", show=390), f("f-foilq390-prop", "Proposed", "Every card the chip lists says why.", "F1", show=390), gap=36)
b += h2("Desktop · 1300 · grid")
b += f("f-grid1300-base", "Today", "", show=1300)
b += f("f-grid1300-prop", "Proposed", "Same places as the phone.", "F2", show=1300)
b += h2("Desktop · 1300 · rows")
b += f("f-rows1300-base", "Today", "", show=1300)
b += f("f-rows1300-prop", "Proposed", "Zimone ×12 ✦3 fits the desktop count column.", "F2", show=1300)
b += h2("The tooltip", "Pointer only, the fact tooltip as shipped, with the count in words.")
b += row(f("f-tip", "Tile", "1 of your 2 copies is foil.", "F5", show=700), f("f-tiprow", "Row", "Same sentence on the row's glint.", "F5", show=1000), gap=40)
b += h2("The calls")
b += "\n".join(rule(c, t) for c, t in FCALLS)
FOIL = page("Foil in Collection", 1900, 8060, b)

files = {"Main.dc.html": MAIN, "Nav.dc.html": NAV, "Header.dc.html": HEAD, "Foil.dc.html": FOIL}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files), [len(v) for v in files.values()])
