# Pending states for slow presses (2026-12-05): canvas boards (/_blob urls) or repo copies (art/).
# python3 gen.py canvas <outdir> | python3 gen.py repo <outdir>
import json, os, sys, html

mode, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
BLOB = json.load(open(os.path.join(HERE, "blobs.json"))) if mode == "canvas" else {}
SZ = {k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "..", "art", "sizes.json"))).items()}
def src(k): return BLOB[k] if mode == "canvas" else f"art/{k}.webp"

FONT = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">'
A = "#E8A25C"

def page(title, w, h, body):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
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
<p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1500px">{sub}</p>
</div>'''

def tag(t):
    return f'<span style="font:600 11px \'IBM Plex Mono\',monospace;letter-spacing:.06em;color:#0A0B0F;background:{A};border-radius:5px;padding:2px 7px;white-space:nowrap">{t}</span>'

def fig(key, label, cap, t=None, show=None):
    for pre in ("pp4-", "pp3-", "pp2-"):
        k2 = key.replace("pp-", pre, 1)
        if k2 in SZ: key = k2; break
    w, h = SZ[key]
    sw = show or w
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
    s = f'<p style="margin:0;font-size:14px;line-height:1.6;color:#959AAD;max-width:1500px">{sub}</p>' if sub else ""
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
    return f'<p style="margin:0;font-size:14px;line-height:1.65;color:#C9CDDA">{t}</p>'

boards, order = {}, []
def emit(name, title, w, h, body, x, y):
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": y, "w": w, "h": h, "title": title}
    order.append(name)

# ---------------- Main: the pattern ----------------
main = head("Pending states for slow presses (R3)",
    "R3 redraws these presses as Waits (#3760): the pressed button acknowledges at once, the result draws on the answer. From your notes: Offered reads like Requested; the note line sits right under its field on phones; I got it's two banners share one place, right above the buttons. R2: Requested sits on the same centre line as Ask instead; one rule now decides where an error shows, and every refusal here follows it; I got it answers in its own modal, as shipped in 8.14. Every frame is main's own components. The error rule below is the final ruling after an app-wide sweep, saved for engineering in docs/agents/error-placement.md (PR #3761).")
main += row(panel("Where an error shows: the ruling (W1&#8211;W4)", "".join([
    para("Tell the reader where they're looking. Take the first rule that fits."),
    rule("W1", "<b>Pressed in a modal, sheet or confirm pane</b>: the error stays in it. A row's error is a line under that row; a form's is its banner above the buttons, with Try again. A docked confirm pane counts. Never a toast over an open modal, and never close a modal to show one (8.14, made general)."),
    rule("W2", "<b>Something typed</b>: the words stay (or come back) in the field and the line sits right under it. A network failure goes on the form's banner with Try again, never a toast."),
    rule("W3", "<b>On the page, judged after the rollback</b>: if the thing is back in its place (a row that was removed, folded or swapped at the press, or a chip inside a row), the line goes under that row. A press on a whole list reports under the control that was pressed."),
    rule("W4", "<b>Nothing left on screen to hold a line</b> (gone for good, a lone chip or tile, a menu that closed, a navigation, a copy, a background read, a modal already closed): the page's toast, and it names the thing. Deck pages use the deck toast stack; other pages, the shared toast."),
    para("<b>One look.</b> Every line is the shipped MutationError (warning ink); every form-level failure is the confirm banner; the danger red is kept for destructive presses. Receipts follow the same rules. A hook returns the refusal and the surface places it. The sweep found about 40 toasts that should be lines (mostly Friends and Settings rows) and 12 off-style lines; they're listed for engineering and fixed in the next PR that touches each one."),
]), w=980), panel("Applied here", "".join([
    rule("A", "Ask, in the Friends with a spare sheet: <b>W1</b>, a line under the friend's row. Was a toast."),
    rule("B", "Offer, in the You have this sheet: <b>W1</b>, a line under the row. Was a toast."),
    rule("C", "Add a note: <b>W2</b>. The words never left the field; the line sits right under it."),
    rule("D", "Edit a note: <b>W2</b>. The field is still open with the reader's words; the shipped line sits right under it."),
    rule("E", "I got it: <b>W1</b>. The modal turns into its answer when it lands. A failure leaves the form as it was, with the shipped banner right above the buttons. Closed with Done before the answer: <b>W4</b>, the deck toast."),
    rule("M", "Mark done, Reopen, Delete (the other round): <b>W3</b>. The row is back in its place, so the line goes under it."),
])))
main += row(panel("The pending pattern: Waits (R3)", "".join([
    para("These presses are Waits in the press registry (#3760): the result needs the server (an id, a receipt), so only the result waits. The press itself answers within one frame."),
    rule("P1", "<b>At the press</b>: the pressed button draws the busy edge, the app&#8217;s one loader for a waiting control (Hugh, 2026-11-30). Its label stays; nothing else on the surface changes."),
    rule("P2", "<b>Still live</b>: nothing dims and nothing else disables. Typed words stay editable, Cancel stays live, other rows stay pressable. A second press of the waiting button does nothing (aria-busy)."),
    rule("P3", "<b>The answer</b>: the finished state draws (Requested, Offered, the new note, the saved words, the receipt), and focus moves to it."),
    rule("P4", "<b>Refused</b>: the edge stops, nothing has moved, and the error shows where the ruling puts it."),
    rule("P5", "<b>Never</b>: Sending&#8230; / Adding&#8230; / Saving&#8230; label swaps, opacity, disabled look, a spinner, a temporary row."),
]), w=980), panel("Copy, and questions", para(
    "<b>One line changes.</b> <code>deckNotesCopy.add.refused</code>: &#8220;We couldn&#8217;t add that note. Try again.&#8221; The pending labels (<code>add.adding</code>, <code>edit.saving</code>, I got it&#8217;s <code>adding</code>) are no longer drawn.") +
    rule("Q1", "On an outlined button (Ask, Offer) the busy edge sits on the border&#8217;s own ink, so it reads quieter than on a filled one (Add, Save, Add 1 copy). Drawn as shipped; say if you want it louder.") +
    rule("Q2", "I got it closed before its answer: the answer is the deck toast (W4), as shipped for a failed Undo.")))
emit("Main.dc.html", "The pattern and the error rule", 2000, 1500, main, 0, 0)

# ---------------- per-press boards ----------------
def press_board(name, title, sub, phone, desk, x, y, w=2000, h=2100, desk_show=None, zoom=None):
    body = head(title, sub)
    body += h2("Phone · 390")
    body += row(*[fig(f"pp-{k}-390", l, c, t) for k, l, c, t in phone])
    if zoom:
        body += h2("The pressed button, close up", "The busy edge: the app's one loader for a waiting control (Hugh, 2026-11-30). A strip along the button's foot with a segment sweeping through it, after a 120ms beat; still and full width under reduced motion. The label never changes.")
        body += row(fig(zoom, "Waiting", "Zoomed 2&#215; from the phone frame.", show=SZ[zoom][0]))
    body += h2("Desktop · 1300", "Cropped to the surface; the page around it is unchanged.")
    body += row(*[fig(f"pp-{k}-1300", l, c, t, show=desk_show) for k, l, c, t in desk])
    emit(name, title, w, h, body, x, y)

ASK = [
    ("ask-rest", "Before", "Three friends have a spare. Each row has Ask.", "A"),
    ("ask-wait", "At the press", "Peter's Ask draws the busy edge; its label stays. Dana's and Mo's rows stay live, nothing dims, and focus stays on the pressed Ask.", "P1 P2"),
    ("ask-press", "The answer", "Peter reads Requested and 14 days left, on the same centre line as the Ask instead buttons below. Focus moves to Requested.", "P3"),
    ("ask-refused", "Refused", "The edge stops; Peter&#8217;s row keeps Ask and says why on a line under it.", "P4 W1"),
]
press_board("Ask.dc.html", "A · Ask for a spare", "Friends with a spare, on a Shopping card. The same row end draws in the all-decks cart, so the cart follows the same frames. An ask on another row while Peter's is out draws its own edge and is sent after Peter's answers (one lane per card), so it never needs Peter's id.",
    ASK, ASK, 2080, 0, desk_show=440, zoom="pp4-ask-zoom", h=2500)

OFFER = [
    ("offer-rest", "Before", "You can spare 2; Peter wants one.", "B"),
    ("offer-wait", "At the press", "Offer draws the busy edge; its label stays. Nothing else changes and nothing dims.", "P1"),
    ("offer-press", "The answer", "Offered reads like Requested in the Ask sheet: an accent dot, on the same centre line as Offer. 14 days left; the foot says Peter has been told; the tile&#8217;s glyph takes the offered mark.", "P3"),
    ("offer-refused", "Refused", "The edge stops; Offer stays in its column with the line under the row.", "P4 W1"),
]
press_board("Offer.dc.html", "B · Offer a spare", "You have this, from a friend's Wishlist tab.", OFFER, OFFER, 4160, 0, w=2000, h=2500, desk_show=440, zoom="pp4-offer-zoom")

NOTES = [
    ("note-typed", "Before", "A note typed in the field.", "C"),
    ("note-wait", "At the press", "Add draws the busy edge; its label stays (no Adding&#8230;). The words stay in the field, still editable, and the keyboard stays up.", "P1 P2"),
    ("note-press", "The answer", "The note is at the top of Open, dated today, tags drawn from the server. The field clears (unless the reader changed it while waiting) and keeps focus.", "P3"),
    ("note-refused", "Refused", "The edge stops. The words never left the field; the line sits right under it, above Add.", "P4 W2"),
]
EDITS = [
    ("edit-open", "Before: editing", "Edit open, with words added.", "D"),
    ("edit-wait", "At Save", "Save draws the busy edge; its label stays (no Saving&#8230;). The field stays open and editable; Cancel stays live.", "P1 P2"),
    ("edit-press", "The answer", "The field closes and the row shows its new words.", "P3"),
    ("edit-refused", "Refused", "The edge stops; the field is still open with the reader&#8217;s words, the line right under it, above Cancel and Save.", "P4 W2"),
]
body = head("C and D · Add and Edit a note", "The deck page's Notes view. Mark done, Edit or Delete on a new note can only follow once it has its id, so the row appears on the answer, not before.")
body += h2("Add · phone 390") + row(*[fig(f"pp-{k}-390", l, c, t) for k, l, c, t in NOTES])
body += h2("The pressed buttons, close up", "The busy edge on Add and on Save, zoomed 2&#215;.") + row(fig("pp4-note-zoom", "Add, waiting", "", show=SZ["pp4-note-zoom"][0]), fig("pp4-edit-zoom", "Save, waiting", "", show=SZ["pp4-edit-zoom"][0]))
body += h2("Add · desktop 1300") + row(*[fig(f"pp-{k}-1300", l, c, t, show=440) for k, l, c, t in NOTES])
body += h2("Edit · phone 390") + row(*[fig(f"pp-{k}-390", l, c, t) for k, l, c, t in EDITS])
body += h2("Edit · desktop 1300") + row(*[fig(f"pp-{k}-1300", l, c, t, show=440) for k, l, c, t in EDITS])
emit("Notes.dc.html", "C and D · Add and Edit a note", 2000, 3800, body, 0, 1620)

GI = [
    ("gi-confirm", "Before", "Bought this card? with Add 1 copy.", "E"),
    ("gi-wait", "At Add", "Add 1 copy draws the busy edge; its label stays (no Adding&#8230;). The form stays at full ink, holding the choices it sent, and Cancel stays live: closed now, the answer arrives as the deck toast (W4).", "P1 P2"),
    ("gi-press", "The answer", "The modal turns into its shipped answer (8.14): art, the line, History, Undo and Done. The row moves to its held slot behind it.", "P3 W1"),
    ("gi-claimed", "Answer: an older deck took it", "The where-it-went line in the same answer. Here an older deck was short too, so Ghalta stays on the list.", "P3"),
    ("gi-refused", "Refused", "The edge stops; the form stays with its choices, the shipped banner right above the buttons.", "P4 W1"),
    ("gi-stale", "Changed elsewhere", "The same place: the stale banner sits right above the buttons too (it was at the top of the form), with the new count. One place for the form&#8217;s answer.", "P4 W1"),
]
press_board("IGotIt.dc.html", "E · I got it", "A deck's Shopping list. The all-decks cart takes the same steps in its own modal (8.14 ships there too).",
    GI, GI, 2080, 2620, w=2350, h=3800, desk_show=400, zoom="pp4-gi-zoom")

json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T21:30:00Z"}, "title": "Pending states for slow presses", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", order)
