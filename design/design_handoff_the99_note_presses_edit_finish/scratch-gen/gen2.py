# Note Mark/Delete + Edit copies foil split (2026-12-05): canvas boards or repo copies.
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

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)

SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}

ANSWER = ("<b>Notes.</b> Mark done, Reopen and Delete now answer at the press: the box fills and the row folds under Done, a reopened row lands back in the list, a deleted row leaves, and the Done count steps with it. Nothing dims and nothing says <i>Deleting…</i>. "
  "If the server refuses, the row goes back where it was, and the error goes where the new error-placement rule says: the shipped warning line under the row when it's back on screen (W3), and the deck's refusal toast, quoting the note, only when it's back inside a closed Done (W4). "
  "<b>Edit copies.</b> A line of ×2 or more gets the same <i>&#9670; Foil &#9662;</i> dropdown Add got in the finish addendum. Picking fewer than all splits those copies onto a foil line right under it, carrying the line's condition, and the line's existing <i>was … · your 1 copy goes with it</i> note says where they came from. Pressing Foil on that line puts them back. One Save writes it, as today.")

NOTES = [
 ("N1", "<b>Mark done at the press.</b> The box fills and the text fades in place (D3's 600ms beat), then the row folds under Done and <i>Done (N)</i> steps up. Nothing waits on the server, and the box stays pressable: pressing it again during the beat cancels the move."),
 ("N2", "<b>Reopen at the press.</b> In an open Done list, unselecting a row moves it back to the open list at once, in its creation-date place, and the Done count steps down."),
 ("N3", "<b>A refusal puts the row back, and the error goes where the row is then</b> (error-placement W3/W4). The row returns to the list it came from, in its place, and the count steps back. If the row is on screen (the open list, or Done while it's open), the shared <code>MutationError</code> line (R1, <code>--warning</code>) goes under it: <i>We couldn’t mark that note done. Try again.</i> or <i>We couldn’t put that note back. Try again.</i> If it's back inside a Done the reader has closed, nothing on screen can hold a line, so <code>DeckRefusalToast</code> shows the same title with the note quoted as its detail (R7: it names the note). Done never opens itself. The line clears on that row's next press (R4)."),
 ("N4", "<b>Delete asks in the app's floating delete pane.</b> R4 (Hugh): the confirm no longer opens inside the row. It's <code>DeleteConfirm</code> in the anchored panel (<code>useAnchoredPanel</code>, <code>ANCHORED_PANEL_CLASS</code>, 224 wide) that the deck's delete and a logged game's × already use. It hangs from the × on desktop and from the ⋯ on a phone (picking Delete in the row's menu closes the menu and opens the pane there), and flips above when there's no room below. <i>Delete this note?</i> / <i>Keep it · Delete</i> are unchanged. Pressing Delete closes the pane and the row leaves at once. There's no <i>Deleting…</i>."),
 ("N5", "<b>A refused delete brings the row back.</b> The note returns in its place, with <i>We couldn’t delete that note. Try again.</i> under it (W3). The confirm stays closed: it closed at the press, so W1 no longer applies."),
 ("N6", "<b>A press never waits behind another.</b> Every press draws at once. The writes still go through the panel's one queue, as shipped, so the answers come back in order. When the server answers, its view replaces the anticipated one."),
 ("N7", "<b>Live region and focus</b> (no frame). The shipped <i>Marked done.</i> / <i>Back on the list.</i> / <i>Note deleted.</i> are announced at the press. When a row leaves the list it's in, focus moves to the next row's box, then the previous one, then the Done toggle."),
]
EDITS = [
 ("S1", "<b>Foil &#9662; in Edit copies.</b> The finish addendum's F3 dropdown now also appears on Edit copies lines: on a line of ×2 or more, the unlit Foil chip is <i>&#9670; Foil &#9662;</i>. It opens a popover on desktop and a sheet titled <i>How many are foil?</i> on a phone, with bare counts from 1 to N. A ×1 line keeps the toggle, and a lit chip still turns the whole line off."),
 ("S2", "<b>The split line sits directly under its source.</b> It's the same printing, with the glint after the name and its own stepper. Its note is the shipped moved-from note, <i>was RIX · #130 · nonfoil · your 1 copy goes with it</i>, and the source line's note is the shipped delta, <i>−1</i>. No new copy."),
 ("S3", "<b>Condition and origins go with the copies.</b> The split copies keep the source line's condition (not drawn, as today) and take their share of its origins. That way the note and Save count them as moved copies, not as copies removed and new copies added."),
 ("S4", "<b>Into a foil line already there.</b> When the player already holds that printing in foil, the copies join that line instead (the shipped pulse, plus the fold notice). Its note then names where they came from."),
 ("S5", "<b>Back with the same chip.</b> Pressing the lit Foil on the split line rejoins it to the source line (the shipped fold), and the sheet reads unchanged again, with Save off. There's no Undo row."),
 ("S7", "<b>The foot: buttons side by side, the change above them.</b> R4 (Hugh): <i>Remove from collection</i> and <i>Save</i> share one row at every width, both 46 tall on a phone and 40 on desktop. What the save will do, <i>+1 · −1</i> or a sentence like the last-copy line, moves out of that row onto its own band right above the foot: mono and right-aligned for the diff, left-aligned for a sentence. The band appears only when there's something to say."),
 ("S6", "<b>One Save.</b> As today: one ledger entry, and <i>+1 · −1</i> beside Save. The card's total doesn't drop, so there's no deck-short question, and it takes the shipped save path that closes the sheet at once."),
]
COPY = [
 ("deckNotesCopy.row.refusedDetail(text) (new)", "“{the note, cut at a word to 32 characters…}”, the toast's detail, W4 only"),
 ("row.doneRefused (changed)", "We couldn’t mark that note done. Try again."),
 ("row.reopenRefused (changed)", "We couldn’t put that note back. Try again."),
 ("confirm.refused (changed)", "We couldn’t delete that note. Try again.  (R7, the same form as add.refused “We couldn’t add that note. Try again.”; under the row for W3, the toast's title for W4)"),
 ("collectionEditCopy.add.howManyFoil · copies.was · copies.goesWith", "shipped, reused"),
]
QS = [
 ("Q1", "<b>The fold notice in Edit copies.</b> Joining or rejoining shows Add's shipped <i>Ghalta, Primal Hunger was already on the list · now ×2</i>. In Edit copies it reads a little oddly. Keep it, or drop the notice in edit mode, since the pulse and the note already say it?"),
 ("Q2", "<b>The quote's length</b> (W4 toast only). It's 32 characters at both widths, so the detail stays on one line in the 390 toast. Desktop could fit about 48."),
]

