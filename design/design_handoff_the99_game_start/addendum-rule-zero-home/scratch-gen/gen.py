# D10 Rule 0 from Home game start (2026-12-05): writes the canvas boards (/_blob urls) or the repo copies (art/).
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


ANSWER = "<b>Yes: Home start runs Rule 0 whenever a friend is seated, on the table page you already know.</b> Who&#8217;s playing already sets a friends table when a friend is picked (life tracker entry, B2); today the sheet then skips past it into the tracker. Now the decks step&#8217;s <i>Next: the table</i> goes to that table&#8217;s Rule 0 check, the shipped page, and its shipped <i>Start the game</i> opens the tracker with the same seats and decks, guests included. No new step, no question, no toggle: the only new things drawn are a guest&#8217;s seat on the table and a <i>&#8249; Home</i> back row. With nobody from The 99 at the table (you alone, or you and guests) there is nothing to compare, so it stays quick play as shipped."
CALLS = [
 ("G1", "<b>When it runs.</b> A friend seated on Home&#8217;s Who&#8217;s playing (or deck details&#8217; Track a game, the same sheet) means a Rule 0 check, every time. You alone, or you plus guests: quick play, as shipped, since no other deck is on The 99. The <i>Play as a pod</i> chip is unchanged (its pod&#8217;s table). This revises game start Decisions row 1: Rule 0 is still not a question; it follows who is seated."),
 ("G2", "<b>Where it sits.</b> The existing table page, <code>/friends/table/[id]</code>, reached by the decks step&#8217;s <i>Next: the table</i> (its label already promises it). Nothing is added to the sheet. The move replaces <code>/play</code> in history, so the sheet is not behind it."),
 ("G3", "<b>Back.</b> A table set from Home draws its back row as <i>&#8249; Home</i> (DRAFT) and goes to Home; the browser&#8217;s Back lands there too. The table stays open until its 6 am, and Home&#8217;s shipped <i>Tonight&#8217;s table</i> card reopens it. To change who is playing, the setter uses the shipped <i>Seats</i>: on a friends table it reopens Who&#8217;s playing with the picks and guests kept and reseats through the same Done. (Today Seats has no setup for a pod-less table, so it only refreshes: build gap.)"),
 ("G4", "<b>Guests.</b> They never block the check and are never in the read. Each is drawn after the table&#8217;s seats, on the setter&#8217;s device only (a guest&#8217;s name never leaves it): initials tile, the shipped <i>guest</i> tag and <i>No deck</i>, and a DRAFT sub line, <i>not on The 99, so not in the read</i>. The head&#8217;s <i>N seated</i> counts them on that device; friends&#8217; phones show the table&#8217;s seats alone. A guest does not count toward <i>N seats aren&#8217;t in the read yet</i>, since it never will be."),
 ("G5", "<b>Missing decks.</b> All shipped seat states, nothing new: a friend left on <i>No deck</i> or <i>Leave it to</i> them reads <i>Picking their deck</i> and picks on their phone; a short, over-100 or unread deck shows its shipped box; fewer than two read decks gives <i>Nothing to compare yet.</i> A missing deck never stops <i>Start the game</i>: its shipped line says that seat plays on a plain panel. Your own seat still needs a deck before Next when a friend is seated (shipped ruling B)."),
 ("G6", "<b>Start hands back to the tracker.</b> The shipped <i>Start the game</i> opens <code>/friends/table/[id]/play</code>: the table&#8217;s seats and decks (a swap made on the table counts), then the guests after them in seating order. Setup, play, result and Log are shipped; the result saves to the table, so friends get Game to log. Over six with guests, Start is unavailable with its shipped <i>Clear a seat</i> reason."),
 ("G7", "<b>Resume.</b> A game started from such a table lives under the table, so Home&#8217;s live card Resume opens the table&#8217;s play, not <code>/play</code>. <code>tracker_start{from:&quot;home&quot;}</code> keeps its source."),
]
ENG = [
 ("E1", "<code>QuickPlay.onDone</code>: when <code>seat()</code> returns a friends table, store the guests for that table id on the device (tracker storage, keyed like the held game) and <code>router.replace(`/friends/table/${id}?from=home`)</code> instead of opening setup."),
 ("E2", "<code>TableBody</code> takes <code>guests</code> (read after mount from that storage) and <code>fromHome</code> (the param, or the stored record); <code>GuestSeat</code> beside <code>TableSeat</code>; <code>BackLink</code> gains the Home target. StartGame&#8217;s seat count adds the guests."),
 ("E3", "The table&#8217;s play page appends the stored guests after the table&#8217;s seats, with the numbering rule <code>seatsFrom</code> uses today."),
 ("E4", "Seats on a pod-less table: <code>loadTableSetupAction</code> answers the friends setup, and SeatsButton opens <code>WhoSheet</code> with <code>initial</code> picks; Done reseats via <code>setFriendsTableAction</code>. A reseat that drops every friend closes the table and returns to <code>/play</code> setup (shipped close rule)."),
 ("E6", "<b>S1</b>: <code>SocialModal</code> gains <code>steady</code> (phone <code>h-[calc(var(--vv-h,100dvh)*0.86)]</code>, desktop <code>md:h-[min(640px,80dvh)]</code>); every <code>SocialModal</code> in <code>WhoSheet</code> and Rule 0&#8217;s <code>SetupSheet</code> passes it. No other modal changes."),
 ("E5", "Copy: two DRAFT strings through /copy-review: <code>ruleZeroCopy.page.backHome</code> <i>&#8249; Home</i>, <code>ruleZeroCopy.seat.guestSub</code> <i>not on The 99, so not in the read</i>. Everything else on these boards is shipped copy."),
]
GAPS = "Not drawn, covered by the calls: you plus guests only (shipped quick play, G1), the pod chip (unchanged), Seats reopening Who&#8217;s playing (the shipped sheet, G3), a closed or expired table (shipped pages), over six seats (shipped S1). Fixtures are the Rule 0 boards&#8217; own (T2 and T10), Low Sun theme, art from design/*/art."
COPY = [("&#8249; Home", "ruleZeroCopy.page.backHome", "DRAFT"), ("not on The 99, so not in the read", "ruleZeroCopy.seat.guestSub", "DRAFT"),
 ("Next: the table", "trackerCopy.entry.set", "shipped"), ("guest &#183; No deck", "trackerCopy.entry.guestTag, noDeck", "shipped"),
 ("Start the game, and its waiting line", "trackerCopy.table.start, waiting", "shipped"), ("Picking their deck &#183; Nothing to compare yet.", "ruleZeroCopy.seat / read", "shipped")]

