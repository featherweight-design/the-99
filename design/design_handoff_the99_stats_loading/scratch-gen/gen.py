# Stats loading R2 (2026-12-10, follows the approved all-decks Stats redesign): writes the canvas boards (/_blob urls) or the repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys

mode, out = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SUPPORT = "./support.js"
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

def tag(t, on):
    c = ("#0A0B0F", A) if on else ("#C9CDDA", "#262A35")
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:{c[0]};background:{c[1]};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, w, h, label, cap, after=True, show_w=None, t=None):
    sw = show_w or w
    sh = round(h * sw / w)
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{tag(t or ("AFTER" if after else "BEFORE"), after)}<p style="margin:0;font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{label}</p></div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def col(*xs, gap=28):
    return f'<div style="display:flex;flex-direction:column;gap:{gap}px">' + "\n".join(xs) + "</div>"
def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1200px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''


files = {}
CALLS = [
 ("L1", "<b>Where it shows.</b> An arrival at <code>/decks?view=stats</code> from another page (a link, Try it on Stats for your decks, Back) and a direct load or refresh. The <code>/decks</code> pending route reads <code>?view=stats</code>: the overlay draws <code>StatsLoading</code> in place of the crown screen at the same 400 ms (<code>OVERLAY_AFTER_MS</code>), and the shell&#39;s page-load fallback streams it at once."),
 ("L2", "<b>The redesigned page as it lands.</b> Real words where they never change: the Decks title and its two buttons, Decks · Games · Stats with Stats chosen, All decks chosen (every visit starts there), and each card&#39;s band title with its ◆. Shapes for every figure: the cart and precons cells, the scope line, each band&#39;s count, every body and foot."),
 ("L3", "<b>LineupView&#39;s grid, card for card.</b> Desktop: Last played beside Brackets over Colors, then Deck by deck full width, then Shared over Among beside Collection. Phone: one column, Last played, Deck by deck, Brackets, Colors, Shared, Among, Collection (the same <code>contents</code> and <code>order-N</code> classes). Every card&#39;s top lands within 1 px of the loaded one at 390 and 1300."),
 ("L4", "<b>Each card in its DeckBox frame,</b> held at the usual six-deck height, band and foot included (<code>STATS_CARD_HEIGHT</code>, as AnalysisSkeleton&#39;s A2). Bodies are their own shapes: totals, the Never played box and age groups; bracket rows with chips; colour bars; Deck by deck&#39;s column heads and rows (Sort pill and bars on a phone); shared rows with squares; Among&#39;s strips; Collection&#39;s square blocks and wanted rows. A bigger lineup grows inside its card once it lands."),
 ("L5", "<b>No busy edge once the skeleton is up.</b> The Stats segment is drawn chosen and still. The edge belongs to a press on the switch, and this reader pressed a link elsewhere; the skeleton is the one picture of the wait. An in-page press keeps today&#39;s behaviour (tiles kept, edge on Stats) and never shows the skeleton, since it is not a navigation. The two never show together."),
 ("L6", "<b>Motion: nothing new.</b> Shapes breathe with <code>anim-skeleton</code> (1.4 s). The overlay fades in with <code>anim-overlay-in</code> (<code>--motion-quick</code>) and out over <code>--motion-exit-quick</code> (140 ms) above the new page; because the shapes sit where the figures land, the fade reads as the figures filling in. Reduced motion: no breathing, 100 ms fades, as shipped."),
 ("L7", "<b>Nothing in it is pressable.</b> The drawn page is <code>inert</code> and <code>aria-hidden</code>. One screen-reader status, <i>Loading…</i> (the shipped string Analysis and Games use). It carries <code>StallWatch</code> like every loading screen."),
 ("L8", "<b>Waiting rules (K1, F1–F5).</b> Nothing dims: New deck stays cream, the chosen segments keep full ink, the bars are the deck page&#39;s <code>BAR</code>. No scroll: the reader arrives at the top."),
]
main = head("Decks › Stats loading state · R2",
  "For issue #3846. R2 follows the approved all-decks Stats redesign (seven open cards in DeckBox frames, three rows on desktop). Today an arrival at Stats from another page shows the generic Decks screen (Shuffling up). Every frame is the real /decks page from main 5541f80 with the Stats redesign&#39;s diff and <code>scratch-gen/proposal.diff</code>; the fixture is six decks (one brew). No new copy.")