def table(rows):
    return "\n".join(f'<div style="display:flex;gap:16px"><code style="flex:none;width:440px;font-size:12.5px;color:#E6E8F0">{k}</code><span style="font-size:13.5px;color:#C9CDDA">{v}</span></div>' for k, v in rows)

main = head("Deck notes Mark, Reopen and Delete · the foil split in Edit copies (R4)",
  "R4: the note delete confirm is the floating pane, and the Edit copies foot keeps its buttons side by side with the diff on a band above. R3: note refusals follow the app-wide error-placement rule (docs/agents/error-placement.md, #3761) and the approved pending-presses round: Mark done, Reopen and Delete are Instant presses (code-rules), the line under the row is the shared MutationError, and the copy takes R7's form (what didn't happen, then Try again), as Add's does. Two light presses that still waited, and a split that Add has and Edit copies doesn't. Drawn on the app's own <code>DeckNotesPanel</code> and <code>EditCopiesSheet</code>, built from a scratch proposal on main 2541aa9 (Amonkhet theme), phone 390 and desktop. The anticipated states were captured with the server's reply held, and the refusals with it forced, as the probe does.")
main += panel("The answer", para(ANSWER))
main += row(panel("Notes: the calls", "\n".join(rule(c, t) for c, t in NOTES), 880), panel("Edit copies: the calls", "\n".join(rule(c, t) for c, t in EDITS), 880))
main += row(panel("Copy", table(COPY), 880), panel("Open", "\n".join(rule(c, t) for c, t in QS), 880))
files["Main.dc.html"] = ("The calls", 1900, 2100, main)

