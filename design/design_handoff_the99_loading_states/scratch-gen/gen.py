import json, html
B = json.load(open("/home/user/canvas/blobs.json"))
S = json.load(open("/home/user/canvas/sizes.json"))
OUT = "/home/user/canvas/project/"
FONTS = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
E = html.escape

def fig(key, title, cap, w, tag=None):
    sw, sh = S[key + ".jpg"]; h = round(sh * w / sw)
    t = f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:{"#E0A86A" if tag=="NEW" else "#959AAD"};text-transform:uppercase">{tag}</span>' if tag else ""
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:12px;width:{w}px;flex:none">
<img src="{B[key]}" alt="{E(title)}" style="width:{w}px;height:{h}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="display:flex;flex-direction:column;gap:6px">{t}
<p style="margin:0;font:600 15px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{E(title)}</p>
<p style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</p>
</figcaption></figure>'''

def row(label, figs, gap=40):
    return f'''<div style="display:flex;flex-direction:column;gap:16px"><h2 style="margin:0;font:700 19px 'Chakra Petch',sans-serif;color:#C9CDDA;letter-spacing:.02em">{label}</h2>
<div style="display:flex;gap:{gap}px;align-items:flex-start">{"".join(figs)}</div></div>'''

def board(name, title, lede, body, w, h):
    src = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{E(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;min-height:{h}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:36px">
<div style="display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{E(title)}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1200px">{lede}</p>
</div>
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
    open(OUT + name, "w").write(src)

def calls(rows):
    tr="".join(f'<tr><td style="padding:10px 14px 10px 0;vertical-align:top;font:600 13px \'IBM Plex Mono\',monospace;color:#E0A86A;white-space:nowrap">{a}</td><td style="padding:10px 14px 10px 0;vertical-align:top;font-weight:600;color:#E6E8F0;width:260px">{b}</td><td style="padding:10px 0;vertical-align:top;color:#B1B6C7;line-height:1.55">{c}</td></tr>' for a,b,c in rows)
    return f'<table style="border-collapse:collapse;font-size:14px;width:100%">{tr}</table>'
def sect(t, inner):
    return f'<div style="display:flex;flex-direction:column;gap:12px;padding:22px 26px;border:1px solid #262A35;border-radius:14px;background:#0F1116"><h2 style="margin:0;font:700 20px \'Chakra Petch\',sans-serif;color:#E6E8F0">{t}</h2>{inner}</div>'

# ---------- Analysis · opening ----------
DW = 560
body = row("Desktop · 1300", [
  fig("b-OL-desk", "Shipped · opening", "A 420 px block with the ring and <i>Loading…</i>. The verdict then lands at about 1,240 px, so the page grows and everything under the tab moves.", DW, "Shipped"),
  fig("p-OL-desk", "This round · opening", "The loaded tab's own boxes at their loaded heights: Overview 164, the bracket box 375, Where you sit 251, What is in this deck 211, How it plays 362. Real band titles, shapes breathing. The ring sits in the bracket box with <i>Loading…</i> under it.", DW, "New"),
  fig("p-AN-desk", "Loaded", "The reading lands in the same boxes. Measured on this deck: every box top within 0 px of its skeleton.", DW),
]) + row("Phone · 390", [
  fig("b-OL-phone", "Shipped · opening", "320 px block, then a 2,100 px tab.", 390, "Shipped"),
  fig("p-OL-phone", "This round · opening", "Same boxes in the phone's order: Overview, the bracket box, then the climb, the findings as five rows, How it plays as three grades and the win-speed card. Heights 186, 358, 259, 327, 728.", 390, "New"),
  fig("p-AN-phone", "Loaded", "Every box top within 1 px of its skeleton.", 390),
])
board("Analysis-Opening.dc.html", "1 · Opening the Analysis tab (OpeningLoader)",
  "A deck that already has a reading. Today the opening loader is a fixed block that the verdict replaces at a different height, so the tab jumps. This round draws the loaded tab's own boxes at their loaded sizes, in the deck page's skeleton pattern (shapes, breathing), with the ring kept as the one loading picture. <b>Failed</b>: a stored read that fails still opens at the 8 s ceiling into the empty state with Analyze (shipped, unchanged; see board 2, first frame).",
  body, 1880, 3300)

# ---------- Analysis · first press ----------
PW = 400
body = row("Desktop · 1300", [
  fig("b-AE-desk", "Idle · unchanged", "Never analyzed: the empty state with Analyze. Drawn at once, no loader.", PW),
  fig("b-AL-desk", "Shipped · pressed", "The empty state's explainer swaps for a ring and <i>Working out your bracket…</i>, then the whole tab is replaced by the reading.", PW, "Shipped"),
  fig("p-AL-desk", "This round · reading", "The tab moves first: the press swaps the empty state for the loaded tab's boxes at once (never-wait 3.12). The press's own heading and line sit under the ring in the bracket box.", PW, "New"),
  fig("p-AW-desk", "This round · writing", "A first press that also writes the overview: the Overview box is drawn from the start, and the heading steps to <i>Writing the overview…</i> (shipped copy). The hold rule is unchanged.", PW, "New"),
  fig("p-AF-desk", "Failed · unchanged", "<i>We couldn’t finish reading this deck.</i> with Try again. The skeleton gives way to the empty state, since there is no reading to show.", PW),
], 28) + row("Phone · 390", [
  fig("b-AE-phone", "Idle · unchanged", "", 330),
  fig("b-AL-phone", "Shipped · pressed", "", 330, "Shipped"),
  fig("p-AL-phone", "This round · reading", "", 330, "New"),
  fig("p-AW-phone", "This round · writing", "", 330, "New"),
  fig("p-AF-phone", "Failed · unchanged", "", 330),
], 28)
board("Analysis-Press.dc.html", "2 · Analysis loading after Analyze",
  "What the tab draws while a deck's first analysis computes. Loaded is the same frame as board 1's. A re-analysis over a reading you already have keeps today's banner with its busy button (unchanged, not drawn).",
  body, 2240, 2720)

# ---------- Moments ----------
def step(t, b, w=250, hl=False):
    return f'<div style="flex:none;width:{w}px;display:flex;flex-direction:column;gap:6px;padding:14px 16px;border-radius:12px;border:1px solid {"#B8772F" if hl else "#262A35"};background:#12141A"><span style="font:600 13px \'IBM Plex Mono\',monospace;color:{"#E0A86A" if hl else "#C9CDDA"}">{t}</span><span style="font-size:13px;line-height:1.5;color:#959AAD">{b}</span></div>'
arrow = '<span style="flex:none;align-self:center;color:#4A5063;font:600 18px \'IBM Plex Mono\',monospace">→</span>'
timeline = f'''<div style="display:flex;flex-direction:column;gap:16px"><h2 style="margin:0;font:700 19px 'Chakra Petch',sans-serif;color:#C9CDDA">The dwell</h2>
<div style="display:flex;gap:12px;align-items:stretch">{step("0 ms","Control 60% on screen. Tie window opens (600 ms, unchanged).")}{arrow}{step("600 ms","Bubble arrives, 200 ms fade. Spoken once.")}{arrow}{step("0 – 6 s","Dwell. Only ✕, Esc or its own control close it. A stray tap, a scroll and a sheet opening over it leave it up.", 300, True)}{arrow}{step("6 s","Spent. From here a press anywhere closes it, as today.")}</div>
<div style="display:flex;gap:12px">{step("Scrolled away","Wholly off screen: it hides (today: under 60% visible closes it). Back on screen inside the dwell: it returns on the same visit.",380)}{step("Page left","Before 6 s: not spent, it comes back next visit. After 6 s: spent (today: after 1 s).",380)}{step("Never over loading","While the Analysis tab shows its skeleton, no bubble arrives; it waits for the reading to land.",380)}</div></div>'''
MW = 620
body = timeline + row("Desktop · 1300", [
  fig("p-ML-desk", "Loading", "The tab's skeleton is up: the Suggested changes moment on Tuning waits. Nothing arrives over a loading tab.", MW, "New"),
  fig("b-MS-desk2", "Shipped · shown", "Placed as the app places it (nib on the control's centre, 10 px below). Three lines at 300 px clip this tip mid-word (<i>choos…</i>). ✕ in --fg-faint.", MW, "Shipped"),
  fig("p-MS-desk2", "This round · shown", "Up to four lines, so no shipped tip clips. ✕ in --fg-muted, same 28 px with the 44 px touch hit. Halo and placement unchanged.", MW, "New"),
]) + row("", [
  fig("p-MF-desk2", "Failed", "The reading failed: the tab is the empty state, and the moment still arrives, since its control (Tuning) is real. A failed spend write retries quietly (shipped).", MW),
]) + row("Phone · 390", [
  fig("p-ML-phone", "Loading", "", 390, "New"),
  fig("p-MS-phone2", "Shown", "Full width less 16 px a side, under the Tuning tab.", 390, "New"),
  fig("p-MF-phone2", "Failed", "", 390),
])
board("Moments.dc.html", "3 · Moments: dwell and dismiss (12.10, 8.4)",
  "Moments vanished before they could be read: any press anywhere closed one, a partial scroll closed it, and a bubble was spent after 1 s on screen, so a stray tap lost it for good. This round gives every bubble a 6 s dwell (three lines at a slow read) and keeps the bare ✕ as the dismiss.",
  body, 2060, 2840)

# ---------- Start the deck ----------
SW = 640
body = row("Desktop · 1300", [
  fig("p-SI-desk", "Idle", "Start a deck from Jump Scare!: name, I own this precon, the facts, Start the deck.", SW),
  fig("p-SB-desk", "Busy", "<i>Starting…</i> in a steady-width label (SteadyLabel), Cancel and ✕ disabled, the busy edge along the button's foot.", SW),
]) + row("The busy edge, 2×", [
  fig("b-SB-zoom", "Shipped · reduced motion", "--fg-muted on the cream primary face: about 1.6:1, so the strip all but vanishes on every primary button.", 420, "Shipped"),
  fig("p-SB-zoom", "This round · reduced motion", "The strip takes the button's own label ink mixed to 70%: dark on a primary, unchanged in tone on a dark button.", 420, "New"),
  fig("p-SM-zoom", "This round · moving", "The 40% segment mid-sweep (900 ms, 120 ms beat).", 420, "New"),
]) + row("", [
  fig("p-SF-desk", "Failed", "<i>We couldn’t confirm that deck was started. Check your decks before you try again.</i> under the facts; the name is kept (shipped).", SW),
  fig("p-SL-desk", "Loaded", "The dialog closes onto the new deck, with <i>Started from the Jump Scare! precon</i> under the header (shipped).", SW),
]) + row("Phone · 390", [
  fig("p-SB-phone", "Busy", "Bottom sheet, same button.", 390),
  fig("p-SF-phone", "Failed", "", 390),
  fig("p-SL-phone", "Loaded", "", 390),
])
board("Start-the-deck.dc.html", "4 · Start the deck busy edge (#3610)",
  "The busy edge shipped in #3538 and spread to every waiting button in #3610 matches the intent: the label holds its width, the strip runs along the foot, nothing moves. One fix: on a primary button the strip is drawn in --fg-muted, which is close to the cream face and hard to see.",
  body, 1520, 2640)
print("ok")

# ---------- Into focus ----------
body = row("Phone · 390 × 844, pressed from the foot of the empty state", [
  fig("b-FA-phone", "Before the press", "The reader has scrolled down to Analyze, past the tab row.", 390),
  fig("b-FB-phone", "Shipped · after the press", "The page gets shorter, so the browser clamps the scroll: everything slides down under the finger and the loading state sits mid-screen with the disabled button.", 390, "Shipped"),
  fig("p-FB-phone", "This round · the swap alone", "Without a reveal the reader would be looking at the middle of the skeleton, the ring cut off at the top.", 390),
  fig("p-FC-phone", "This round · after the press", "The tab row slides to the top, 8 px clear, with the ring and its status line under it. Smooth; instant under reduced motion.", 390, "New"),
]) + row("Desktop · 1300", [
  fig("b-FA-desk", "Before the press", "The tab row is on screen.", 620),
  fig("p-FC-desk", "After the press", "Nothing scrolls (F1): the tab row never left the screen.", 620, "New"),
]) + sect("The rule", calls([
 ("F1","When","After a press swaps the content around it, if the tab row (the section's own head) is above the top of the screen, bring it back to the top, 8 px clear. On screen already: nothing moves."),
 ("F2","Only up","Never scroll down past what the reader chose to look at, and never for content arriving later on its own (a reading landing, a refetch)."),
 ("F3","Motion","The browser's smooth scroll; instant under reduced motion."),
 ("F4","Focus","Focus moves to the panel without a second scroll, since the pressed button is gone; the status line is already the live region."),
 ("F5","Where else","The same rule for any press that replaces its own section: Try again on a failed reading, Analyze from Notices, Top off. Not for sheets or dialogs, which open over the page."),
]))
board("Into-focus.dc.html", "2b · Bringing the loading state into view",
  "Hugh, R1 review: on a phone, pressing Analyze shrinks the page from the bottom and leaves the reader to scroll back up. This round slides the reader up to the section's head so the whole loading state is on screen.",
  body, 1900, 2300)

# ---------- Main ----------
body = sect("Analysis loading and the opening loader · boards 1, 2", calls([
 ("A1","One skeleton for the tab","The loaded tab's own boxes (DeckBox with its real band title), bodies as BAR shapes that breathe (<code>anim-skeleton</code>), the deck page's loading pattern. The ring, the tab's one loading picture, sits in the bracket box, where the bracket will land."),
 ("A2","Fixed sizes, nothing jumps","Each box is held at the loaded box's height: desktop 164 · 375 · 251 · 211 · 362, phone 186 · 358 · 259 · 327 · 728. Measured on the render: every box top lands within 1 px. A deck whose findings list cards grows inside that box only, below the fold."),
 ("A3","Opening (a stored reading)","Replaces the 320/420 px OpeningLoader block. <i>Loading…</i> under the ring, as shipped. The 150 ms wait draws the boxes with no ring; the 400 ms hold and 8 s ceiling stay."),
 ("A4","First Analyze","The press moves the tab to the skeleton at once (never-wait 3.12) instead of holding the empty state's explainer under a ring. The press's shipped heading and line step in the bracket box: <i>Working out your bracket…</i>, then <i>Writing the overview…</i>. The Overview box is drawn only when the press writes one."),
 ("A6","Into view (R2)","On a phone, the press slides the tab row back to the top so the whole loading state shows (board 2b, rules F1 to F5)."),
 ("A5","Failed, re-analysis","Unchanged. A failed first read returns to the empty state with Try again. A re-analysis over a reading keeps the banner and its busy button."),
])) + sect("Moments · board 3", calls([
 ("M1","6 s dwell","A bubble stays at least 6 s. During it only ✕, Esc or a press of its own control close it; a press elsewhere closes it only after."),
 ("M2","Scroll","A partial scroll keeps it, riding with its control. Only a control wholly off screen hides it (was: under 60%). Inside the dwell it comes back on the same visit."),
 ("M3","Spent","Spent when the reader closes it or after 6 s on screen (was 1 s). Torn down earlier, it is owed on the next visit."),
 ("M4","Dismiss","The bare ✕ stays (no text), ink --fg-faint → --fg-muted so it reads; 28 px with the 44 px touch hit, unchanged."),
 ("M5","Four lines","Line clamp 3 → 4: Suggested changes' tip clipped mid-word at desktop's 300 px."),
 ("M6","Never over loading","No bubble arrives while the Analysis tab shows its skeleton or holds a first press; it arrives once the reading lands (the same hold a toast uses, so a bubble already up stays)."),
])) + sect("Start the deck · board 4", calls([
 ("S1","Matches, one fix","#3610's busy edge is the intended picture: steady label (<i>Starting…</i>), strip at the foot, Cancel and ✕ held. The strip's ink becomes the button's own label ink at 70% (<code>--busy-ink</code>), so it shows on a primary button; on dark buttons it keeps today's tone. Applies to <code>BusyEdge</code> and the global <code>aria-busy</code> rule alike."),
])) + sect("Copy", '<p style="margin:0;color:#B1B6C7;line-height:1.6;font-size:14px">No new strings. Every word drawn is shipped copy: <code>deckAnalysisCopy.panel.opening / loading / writing / failed</code>, the band titles, <code>momentsCopy</code>, <code>preconsCopy.start</code>.</p>') + sect("Questions", calls([
 ("Q1","Dwell length","6 s fits three to four lines at a slow read. Recommend 6 s; say if you want it longer."),
 ("Q2","Analyze press","A4 drops the empty state's explainer the moment Analyze is pressed. Recommend it (the tab moves first). The alternative keeps today's ring in the empty state, which then swaps for the reading."),
]))
board("Main.dc.html", "Loading and busy states the lanes flagged",
  "R2: moment bubbles placed as the app places them, and the Analyze press brings the loading state into view (board 2b). Prompt 5 from the walkthrough follow-ups: Analysis loading, the opening loader at a fixed size, Moments dwell and dismiss (12.10, 8.4), and the Start the deck busy edge from #3610. Every frame is the real app rendered from main with the proposal applied (proposal.diff). Phone 390, desktop 1300; loading, loaded and failed on each board.",
  body, 1500, 2000)
