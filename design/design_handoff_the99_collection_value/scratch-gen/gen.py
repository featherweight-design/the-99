# Collection value over time R1 (2026-12-17): the Value box on Collection > History + the head's worth link.
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *
def p(t): return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'
files = {}
CALLS = [
 ("V1", "<b>Its home is the History tab.</b> The Collection head has no room for another tab or button, and History is already &#34;your collection over time&#34;. The Value box comes first in the tab, under its heading, above the day boxes. Phones reach it through the History tab they already have: the strip is unchanged."),
 ("V2", "<b>Desktop head: the worth joins the stats line.</b> &#34;1,342 cards · 1,108 unique · <u>worth $3,533</u> · last updated today&#34;. Text in a line that is already there, no button; it links to the box (/collection/history#value). Phones have no stats line, so nothing is added there."),
 ("V3", "<b>The box is a DeckBox</b> (Stats, History&#39;s day boxes): band &#34;Value&#34;, the reader&#39;s store on its right (&#34;Mana Pool prices&#34;). The figure in the display face, whole dollars as the Stats page writes money."),
 ("V4", "<b>The change says what made it.</b> Mono line in --success or --danger: &#34;+$277 (+8.5%) in the last 30 days&#34;. Under it, split in two: price moves on cards you held, and cards you added or removed. So a big upload never reads as the market going up."),
 ("V5", "<b>The line is the admin Costs trend&#39;s drawing</b>: 2.5px accent line, 12% accent wash, mono scale top and bottom, dates under. The scale is rounded around the values (not from $0), so a 3% week is visible. Dots on days History lists: green ring = cards added, red ring = cards removed; filled accent = today. A pointer or a finger on the line shows a hairline and its day and figure top right."),
 ("V6", "<b>The range switch offers only what the history spans.</b> The compact segmented switch (Decks&#39; Tiles · Stats). No switch for the first 30 days. Then 30 days (default) · All; 90 days and 1 year join as the history passes them."),
 ("V7", "<b>Moved most:</b> up to five cards with the biggest move across your copies over the range, either way, in History&#39;s own row look (name; set · ×N · then → now; mono delta in green or red). No art, no link in R1."),
 ("V8", "<b>The foot</b> holds the dot key and the Stats Collection card&#39;s caption, word for word: basics not counted · N of M copies priced · store prices, updated today."),
 ("V9", "<b>Early days.</b> Tracking began Dec 17. Day 1: the figure and one line (&#34;Tracking started today. The line starts tomorrow, with the first day prices move.&#34;), no change, chart, switch or movers. Days 2 to 6: the short line over the days so far, change &#34;since Dec 17&#34;, and &#34;Tracking since Dec 17 · 5 days so far&#34; in the foot. From day 7 the foot drops that."),
 ("V10", "<b>When it can&#39;t show.</b> A failed read keeps the band and one line; the rest of History stands (a read, not a press, so no toast). Nothing priced (only basics, or no cards): no box and no head figure."),
 ("V12", "<b>R2 (your Q2): Decks › Stats links here.</b> &#34;Your collection, put to work&#34; gets a foot band with &#34;Value over time ›&#34;, drawn as Last played&#39;s &#34;See every game ›&#34; (13px medium, --accent-text, right). Only when something is priced."),
 ("V11", "<b>What a day&#39;s figure is.</b> The copies you held that day × that day&#39;s price in your store at each copy&#39;s finish (the newest price_history row on or before the day). Basics out. Change store and the line redraws from that store: all three stores are tracked from Dec 17."),
]
main = head("Collection value over time · R2",
  "What your collection is worth now and how that moved, read from the daily price history PR #3900 started. Every frame is the real History tab rendered from main 92558d45 with scratch-gen/proposal.diff. Dates are fixture days: Jan 28 2027 for the settled frames, Dec 17 and Dec 21 2026 for the early ones. Copy is DRAFT for copy-review.")
main += row(panel("Calls", "\n".join(rule(c, t) for c, t in CALLS), 820),
  panel("At a glance", col(
    fig("cv-head", 720, 120, "Desktop head", "The worth in the stats line, a link to the box.", show_w=640),
    row(fig("cv-rest-390", 390, 1648, "History, phone", "Value box first, 30 days.", show_w=260),
        fig("cv-day1-390", 390, 844, "Day 1", "A figure, no line yet.", show_w=260), gap=20), gap=24)), gap=32)