def fig2(key, label, cap, t=None, show=None):
    w, h = SZ[key]
    return fig(key, w, h, label, cap, show_w=show, t=t)
def copyrow(a, b, c):
    col = A if c == "DRAFT" else "#959AAD"
    return f'<div style="display:flex;gap:16px;align-items:baseline"><span style="flex:none;width:76px;font:600 11px \'IBM Plex Mono\',monospace;color:{col}">{c}</span><span style="flex:1;font-size:14px;color:#E6E8F0">{a}</span><code style="flex:none;font-size:12px;color:#959AAD">{b}</code></div>'

SZ = {k: tuple(x) for k, x in json.load(open(os.path.join(HERE, 'sizes.json'))).items()}
files = {}
main = head("Rule 0 from Home game start (D10)",
  "Starting a game from Home with friends now runs the Rule 0 check the Friends table runs. Every frame is the app&#8217;s own components from main b847755 with the proposal patched in (scratch-gen/proposal.diff), Low Sun theme.")
main += panel("The answer", para(ANSWER))
main += row(panel("The calls", "\n".join(rule(c, t) for c, t in CALLS), 1000),
  panel("The flow, phone", row(
    fig2("rz-s-phone", "1 &#183; Tonight&#8217;s decks (shipped)", "A friend seated: Next: the table now goes to the table.", t="G2", show=230),
    fig2("rz-t-phone-a", "2 &#183; The table (new: guest, &#8249; Home)", "The shipped Rule 0 check.", t="G3 G4", show=230),
    fig2("rz-p-phone", "3 &#183; Tracker setup (shipped)", "Same seats and decks, guest after.", t="G6", show=230), gap=20)), gap=32)
main += row(panel("For engineering", "\n".join(rule(c, t) for c, t in ENG), 1000),
  panel("Copy", "\n".join(copyrow(*c) for c in COPY) + para(GAPS)), gap=32)
