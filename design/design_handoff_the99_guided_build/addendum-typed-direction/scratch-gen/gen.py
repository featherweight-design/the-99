# D8 typed direction in the guided build (2026-12-05): writes the canvas boards (/_blob urls) or the repo copies (art/).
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1300px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px">{t}</span>'

def fig(key, w, h, label, cap, show_w=None, t=None):
    sw = show_w or w
    sh = round(h * sw / w)
    lab = (tag(t) if t else "") + f'<p style="margin:0;font:600 14px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{label}</p>'
    return f'''<figure style="margin:0;display:flex;flex-direction:column;gap:10px;width:{sw}px;flex:none">
<div style="display:flex;gap:8px;align-items:center">{lab}</div>
<img src="{src(key)}" alt="{label}" style="width:{sw}px;height:{sh}px;display:block;border-radius:14px;border:1px solid #262A35">
<figcaption style="margin:0;font-size:13px;line-height:1.55;color:#959AAD">{cap}</figcaption>
</figure>'''

def row(*figs, gap=40):
    return f'<div style="display:flex;gap:{gap}px;align-items:flex-start;flex-wrap:wrap">' + "\n".join(figs) + "</div>"

def h2(t, sub=""):
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1300px">{sub}</p>' if sub else ""
    return f'<div style="display:flex;flex-direction:column;gap:6px;border-top:1px solid #262A35;padding-top:24px"><h2 style="margin:0;font:600 20px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2>{s}</div>'

def rule(code, t):
    return f'''<div style="display:flex;gap:14px;align-items:flex-start">
<span style="flex:none;min-width:30px;text-align:center;font:600 13px 'IBM Plex Mono',monospace;color:#0A0B0F;background:{A};border-radius:6px;padding:3px 7px">{code}</span>
<p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA">{t}</p>
</div>'''

def panel(title, inner, w=None):
    ws = f"width:{w}px;flex:none;" if w else "flex:1;min-width:0;"
    return f'''<section style="{ws}box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:24px 26px;border:1px solid #262A35;border-radius:14px;background:#11131A">
<h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{title}</h2>
{inner}
</section>'''

def para(t):
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA;max-width:1400px">{t}</p>'