main += h2("Questions, answered 2026-12-17")
main += col(
 rule("Q1", "<b>Daily totals: save one per account.</b> The price run also writes one row per account per store per day (value, priced copies, value of cards added or removed that day). The box reads those plus today&#39;s live figure, so 1 year and All reach past History&#39;s 90 days, and the price/cards split (V4) is a sum."),
 rule("Q2", "<b>Decks › Stats links here: yes.</b> Drawn below as V12."),
 rule("Q3", "<b>Home: wait.</b> Nothing on Home in this feature. Revisit once tracking has a month of data (mid-January)."), gap=16)
main += h2("V12 · Decks › Stats, Your collection card")
main += row(fig("cv-stats-1300", 622, 681, "Desktop", "Foot band, link at its end.", show_w=622),
            fig("cv-stats-390", 390, 802, "Phone", "", show_w=330), gap=28)
files["Main.dc.html"] = page("Collection value over time", 1760, 3200, main)

st = head("Settled: a month in", "Jan 28 2027, 43 days of history. Today first, then the box at 30 days and All, then a finger on the line.")
st += h2("Today")
st += row(fig("cv-base-1300", 1300, 900, "History today, desktop", "", after=False, t="TODAY", show_w=640),
          fig("cv-base-390", 390, 860, "History today, phone", "", after=False, t="TODAY", show_w=300), gap=28)
st += h2("Desktop, 1300")
st += row(fig("cv-rest-1300", 1300, 1453, "30 days", "The default once history passes 30 days.", show_w=640),
          fig("cv-all-1300", 1300, 1453, "All", "Since Dec 17; change and split over the whole span.", show_w=640), gap=28)
st += h2("Phone")
st += row(fig("cv-rest-390", 390, 1648, "390, 30 days", "", show_w=300),
          fig("cv-all-390", 390, 1648, "390, All", "", show_w=300),
          fig("cv-rest-360", 360, 1667, "360", "Split line wraps; switch keeps its size.", show_w=300), gap=28)
st += h2("A pointer or a finger on the line")
st += row(fig("cv-hover-1300", 1300, 750, "Desktop hover", "Hairline, dot filled, Jan 22 · $3,476 top right.", show_w=900),
          fig("cv-hover-390", 390, 750, "Phone, finger down", "Same readout; the page still scrolls vertically.", show_w=300), gap=28)
files["Settled.dc.html"] = page("Settled", 1500, 3900, st)

ea = head("Early days and edges", "Tracking began Dec 17 2026. Day 1, day 5, a year on, a failed read.")
ea += h2("Day 1 · Dec 17")
ea += row(fig("cv-day1-1300", 1300, 900, "Desktop", "Figure and one line. No change, chart, switch, movers or key.", show_w=640),
          fig("cv-day1-390", 390, 844, "Phone", "", show_w=300), gap=28)
ea += h2("Day 5 · Dec 21")
ea += row(fig("cv-day5-1300", 1300, 1229, "Desktop", "Five days of line, change since Dec 17, the tracking note in the foot. No switch yet.", show_w=640),
          fig("cv-day5-390", 390, 1360, "Phone", "", show_w=300), gap=28)
ea += h2("A year on · Jan 2028", "Box only. 30 days · 90 days · 1 year · All; 1 year picked.")
ea += row(fig("cv-later-1300", 1300, 947, "Desktop", "", show_w=640),
          fig("cv-later-390", 390, 1003, "Phone", "Four segments fit at 390.", show_w=300), gap=28)
ea += h2("The read failed")
ea += row(fig("cv-failed-390", 390, 995, "Phone", "Band and one line; History below stands.", show_w=300), gap=28)
files["Early.dc.html"] = page("Early", 1500, 3200, ea)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1760, "h": 3200, "title": "Main · calls and questions"},
 "Settled.dc.html": {"x": 1840, "y": 0, "w": 1500, "h": 3900, "title": "Settled · a month in"},
 "Early.dc.html": {"x": 3420, "y": 0, "w": 1500, "h": 3200, "title": "Early days and edges"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-17T14:30:00Z"}, "title": "Collection value over time", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