NF = [("beat","N1 · at the press","Box filled, text faded, still in place: the 600ms beat. The server hasn't answered."),
 ("moved","N1 · after the beat","Folded under a closed Done, Done (3). Still no answer: this is the pending look."),
 ("movedopen","N1 · Done open","With Done open, it lands at the top: newest done first, dated today."),
 ("nm3:markrefused","N3 · refused (W3)","Back in its place, Done (2), with the line under it."),
 ("reopen","N2 · Reopen","Unselected in Done: back in the open list at its Nov 10 place, Done (1)."),
 ("nm3:reopenline","N3 · refused, Done open (W3)","Back in Done, which is still open, with the line under it."),
 ("nm3:reopenrefused","N3 · refused, Done closed (W4)","The reader closed Done before the answer. The row is back inside it, so the deck toast names it."),
 ("nm4:delconfirm","N4 · confirm (floating)","The app's floating delete pane, hung from the × on desktop and the ⋯ on a phone, like a logged game's and the deck's."),
 ("nm4:delpress","N4 · Delete pressed","The pane closes and the row is gone at once. No Deleting…"),
 ("nm4:delrefused","N5 · refused (W3)","The note returns in its place with the line under it.")]
EF = [("ask","S1 · ×3 line","Foil ▾ on the held ×3 line; ×1 keeps the toggle."),
 ("open","S1 · How many are foil?","Popover on desktop, sheet on a phone."),
 ("split","S2 · picked 1","×2 non-foil (−1) and a foil ×1 right under it, with the moved-from note. +1 · −1 beside Save."),
 ("join","S4 · foil line already held","The copy joins the held foil line, which names where it came from."),
 ("back","S5 · Foil off on the split line","Rejoined: back to ×3, nothing to save.")]

def board(items, pre, sfx, show, per, title, sub):
    figs = [fig2((f"{k.split(':')[0]}-{k.split(':')[1]}-{sfx}" if ":" in k else f"{pre}-{k}-{sfx}"), lab, cap, show=show) for k, lab, cap in items]
    rows = [row(*figs[i:i+per]) for i in range(0, len(figs), per)]
    return head(title, sub) + "\n".join(rows)

files["Notes-Phone.dc.html"] = ("Notes · phone 390", 1800, 1950, board(NF, "nm", "390", 300, 5, "Deck notes · phone 390", "The Notes view of Your deck, server reply held (anticipated) or forced to refuse. The W4 toast stands in the deck toast stack above the tab bar."))
files["Notes-Desktop.dc.html"] = ("Notes · desktop", 1900, 2500, board(NF, "nm", "1300", 560, 3, "Deck notes · desktop", "The same states at 1300, cropped to the panel. The toast takes the deck stack's slot, bottom left beside the rail."))
files["Edit-Phone.dc.html"] = ("Edit copies · phone 390", 1800, 1000, board(EF, "ef4", "390", 300, 5, "Edit copies · foil split · phone 390", "Ghalta, Primal Hunger: ×3 RIX #130 non-foil and ×1 CMM #286 (S4: ×3 non-foil and ×1 foil of RIX #130)."))
files["Edit-Desktop.dc.html"] = ("Edit copies · desktop 480 sheet", 2000, 1050, board(EF, "ef4", "1300", 340, 5, "Edit copies · foil split · the 480 side sheet", "The same states in the desktop sheet."))

os.makedirs(out, exist_ok=True)
boards, order, x = {}, [], 0
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}
    order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T21:00:00Z"}, "title": "Note Mark/Delete + Edit copies foil split", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