CALLS = [
 ("C1", "<b>Where: on the Strategy step, under the strategies.</b> Not its own step (a fourth tracker cell and one more press) and not the confirm (Cards is about which cards it may use). The words answer the step's own question, <i>Where should it go?</i>"),
 ("C2", "<b>The field is Help me choose's <i>Anything else?</i> as shipped.</b> Mono label <b>In your own words</b> with <i>optional</i>, the card-tag &#9432;, the sunken TaggedBox with the <b>[[ ]]</b> key, <i>tag a card</i> and the <b>n / 800</b> counter, growing with the words; the caption under it. Same caps: 800 characters, 3 tags."),
 ("C3", "<b>Beside the strategy, never instead of it.</b> Shipped Strategy is ONE pick from up to three strategies your cards back. The pick stays required (<b>Next &#183; Bracket</b> stays off without one, words or not). The words steer which cards the sharpening picks inside it; where they disagree, the strategy wins. They add no theme: a direction no cards back can't promise 12 sharpened cards. The caption names the pick: <i>Steers which cards the build picks inside Pirates. Where the two disagree, Pirates wins.</i>"),
 ("C4", "<b>States.</b> Empty: placeholder <i>e.g. sharks and pirates, or steal what the table plays</i>, <b>0 / 800</b>, faint caption. Typed: accent edge, the count, caption in muted. At the cap: <b>800 / 800</b>; a keystroke or paste that would pass it is refused whole, as in Help me choose, so the box never holds more and the red over-cap frame cannot show."),
 ("C5", "<b>Pre-filled from Help me choose.</b> The words written in <i>Anything else?</i> open in the box, tags included, with the shipped <b>from your answers</b> mark beside the label. The mark stays while the words are unchanged and goes on the first edit, as the carried picks' marks do. No words there: the box opens empty."),
 ("C6", "<b>A tagged card is wanted, not kept.</b> The build adds it if it fits the strategy and the bracket; unlike the build-around card it is never locked. The &#9432; says so."),
 ("C7", "<b>Confirm (Cards step) quotes the words</b> in Help me choose's <b>You wrote</b> block, 3 lines at most, with <b>Edit</b> back to Strategy. The press stays <b>Build toward Pirates</b>; the tracker's Strategy cell shows the strategy alone."),
 ("C8", "<b>The run.</b> The wait's picks line gains <b>You wrote</b> under it (2 lines)."),
 ("C9", "<b>Ready.</b> Strategy, Bracket, Sharpened and To buy stay as they are; a <b>You wrote</b> row spans the facts card under them. It quotes the words and claims nothing about what they changed. Short: the same row. No words: Ready is unchanged."),
 ("C10", "<b>Failed: the words survive.</b> They are stored on the run with the other picks; <b>Try again</b> sends them again, and its line reads <b>2 credits &#183; same picks and words</b>."),
 ("C11", "<b>Closing the sheet before confirm keeps the words</b> while the new-deck screen is open: reopening Guided shows them. Leaving the screen drops them, like every other pick."),
 ("C12", "<b>Desktop 720 dialog:</b> the same field, full width under the two-column strategy grid. With short words the whole step fits at 900 tall; longer words scroll inside the dialog as shipped."),
]
ENG = [
 ("E1", "The words reach the upgrade prompt only through <b>playerText</b>, with <b>PLAYER_TEXT_SYSTEM_RULE</b> in its system prompt (AGENTS.md). run.ts's &quot;No player free text reaches the prompt&quot; note changes. The prompt says the strategy outranks the words."),
 ("E2", "guided_builds gains a nullable direction column (the body, tags as [[id|Name]]); GuidedState and picksOfRun carry it, so a retry resends it."),
 ("E3", "Tags resolve to catalog names server-side before the prompt, as Tuning's request does. A tagged card outside the pool is just words."),
 ("E4", "CarryAnswers takes the hand-off's words (asked.words); CarryIn.direction pre-fills the box."),
 ("E5", "The sheet needs a [[ lookup over the catalog (the intake or Tuning notes search)."),
 ("E6", "800 characters sit well inside UPGRADE_INPUT_CEILING_TOKENS; the tooBig check stays as is."),
]
QS = [
 ("Q1", "Where the words and the strategy disagree, the strategy wins (drawn). Recommend keep: the strategy is what the cards back."),
 ("Q2", "Tracker's Strategy cell shows the strategy alone, not &quot;Pirates + your words&quot;. Recommend keep: the cells truncate at 390."),
 ("Q3", "Cap 800, Help me choose's, over Tuning's 500. Recommend 800 so carried words always fit."),
]
UNDRAWN = "Not drawn, as shipped: the [[ tag list open (Help me choose's list); the phone keyboard up; the refused start (deck page line unchanged, words not shown); the deck tile and page run lines (unchanged, no words); the red over-cap frame (unreachable, C4)."

files = {}
main = head("Guided build &#183; a typed direction (D8)",
  "A player types where the deck should go in their own words, for example sharks and pirates, and it steers the guided build. Every frame is the shipped GuidedSheet and run window built from main a637d46 with the proposal patched in (scratch-gen/proposal.diff), Amonkhet theme. Fixture: Don Andres, the Renegade; strategies Pirates, Theft, Treasure.")
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 900),
  panel("Phone, the three moments", row(
    fig("td-p-typed", 390, 844, "Strategy", "Pirates picked; the words under it, a card tagged.", show_w=250),
    fig("td-p-confirm", 390, 844, "Confirm", "You wrote, with Edit.", show_w=250), gap=20) +
    fig("td-p-ready", 390, 844, "Ready", "You wrote under the facts.", show_w=250)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 900),
  panel("Open for Hugh", "\n".join(rule(c, t) for c, t in QS) + para(UNDRAWN)), gap=32)
files["Main.dc.html"] = page("Typed direction: the calls", 1700, 2400, main)