files["Main.dc.html"] = ("The calls", 1900, 2600, main)

p = head("Phone &#183; 390", "The table page as a Home start reaches it, full length, then the steps either side of it.")
p += row(fig2("rz-t-phone-a", "Every deck read, a guest", "Colin&#8217;s Zimone flagged above the table, as on Friends. Sam is a guest: after the seats, never in the read, 5 seated on this phone.", t="G3 G4"),
         fig2("rz-t-phone-b", "Decks missing", "Peter&#8217;s deck is short, Max is still picking: Nothing to compare yet. Start stays live with its shipped waiting line.", t="G5"),
         fig2("rz-s-phone", "Before: Tonight&#8217;s decks", "Shipped. Next: the table now opens the table above.", t="G2"),
         fig2("rz-p-phone", "After: Start the game", "Shipped setup at the table&#8217;s play: four seats with decks, then Sam.", t="G6"))
files["Phone.dc.html"] = ("Phone", 1900, 2500, p)

d = head("Desktop &#183; 1300", "Same page at desktop: seats on the left, the read and Start in the right column, as shipped.")
d += row(fig2("rz-t-desk-a", "Every deck read, a guest", "&#8249; Home in the head band; Sam after the seats.", t="G3 G4", show=860),
         fig2("rz-t-desk-b", "Decks missing", "Nothing to compare yet; Start with the waiting line.", t="G5", show=860))
d += row(fig2("rz-s-desk", "Before: Tonight&#8217;s decks (640 dialog)", "Shipped.", t="G2", show=860),
         fig2("rz-p-desk", "After: tracker setup", "Shipped, with the guest seated.", t="G6", show=860))
files["Desktop.dc.html"] = ("Desktop", 1900, 1900, d)

STEADY = "<b>One steady size for every screen of the sheet.</b> Who&#8217;s playing, Tonight&#8217;s decks and each deck list now share one height, so moving between them, or opening a player with 1 deck after one with 17, never resizes the sheet. Desktop: the 640 dialog is 640 tall (less on a short window: <code>min(640px, 80dvh)</code>), the pattern the collection revert dialog already uses. Phone: the sheet takes the shipped <code>tall</code> height (86% of the screen) on every screen. A short list leaves room under it; a long one scrolls inside, with the head and the footer bar fixed. Rule 0&#8217;s setup sheet on Friends is the same sheet, so it gets the same height."
st = head("Deck picker &#183; one steady size (S1)", STEADY)
st += h2("Desktop, before: four screens, four heights")
st += row(*[fig2(f"rz-st-{k}-b-1300", l, "", show=420) for k, l in [("who","Who&#8217;s playing"),("decks","Tonight&#8217;s decks"),("mine","Your deck (1)"),("many","Colin&#8217;s deck (17)")]], gap=24)
st += h2("Desktop, after: one height, the list scrolls")
st += row(*[fig2(f"rz-st-{k}-a-1300", l, "", t="S1", show=420) for k, l in [("who","Who&#8217;s playing"),("decks","Tonight&#8217;s decks"),("mine","Your deck (1)"),("many","Colin&#8217;s deck (17)")]], gap=24)
st += h2("Phone, after (before: Your deck was a short sheet, Colin&#8217;s ran to the top)")
st += row(*[fig2(f"rz-st-{k}-a-390", l, "", t="S1", show=300) for k, l in [("who","Who&#8217;s playing"),("decks","Tonight&#8217;s decks"),("mine","Your deck (1)"),("many","Colin&#8217;s deck (17)")]], fig2("rz-st-mine-b-390", "Before: Your deck", "", show=300), gap=24)
files["Steady.dc.html"] = ("Deck picker steady size", 1900, 2350, st)

os.makedirs(out, exist_ok=True)
x = 0; boards = {}; order = []
for name, (title, w, h, body) in files.items():
    open(os.path.join(out, name), "w").write(page(title, w, h, body))
    boards[name] = {"x": x, "y": 0, "w": w, "h": h, "title": title}; order.append(name); x += w + 80
if mode == "canvas":
    json.dump({"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-05T09:00:00Z"}, "title": "Rule 0 from Home game start (D10)", "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": {}, "designSystems": []}, open(os.path.join(out, "canvas.json"), "w"), indent=1)
print("wrote", list(files))
