# python3 gen.py canvas ../canvas/project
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



P=390
main = page("Start a new game", 1860, 2460, "\n".join([
 head("Start a new game", "One button replaces two. It opens on the decks, with the same players seated on the deck they just played, so you change only what&#8217;s different. Playing with someone new? Press Players."),
 row(fig("r-result",390,844,"1. Start a new game","&#8220;Rematch, same seats&#8221; is gone.",P),
     fig("r-decks",390,844,"2. The decks","Opens over the result. Closing it goes back to the result, with nothing lost.",P),
     fig("r-list",390,844,"3. Pick a new one","The same deck list as Who&#8217;s playing.",P),
     fig("r-who",390,844,"4. Different players","Players opens Who&#8217;s playing with last game&#8217;s players picked. Add or remove anyone.",P)),
 h2("At a Rule 0 table", "Friends can also change their own deck on their phones between games, and this sheet shows whatever they picked."),
 row(fig("r-held",390,844,"When someone else set the table","You can change your own deck here, but not the players. Seats you can&#8217;t pick for show their deck with no arrow. If you set the table, you can change your friends&#8217; decks too, as you can today.",P),
     fig("r-new-d",1180,820,"iPad","The same sheet, over the result. Here you and Colin changed decks.",1180)),
 panel("What carries over to the next game", "".join([
   rule("1","<b>Players, decks, table layout, and starting life.</b> Change any of them before you start."),
   rule("2","<b>Where everyone sits.</b> Today, faces you dragged to a different side go back to their first spots in the next game. They&#8217;ll stay where you put them."),
   rule("3","<b>Each game&#8217;s own result.</b> At a Rule 0 table, each new game will save as its own, with the decks played in it."),
 ])),
]))
turns = page("Turns off", 1860, 1240, "\n".join([
 head("No &#8220;Who goes first&#8221; with turns off", "The row goes away when Turns is Off and comes back when it&#8217;s on Track. With turns off, Start opens the game right away, with no dice roll."),
 row(fig("s-on",390,844,"Turns: Track","As it is today.",P),
     fig("s-off",390,844,"Turns: Off","The row is gone. Start and everything above it stay where they were.",P),
     fig("s-off-d",1180,869,"iPad, Turns: Off","The whole setup screen, scrolled out. One less row to scroll past.",880)),
]))
os.makedirs(out, exist_ok=True)
open(f"{out}/Main.dc.html","w").write(main); open(f"{out}/TurnsOff.dc.html","w").write(turns)
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-31T07:00:00Z"},"title":"Rematch with new decks","launch":{"view":"canvas"},"pages":[],"boards":{"Main.dc.html":{"x":0,"y":0,"w":1860,"h":2460,"title":"Start a new game"},"TurnsOff.dc.html":{"x":1940,"y":0,"w":1860,"h":1240,"title":"Turns off"}},"order":["Main.dc.html","TurnsOff.dc.html"],"notes":{},"designSystems":[]},open(f"{out}/canvas.json","w"),indent=1)
