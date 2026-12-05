# Life tracker playtest fixes (2026-12-05): boards for the canvas (/_blob urls) or the repo (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js" if mode == "canvas" else "../support.js"
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"

def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="{SUPPORT}"></script>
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1200px">{sub}</p>
</div>'''

def fig(key, w, h, label, cap, show_w=None):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{sw}px;flex:none">
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:18px;border:1px solid #262A35">
<figcaption style="display:flex;flex-direction:column;gap:6px">
<p style="margin:0;font:600 15px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{label}</p>
<p style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</p>
</figcaption>
</figure>'''

def row(*figs, gap=48):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def para(t, c="#B1B6C7", size=15):
    return f'<p style="margin:0;font-size:{size}px;line-height:1.6;color:{c}">{t}</p>'

def call(code, title, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<div style="display:flex;flex-direction:column;gap:4px"><p style="margin:0;font:600 15px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</p>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p></div>
</div>'''

def panel(title, inner, w):
    return f'''<section style="width:{w}px;box-sizing:border-box;flex:none;display:flex;flex-direction:column;gap:16px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''

PH, TW = 390, 720  # phone frame width, tablet frame shown width
files = {}

calls = panel("The calls", "\n".join([
    call("T1", "Bigger End turn and sheet buttons", "End turn draws 48 px tall on a phone (was 40), its icon-only circle 48 (was 44), and 56 px on a tablet's foot (was 48). The panel's sheet button and the sheet's close button draw 48 on a phone and 56 on a tablet (were 44 and 52; the close was a bare ×, now a ringed circle like the sheet button). Each takes presses 6 px past its edge."),
    call("T2", "Turns: Track or Off", "Setup gains a Turns row (Track | Off), the same segmented control as Who goes first. Off hides End turn, the turn ring and the strip's round; life, counters and everything else work as now. The Menu gains a Track turns row with the app's switch, so a table can change its mind mid-game (one Undo-able entry). The device remembers the last choice."),
    call("T3", "Counters at the panel, and for everyone", "A counter chip on a panel now opens a quick stepper on that panel (icon, name, − count +; R3 dropped its ›), turned to its seat. Each tap commits at once. The Rad and Poison rows on the Counters tab gain +1 everyone and +1 opponents, each one entry for the table (R1b, from the card research below). So the Mothman player gives the table rad once, and each player ticks their own down from their chip."),
    call("T4", "A bigger ±N", "The pending figure scales with the life number: 25% of it, never under 22 px (was 18 px on every board; R5 took it from 30%). About 30 px on a phone and 42 px on an iPad. R3/R4: life ink and shadow, no halo or colors; gains by +, losses by −."),
    call("T5", "A tap you can see", "Every step flashes the half it landed on: a 24% accent wash that fades over 360 ms, plus the + or − glyph lifts to 1.4× in the accent and settles. The shipped 10% press wash stays while a finger is down. The flash is color only, so it plays under reduced motion; the glyph lift doesn't."),
    call("T6", "Chips scale with the screen", "On a tablet or desktop, a chip's height is 12% of its panel's short side, from 28 px up to 46 px, and its type, icon, art and padding follow. An iPad four-seat panel gets 40 px chips (were 28). Phones keep 24 px. The badge row still fits whole chips and folds the rest into +N."),
]), 1000)
qs = panel("Open questions", "\n".join([
    para("<b>Q1 settled.</b> Turns default to Track, and the device remembers the last choice."),
    para("<b>Q2 settled.</b> The quick stepper on every size."),
    para("<b>Q3, R1b.</b> Only rad and poison are ever handed to a whole table. Rad goes to each player (The Wise Mothman: each player gets a rad counter; Nuclear Fallout: each player gets X rad counters). Poison goes to each opponent (Phyresis Outbreak, Prologue to Phyresis: each opponent gets a poison counter). Energy, experience, tickets, speed and the Ring only ever go to their own player; storm is a count of spells, not a player's. So Rad and Poison each get +1 everyone and +1 opponents, and Energy and Experience lose theirs."),
    para("Engineering note: the badge row read a run that fits exactly as too long (clientWidth rounds down), which hid Max's last chips behind +2 once chips scaled. The proposal measures with 1 px of slack.", "#959AAD", 14),
]), 480)
main = head("Life tracker playtest fixes", "Six notes from the first playtest. Every frame is the real tracker built from main with the proposed change applied (proposal.diff), mid-game: The Wise Mothman has given every player 3 rad, and you (Chris, Sai) also carry commander damage, poison, tax and energy. Before frames are main as shipped.") + \
    '<div style="display:flex;gap:40px;align-items:flex-start">' + calls + qs + "</div>"
files["Main.dc.html"] = (page("Life tracker playtest fixes", 1600, 1240, main), 1600, 1240, "Main · the calls")

t1 = head("T1 · Bigger End turn and sheet buttons", "Phone frames at 390 × 844, iPad at 1180 × 820.") + row(
    fig("base-p4", 390, 844, "Shipped · phone, 4 seats", "End turn 40 px tall; the sheet button 44."),
    fig("prop-p4", 390, 844, "This round · phone, 4 seats", "End turn 48 px with a 60 px press; the sheet button 48. The controls row grows 4 px; the life area gives it up."),
    fig("base-t4-sheet", 1180, 820, "Shipped · iPad sheet", "The close is a bare × in a 44 px box.", TW),
    fig("prop-t4-sheet", 1180, 820, "This round · iPad sheet", "A 48 px ringed circle, like the sheet button that opened it, pressing 6 px past its edge.", TW),
)
files["T1-Tap.dc.html"] = (page("T1 tap size", 2500, 1240, t1), 2500, 1240, "T1 · End turn and sheet buttons")

t2 = head("T2 · Turns: Track or Off", "Off is for tables that don't pass turns on the tracker. Who goes first stays, since the roll still picks who starts.") + row(
    fig("prop-p-setup", 390, 844, "Setup · the Turns row", "Track | Off between Starting life and Who goes first. Its line says what Track adds; with Off it reads Just life and counters."),
    fig("prop-p4-off", 390, 844, "Phone · turns off", "No End turn, no turn ring, no round in the strip. The strip's buttons take the room."),
    fig("prop-t4-off", 1180, 820, "iPad · turns off", "The same: no End turn on Max, no ring, the strip starts at the crown.", TW),
    fig("prop-t4-menu", 1180, 820, "Menu · Track turns", "A row between What's what and Back to the table, with the switch from deck search's Owned only. Flipping it is one history entry, so Undo puts it back.", TW),
)
files["T2-Turns.dc.html"] = (page("T2 turns", 2500, 1240, t2), 2500, 1240, "T2 · Turns: Track or Off")

t3 = head("T3 · Counters at the panel, and for everyone", "The Mothman flow: the Mothman player opens their sheet once and taps +1 everyone on Rad. Each player then taps their own rad chip and steps it down where they sit.") + row(
    fig("prop-t4-quick", 1180, 820, "iPad · tap your rad chip", "The chip lights and a quick stepper opens under the controls row, on your panel and facing you. − and + commit at once. Tap off, the chip again, or Escape closes it.", TW),
    fig("prop-p4-quick", 390, 844, "Phone · the same stepper", "On a sideways seat it turns with the panel. It covers part of the life number while open."),
    fig("prop-t4-sheet", 1180, 820, "Counters tab · +1 everyone, +1 opponents", "Rad and Poison carry both under their hint: everyone still in, or everyone but this seat. Each is one entry for the table; Undo takes it back in one.", TW),
    fig("prop-p4-sheet", 390, 844, "Phone sheet · the same rows", "On a narrow sheet the two buttons take their own line under the stepper."),
)
files["T3-Counters.dc.html"] = (page("T3 counters", 2500, 1240, t3), 2500, 1240, "T3 · Counters at the panel, and for everyone")

t45 = head("T4 + T5 · The ±N and the tap", "Three taps on your − half, frozen 90 ms after the last one, so the flash shows at its peak. The ±N and flash scale on every board.") + row(
    fig("base-p4-pend", 390, 844, "Shipped · phone", "−3 at 18 px, and only the 10% press wash, which a quick tap barely draws."),
    fig("prop-p4-pend", 390, 844, "This round · phone", "−3 at 25% of the number, by the − half. The half you tapped flashes and its − lifts in the accent."),
    fig("base-t4-pend", 1180, 820, "Shipped · iPad", "−3 is still 18 px beside a 160 px life number.", TW),
    fig("prop-t4-pend", 1180, 820, "This round · iPad", "−3 at 25% of the number, about 42 px; the same flash.", TW),
)
files["T45-Press.dc.html"] = (page("T4 T5 press", 2500, 1240, t45), 2500, 1240, "T4 + T5 · ±N and tap flash")

t6 = head("T6 · Chips scale with the screen", "iPad 1180 × 820. Phones are unchanged at 24 px.") + row(
    fig("base-t4", 1180, 820, "Shipped · 4 seats", "28 px chips on 490 × 305 panels.", TW),
    fig("prop-t4", 1180, 820, "This round · 4 seats", "40 px chips (12% of the panel's short side), type and icons with them. Every chip still fits.", TW),
    fig("base-t6", 1180, 820, "Shipped · 6 seats", "28 px chips.", TW),
    fig("prop-t6", 1180, 820, "This round · 6 seats", "40 px chips. Your five no longer fit beside the sheet button, so three fold into +3, which opens the shipped quick look.", TW),
)
files["T6-Chips.dc.html"] = (page("T6 chips", 1700, 1500, t6), 1700, 1500, "T6 · Chips scale")

r2 = head("R2 · The +N card acts, and counters you've used stay at 0", "Hugh asked how players act on +N and what happens when a counter hits 0 and comes back. Two changes. Try them live in the playable tracker: https://claude.ai/artifact/EsyeDMZZ8y9K9xfrCnukAL") + row(
    call("R2a", "Every row in the +N card is a button", "Tapping +N opens the shipped quick look, now with a › on each row. A counter row (Poison, Energy, Rad) opens the same quick stepper the chips open, right there on the panel. Commander damage and Tax rows open the sheet on that tab. The card lists everything +N holds, so a player never has to guess."),
    call("R2b", "A counter you have used keeps a dimmed chip at 0", "Once a counter has gone above 0 this game, it stays on the panel at 0, dimmed and placed last, so tapping it brings it straight back up. Counters never used stay hidden. City's blessing and Dungeon are left out, since they don't count down. When space runs short, the dimmed chips fold into +N first."),
) + row(
    fig("prop-r2-t6-peek", 1180, 820, "iPad · 6 seats · +N open", "Chris's +3 opened. Rad sits at 0 in the list; every row ends in › and acts.", TW),
    fig("prop-r2-t6-step", 1180, 820, "iPad · 6 seats · Rad tapped in the card", "The quick stepper opens on the panel with Rad at 0, ready for +.", TW),
) + row(
    fig("prop-r2-t4", 1180, 820, "iPad · 4 seats", "Chris's Rad at 0 keeps a dimmed chip, last in the row.", TW),
    fig("prop-r2-p4", 390, 844, "Phone · 4 seats", "Same dimmed Rad 0 chip on a phone, last in Chris's chips."),
    fig("prop-r2-p6-peek", 390, 844, "Phone · 6 seats · +N open", "The same rows on a phone, 36 px tall."),
)
files["R2-PlusN.dc.html"] = (page("R2 +N and counters at 0", 2500, 2400, r2), 2500, 2400, "R2 · +N card acts, counters stay at 0")

r3 = head("R3 · Hugh's prototype notes", "All of this is live in the playable tracker: https://claude.ai/artifact/EsyeDMZZ8y9K9xfrCnukAL") + row(
    call("R3a", "Counter icons at one size", "Energy had taken the commander art's 76% of the chip, and Poison kept a fixed 12 px on scaled tablet chips. The official art now sizes with the line icons, with Energy scaled to 82% and Poison to 118% inside their boxes so they read as the same size as Rad and Tax."),
    call("R3b", "The quick stepper closes cleanly", "The › to the sheet is gone (it read as a close). A tap anywhere off the card only closes it: the life halves, chips and strip don't also act. Its chip closes it again, and when it was opened from a folded row, +N turns into its ✕, as it does for the quick look."),
    call("R3c", "The ±N stays put", "The life number sits centred in a box at least two figures wide, so the ±N (R4: gains right, losses left) keeps one spot for any life from 0 to 99, and through a change that crosses 10."),
    call("R3d", "The ±N looks like the life", "No dark glow, no green or red: the ±N takes the life number's own ink and soft shadow, and its sign says which way. The tap flash still marks the half you tapped."),
    call("R3e", "The Menu stays put", "Superseded by R4b: Track turns adds or drops the round at once, and the Menu stays pinned where it opened."),
    call("R3f", "Hold on commander damage runs by one", "Hits are mostly 2 to 8, so a run by ten would overshoot nearly every one. Holding − or + runs by one about 9 times a second after the life's own hold delay, stops at 0 and at 21, and commits as one entry (one Undo) when you lift."),
) + row(
    fig("r3-t4-pend", 1180, 820, "iPad · ±N", "27 to 7 with twenty taps: the −20 hasn't moved from where −1 sat. Life ink, no plate.", TW),
    fig("r3-t6-step", 1180, 820, "iPad · stepper from a folded row", "+N is now the ✕ that closes it; no › on the card.", TW),
) + row(
    fig("r3-menu", 1180, 820, "iPad · Track turns switched off", "The round dropped at once; the Menu stayed pinned where it opened.", TW),
    fig("r3-hold", 1180, 820, "iPad · holding + on Ghalta", "6 to 13 in about a second, in the accent while it runs.", TW),
    fig("r3-p4-step", 390, 844, "Phone · Energy stepper", "The phone's chips with the evened icons."),
)
files["R3-Notes.dc.html"] = (page("R3 notes", 2500, 2600, r3), 2500, 2600, "R3 · Prototype notes")

r4 = head("R4 · Gains by +, losses by −; the round on the flip", "Replaces R3c and R3e. Live in the playable tracker: https://claude.ai/artifact/EsyeDMZZ8y9K9xfrCnukAL") + row(
    call("R4a", "Each side keeps its own count", "Gains hang off the life number's right edge, by +, and losses off its left, by −. Three + and two − show +3 and −2 while the life reads their sum (+1); both stay put from 0 to 99 and commit as one entry. White ink, the life's shadow, as approved in R3. R5: 25% of the life (min 22 px) and a 250 ms fade (was 400)."),
    call("R4b", "The round comes and goes with the switch", "Track turns now adds or drops the round the moment it flips, both ways. The Menu stays pinned where it opened (its button can slide out from under it by one slot) and lets go when it closes."),
) + row(
    fig("r4-t-split", 1180, 820, "iPad · + + + − −", "−2 by the − half, +3 by the + half; 27 reads 28.", TW),
    fig("r4-t-menu-on", 1180, 820, "iPad · Track turns switched back on", "The round is back at once; the Menu hasn't moved.", TW),
    fig("r4-p-split", 390, 844, "Phone · + + + − −", "The same split on a phone seat."),
)
files["R4-Split.dc.html"] = (page("R4 split", 2500, 1500, r4), 2500, 1500, "R4 · Split ±N, round on flip")

os.makedirs(out, exist_ok=True)
for name, (html, w, h, t) in files.items():
    open(os.path.join(out, name), "w").write(html)
order = ["Main.dc.html", "T1-Tap.dc.html", "T2-Turns.dc.html", "T3-Counters.dc.html", "T45-Press.dc.html", "T6-Chips.dc.html", "R2-PlusN.dc.html", "R3-Notes.dc.html", "R4-Split.dc.html"]
boards = {"Main.dc.html": {"x": 0, "y": 0}, "T6-Chips.dc.html": {"x": 1680, "y": 0}, "R2-PlusN.dc.html": {"x": 3500, "y": 0}, "R3-Notes.dc.html": {"x": 6200, "y": 0}, "R4-Split.dc.html": {"x": 8900, "y": 0}}
y = 1620
for k in order[1:5]:
    boards[k] = {"x": 0, "y": y}; y += files[k][2] + 120
for k in boards:
    boards[k].update({"w": files[k][1], "h": files[k][2], "title": files[k][3]})
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T08:00:00Z"}, "title": "Life tracker · Playtest fixes", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}
json.dump(canvas, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", len(files))
