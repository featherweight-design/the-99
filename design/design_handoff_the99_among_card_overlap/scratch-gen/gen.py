# Among card overlap R1 (2026-12-10): canvas boards. python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
mode, out = sys.argv[1], sys.argv[2]
tok = open("/mnt/project-files/token-scan-manage/scratch-gen/gen.py").read()
exec(tok[tok.index("FONT = "):tok.index("SZ = ")])
SUPPORT = "./support.js"
BLOB = json.load(open(os.path.join(HERE, "..", "blobs.json")))
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"
def f(key, label, cap, t=None, show=None):
    w, h = SZ[key]; return fig(key, w, h, label, cap, show_w=show or w, t=t)
def calls(cs): return "\n".join(rule(c, t) for c, t in cs)

CALLS = [
 ("A1", "<b>The rank stays in its column.</b> A rank wider than the column wraps at its spaces, right aligned: <i>tied 5th</i> over <i>of 21</i>. The median line under it does the same when it is wide (<i>median</i> over <i>$1,389</i>). Nothing in the right column reaches into the strip, at any marker position."),
 ("A2", "<b>The value label is unchanged.</b> It keeps its three placements: hung from the marker's left edge near the left end, centred in the middle, ending at the marker's right edge near the right end. At the right end it reaches at most 6px past the strip into the 10px gap, so at least 4px stays clear of the rank (measured)."),
 ("A3", "<b>Frame, row order, columns and bar scale unchanged.</b> Phone 74 · strip · 72, desktop 112 · strip · 110, same lo/hi ends. Desktop never wraps for up to 99 decks: <i>tied 20th of 21</i> is 108px in its 110px column."),
 ("A4", "<b>A wrapped row grows by 1px</b> (53px against the 52px minimum). No new copy, no new tokens, nothing dims."),
]
WHY = "Why the rank and not the label: at 390 the rank column is 72px, and every <i>tied</i> rank is 101 to 108px wide in 12px mono. It is set not to wrap and aligned right, so it runs 29 to 36px left into the strip. It covers the marker's label near the right end, and in every position it also covers the strip's top end figure (the <i>38</i> under Lands). Moving the label would leave that second overlap."
MEAS = """<table style="border-collapse:collapse;font:13px 'IBM Plex Mono',monospace;color:#C9CDDA">
<tr style="color:#959AAD"><td style="padding:4px 18px 4px 0">390, right end</td><td style="padding:4px 18px">rank</td><td style="padding:4px 18px">today: label to rank</td><td style="padding:4px 18px">proposed</td></tr>
<tr><td style="padding:4px 18px 4px 0">Lands 37</td><td style="padding:4px 18px">tied 5th of 21</td><td style="padding:4px 18px;color:#E8A25C">−5px (over)</td><td style="padding:4px 18px">24px clear</td></tr>
<tr><td style="padding:4px 18px 4px 0">Card draw 15</td><td style="padding:4px 18px">tied 1st of 21</td><td style="padding:4px 18px;color:#E8A25C">−25px (over)</td><td style="padding:4px 18px">4px clear</td></tr>
<tr><td style="padding:4px 18px 4px 0">Deck value $2,488.00</td><td style="padding:4px 18px">1st of 21 / median $1,389</td><td style="padding:4px 18px;color:#E8A25C">−2px (over)</td><td style="padding:4px 18px">4px clear</td></tr>
<tr><td style="padding:4px 18px 4px 0">any row, top end figure</td><td style="padding:4px 18px">tied …</td><td style="padding:4px 18px;color:#E8A25C">−19 to −26px</td><td style="padding:4px 18px">10px clear</td></tr>
</table>"""

b = head("This deck among yours: rank over the value label, R1",
  "Decks › Stats, the This deck among yours card, rendered from current main (234357b) with a sample of 21 decks. The chosen deck, HD - Gishath, sits at the left end, the middle or the right end of every strip, with long (<i>tied …</i>) and short ranks mixed. One class change: the rank wraps inside its column instead of running into the strip.")
b += panel("The calls", calls(CALLS))
b += para(WHY)
b += MEAS
b += h2("Right end, phone 390", "Today above the fix. Lands is your example: 37, tied 5th of 21.")
b += row(f("ao-base-right-390", "Today", "<i>37</i> under <i>tied</i>; <i>tied 1st of 21</i> over <i>15</i>; ranks over the 38, 17 and 15 end figures."),
         f("ao-prop-right-390", "Proposed", "Each tied rank on two lines; the median $1,389 too.", "A1 A2"), gap=48)
b += para("Every position, phone and desktop: the Right end, Middle and Left end boards.")
MAIN = page("Among card overlap", 1100, 2200, b)

def pos_board(name, key, sub, cap390, cap1300, extra=""):
    b = head(name, sub)
    b += extra
    b += row(f(f"ao-prop-{key}-390", "Phone 390", cap390, "A1"), f(f"ao-prop-{key}-1300", "Desktop 1300", cap1300, "A3"), gap=48)
    return b
RIGHT = page("Right end", 1100, 1800, pos_board("Right end", "right",
  "Mana value 1st, Lands tied 5th, Ramp tied 2nd, Card draw tied 1st, Removal 3rd, Deck value 1st (the longest label, $2,488.00, and a four-figure median).",
  "Tied ranks wrap; short ranks stay one line. Labels end at the marker, 4px or more clear of the rank.",
  "Unchanged from today: every rank fits its 110px column.",
  row(f("ao-base-right-1300", "Desktop today", "Already clear; the fix changes nothing here.", show=614), gap=48)))
MIDDLE = page("Middle", 1100, 1000, pos_board("Middle", "middle",
  "Ranks 9th to 12th, tied and not: tied 11th of 21 is the widest rank a middle marker gets with 21 decks.",
  "Centred labels never reached the rank; the tied ranks now also stay off the strip's top end figure.",
  "Unchanged from today."))
LEFT = page("Left end", 1100, 1000, pos_board("Left end", "left",
  "Lands and Card draw tied 20th of 21, the longest rank 21 decks can print; the others 19th and 21st of 21.",
  "Labels hang right from the marker, far from the rank; tied 20th of 21 wraps to tied 20th / of 21.",
  "Unchanged from today: tied 20th of 21 is 108px in 110."))

files = {"Main.dc.html": MAIN, "Right.dc.html": RIGHT, "Middle.dc.html": MIDDLE, "Left.dc.html": LEFT}
os.makedirs(out, exist_ok=True)
for k, v in files.items(): open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