main += row(panel("Calls", "\n".join(rule(c, t) for c, t in CALLS), 720),
  panel("Arriving from another page", col(
    row(fig("s2-today-390", 390, 844, "Today", "The generic decks screen at 400 ms.", after=False, show_w=230),
        fig("s2-skel-390", 390, 844, "Proposed", "The redesigned Stats&#39; shape.", show_w=230),
        fig("s2-loaded-390", 390, 844, "Landed", "The read in; nothing moved.", show_w=230, t="LOADED"), gap=16),
    row(fig("s2-today-1300", 1300, 900, "Today, desktop", "", after=False, show_w=360),
        fig("s2-skel-1300", 1300, 900, "Proposed, desktop", "", show_w=360), gap=16),
    gap=24)), gap=32)
main += h2("Is the busy edge still drawn once the skeleton is up?", "No (L5). The two cases, side by side:")
main += row(fig("s2-press-390", 390, 844, "In-page press on Stats", "Shipped, unchanged: tiles kept, the busy edge along the Stats segment until the read lands. No skeleton.", show_w=260, t="TODAY"),
  fig("s2-skel-390", 390, 844, "Arrival from elsewhere", "The skeleton; Stats chosen and still, no edge.", show_w=260),
  fig("s2-press-1300", 1300, 900, "In-page press, desktop", "", show_w=520, t="TODAY"), gap=28)
main += h2("Open questions")
main += '<p style="margin:0;font-size:14px;line-height:1.7;color:#C9CDDA;max-width:1400px"><b>Q1.</b> Draw all seven cards, or only the four every lineup has? Recommend seven: most readers who reach Stats have three decks or more (its moment&#39;s own bar). Among, the one a small lineup lacks most often, sits at the foot of its stack, so dropping it moves nothing. <b>Q2.</b> The cart and precons cells as shapes, not their titles? Recommend shapes: the cart cell is absent when nothing is missing, so a drawn title could be a cell that never lands.</p>'
files["Main.dc.html"] = page("Stats loading", 1640, 2700, main)

al = head("Every card, and the fade", "The whole page: skeleton beside loaded, same fixture, same width. Tops match within 1 px all the way down (measured at 390 and 1300).")
al += row(fig("s2-skelall-390", 390, 4540, "Skeleton, phone", "", show_w=390),
  fig("s2-all-390", 390, 4540, "Loaded, phone", "", show_w=390, t="LOADED"),
  fig("s2-skelall-1300", 1300, 2440, "Skeleton, desktop", "", show_w=1100),
  fig("s2-all-1300", 1300, 2440, "Loaded, desktop", "", show_w=1100, t="LOADED"), gap=32)
al += h2("The fade", "The overlay half way out (140 ms) over the landed page. Words sit on words, shapes under figures.")
al += row(fig("s2-fade-390", 390, 844, "Half way, phone", "", show_w=300, t="FADE"),
  fig("s2-fade-1300", 1300, 900, "Half way, desktop", "", show_w=900, t="FADE"), gap=24)
files["All-cards.dc.html"] = page("Stats loading, every card", 3240, 5900, al)

tl = head("The timing beat", "No new timers: the shell&#39;s overlay beat with Stats&#39; shape in it.")
STEPS = [("0 ms", "The press. The link answers as every shell navigation does: the nav wash slides to Decks (200 ms, shell motion N1), the top strip runs. The page pressed from stays up."),
 ("400 ms", "Still pending: the overlay fades in over <code>--motion-quick</code> with the Stats skeleton (L1). A read that lands before 400 ms shows no skeleton at all, as today."),
 ("while waiting", "Shapes breathe, 1.4 s a cycle. Nothing is pressable; the rail and tab bar stay live."),
 ("read lands", "The page commits beneath; the overlay fades out over <code>--motion-exit-quick</code> (140 ms)."),
 ("direct load", "A refresh or typed address streams the skeleton from the first byte (the shell&#39;s fallback), then the page."),
 ("8 s", "The stall watch reports a stuck screen, as for any loading screen.")]
tl += '<div style="display:flex;flex-direction:column;gap:14px;max-width:1300px">' + "\n".join(rule(a, b) for a, b in STEPS) + "</div>"
files["Timing.dc.html"] = page("Stats loading timing", 1500, 760, tl)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1640, "h": 2700, "title": "Main · calls, today vs proposed, busy edge"},
 "Timing.dc.html": {"x": 0, "y": 2820, "w": 1500, "h": 760, "title": "Timing"},
 "All-cards.dc.html": {"x": 1720, "y": 0, "w": 3240, "h": 5900, "title": "Every card, and the fade"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-10T15:10:00Z"}, "title": "Stats loading state", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