ph = head("Phone &#183; 390", "The Strategy step's field in every state, the confirm, and the run.")
ph += h2("Strategy step", "Empty, typed, at the cap, and pre-filled from Help me choose (top of the step and its field).")
ph += row(fig("td-p-empty", 390, 844, "Empty", "No strategy yet: Next off. Caption speaks of the strategy you choose.", t="C4"),
          fig("td-p-top", 390, 844, "Strategy picked", "Top of the step, as shipped.", t="C1"),
          fig("td-p-typed", 390, 844, "Typed", "Accent edge, 83 / 800, caption names Pirates. A tagged card shows its name.", t="C4"),
          fig("td-p-cap", 390, 844, "At the cap", "800 / 800. A keystroke or paste past it is refused.", t="C4"))
ph += row(fig("td-p-hmc-top", 390, 844, "From Help me choose", "Strategy, Bracket and Cards pre-picked, as shipped.", t="C5"),
          fig("td-p-hmc", 390, 844, "The carried words", "Anything else?'s words, marked from your answers until edited.", t="C5"))
ph += h2("Confirm and the run")
ph += row(fig("td-p-confirm", 390, 844, "Cards step", "You wrote, 3 lines at most, Edit back to Strategy.", t="C7"),
          fig("td-p-wait", 390, 844, "Wait", "You wrote under the picks line.", t="C8"),
          fig("td-p-ready", 390, 844, "Ready", "You wrote spans the facts card.", t="C9"),
          fig("td-p-short", 390, 844, "Short", "Same row; the short line as shipped.", t="C9"))
ph += row(fig("td-p-failed", 390, 844, "Failed", "Words shown; Try again resends them. 2 credits &#183; same picks and words.", t="C10"),
          fig("td-p-ready-none", 390, 844, "Ready, no words", "Unchanged from shipped.", t="C9"))
files["Phone.dc.html"] = page("Typed direction: phone", 1900, 4100, ph)

dk = head("Desktop &#183; 720 dialog", "The same states in the 720 dialog, shot at 1280 x 900.")
dk += row(fig("td-d-empty", 800, 872, "Empty", "Full width under the two-column grid.", show_w=560, t="C12"),
          fig("td-d-typed", 800, 872, "Typed", "The whole step fits without scrolling.", show_w=560, t="C4"),
          fig("td-d-cap", 800, 872, "At the cap", "800 / 800; the dialog scrolls as shipped.", show_w=560, t="C4"))
dk += row(fig("td-d-hmc", 800, 872, "From Help me choose", "from your answers beside the label.", show_w=560, t="C5"),
          fig("td-d-confirm", 800, 658, "Cards step", "You wrote with Edit, above the foot.", show_w=560, t="C7"),
          fig("td-d-wait", 800, 537, "Wait", "You wrote under the picks line.", show_w=560, t="C8"))
dk += row(fig("td-d-ready", 800, 343, "Ready", "Four facts across, You wrote under them.", show_w=560, t="C9"),
          fig("td-d-failed", 800, 416, "Failed", "Same picks and words.", show_w=560, t="C10"))
files["Desktop.dc.html"] = page("Typed direction: desktop", 1900, 2400, dk)

boards = {
 "Main.dc.html": {"x": 0, "y": 0, "w": 1700, "h": 2400, "title": "Main · the calls"},
 "Phone.dc.html": {"x": 1780, "y": 0, "w": 1900, "h": 4100, "title": "Phone 390"},
 "Desktop.dc.html": {"x": 3760, "y": 0, "w": 1900, "h": 2400, "title": "Desktop 720 dialog"},
}
os.makedirs(out, exist_ok=True)
if mode == "canvas":
    idx = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T00:40:00Z"}, "title": "Guided build · typed direction (D8)", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": list(boards), "notes": {}, "designSystems": []}
    json.dump(idx, open(os.path.join(out, "canvas.json"), "w"), indent=1)
for k, v in files.items():
    open(os.path.join(out, k), "w").write(v)
print("wrote", list(files))
