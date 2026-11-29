# Catch-up stops R1 (2026-11-29). A tour stop whose section is not on the page when its tour runs (Pods before the first
# friend; a friend's Decks or Spares while the friend has none) is skipped, then plays once on its own the first time the
# section appears. Drawn as the approved tours are (gen_r6.py head: card(), frame(), Home's shipped FirstRunTour).
# Frames: catchups.py + render_catchups.js -> src/cu-*.png; this script composes art/v-cu-*.webp and writes the boards.
# Usage: python3 gen_cu.py <root>
import os, sys, json
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1]
P = os.path.join(ROOT, 'project'); S = os.path.join(ROOT, 'src'); A = os.path.join(P, 'art')
src = open(os.path.join(HERE, 'gen_r6.py')).read()
src = src[:src.index('# ---------- Collection')]
g = {'__name__': 'r6', '__file__': os.path.join(HERE, 'gen_r6.py')}
_argv = sys.argv; sys.argv = ['r6', ROOT]
exec(src, g)
sys.argv = _argv
ns, labelled, page, card, frame, COPY = g['ns'], g['labelled'], g['page'], g['card'], g['frame'], g['COPY']
X = '✕'

# ---------- frames ----------
BG = (26, 23, 17)
def save(img, n): img.save(f'{A}/{n}.webp', quality=86)
im = lambda n: Image.open(f'{S}/{n}.png').convert('RGB')
save(im('cu-fd'), 'v-cu-fd')
save(im('cu-gd'), 'v-cu-gd')
save(im('cu-gp'), 'v-cu-gp')
fp = im('cu-fp'); SC = 575  # pods to the upper part of the screen (top 105), as the R6 phone stops
v = Image.new('RGB', (780, 1688), BG); v.paste(fp.crop((0, SC * 2, 780, fp.height)), (0, 0))
tab = Image.open(f'{S}/ph-tab.png').convert('RGB'); v.paste(tab, (0, 1688 - tab.height)); save(v, 'v-cu-fp')

# ---------- copy ----------
FT = {'pods': ('The people you play with', 'A pod is a group of friends you play with. Tick one to share your spares with it, and open its Rule 0 check to compare everyone’s deck before a game.')}
FP = {'decks': ('Colin’s decks', 'The decks Colin shares, newest first. Open one to see its whole list.'),
      'spares': ('What Colin can spare', 'Cards none of Colin’s decks need. Ask for one, or trade for it from both sides. Cards on your wishlist come first.')}
LONE = {'kicker': 'New · {place}', 'close': 'Close', 'finish': 'Finish', 'foot': 'See this tour again from About › Friends.'}
PIC = {'pods': ('pic-pods.webp', 'A pod, once you make one')}

def lone(place, title, body, foot, pos, pic=None, phone=False):
    p = ''
    if pic:
        s, cap = PIC[pic]
        p = (f'<div style="margin-top:12px;height:{128 if phone else 118}px;overflow:hidden;border-radius:9px;border:1px solid var(--border-strong)"><img src="art/{s}" alt="" style="display:block;width:100%;height:100%;object-fit:cover"></div>'
             f'<span style="display:block;margin-top:6px;font:500 10px IBM Plex Mono,monospace;color:var(--fg-faint)">{cap}</span>')
    return (f'<div class="zc" role="dialog" aria-label="{title}" style="{pos}"><div class="zhd"><span class="zk">{LONE["kicker"].format(place=place)}</span>'
            f'<button type="button" class="zx" aria-label="{LONE["close"]}">{X}</button></div>'
            f'<h2>{title}</h2><p class="zb">{body}</p>{p}<p class="zfoot">{foot}</p>'
            f'<div class="zft" style="justify-content:flex-end"><span class="zbt"><button type="button" class="znx">{LONE["finish"]}</button></span></div></div>')

def today_pic(n, count, place, title, body, foot, pos, pic, phone=False):
    html = card(n, count, place, title, body, foot, pos)
    s, cap = PIC[pic]
    p = (f'<div style="margin-top:12px;height:{128 if phone else 118}px;overflow:hidden;border-radius:9px;border:1px solid var(--border-strong)"><img src="art/{s}" alt="" style="display:block;width:100%;height:100%;object-fit:cover"></div>'
         f'<span style="display:block;margin-top:6px;font:500 10px IBM Plex Mono,monospace;color:var(--fg-faint)">{cap}</span>')
    i = html.index('</p>', html.index('class="zb"')) + 4
    return html[:i] + p + html[i:]

TAG = lambda kind: (f'<span style="display:inline-block;margin-right:10px;padding:2px 8px;border-radius:5px;font:600 11px IBM Plex Mono,monospace;letter-spacing:.12em;'
                    + ('background:#CF8745;color:#14110E">PROPOSED' if kind == 'P' else 'background:#3A3229;color:#EDE6D8">TODAY') + '</span>')
def lab(kind, t, html): return labelled(TAG(kind) + t, html)

GAP = 60
def row(*fs): return f'<div style="display:flex;gap:{GAP}px;align-items:flex-start;background:#0f0d0a">' + ''.join(fs) + '</div>'
SP = '<div style="height:60px;background:#0f0d0a"></div>'
def plate(w, h, inner, phone=False):  # a card alone, for the card board
    return f'<div class="zf{" zph" if phone else ""}" style="width:{w}px;height:{h}px;background:#14110E;border-radius:12px;{ns["TOK"]}">{inner}</div>'

BOARDS = {}
def add(name, title, w, h, body): BOARDS[name] = (title, w, h, body)

# ---------- Card: today's last stop beside the lone stop ----------
pt, pb = FT['pods']; st, sb = FP['spares']
cards_d = [
    lab('T', 'K1 · DESKTOP · FRIENDS TOUR, STOP 5 OF 5 (APPROVED R6)', plate(380, 400, today_pic(5, 5, 'Friends', pt, pb, 'See this tour again from About › Friends.', 'left:20px;top:20px', 'pods'))),
    lab('P', 'K2 · DESKTOP · LONE STOP · PODS (EMPTY: PICTURE)', plate(380, 400, lone('Friends', pt, pb, LONE['foot'], 'left:20px;top:20px', 'pods'))),
    lab('P', 'K3 · DESKTOP · LONE STOP · SPARES (FILLED: NO PICTURE)', plate(380, 400, lone('Spares', st, sb, LONE['foot'], 'left:20px;top:20px'))),
]
cards_p = [
    lab('T', 'K4 · PHONE · STOP 5 OF 5', plate(390, 460, today_pic(5, 5, 'Friends', pt, pb, 'See this tour again from About › Friends.', 'top:20px', 'pods', True), True)),
    lab('P', 'K5 · PHONE · LONE STOP · PODS', plate(390, 460, lone('Friends', pt, pb, LONE['foot'], 'top:20px', 'pods', True), True)),
    lab('P', 'K6 · PHONE · LONE STOP · SPARES', plate(390, 460, lone('Spares', st, sb, LONE['foot'], 'top:20px', None, True), True)),
]
notes = [
    ('Kicker', '<code>N of M · Place</code> becomes <code>New · Place</code>. A count of one tells nothing; <i>New</i> says why a card appeared on a page the reader has toured.'),
    ('Diamonds', 'Hidden, and the row’s label (<i>Step 1 of 1</i>) with them. Finish keeps its place at the right.'),
    ('Presses', 'Finish alone: no Back, no Next. ✕ stays, labelled <i>Close</i> (there is no tour to skip). Either one spends the stop.'),
    ('Foot', 'The last stop’s foot, unchanged: <i>See this tour again from About › Friends.</i> It is the one line every catch-up needs: where the rest lives. No count, no <i>✕ skips</i>.'),
    ('Picture', 'Same rule as the tours: a picture only when the lit section is still empty. Pods first draws empty (a first friend, no pod yet), so it carries the pod picture. Decks and Spares play because they just filled, so they never do.'),
    ('Size', 'Same card: 340 from md, docked 16 above the tab bar at 390, 44px presses. Placement is the stop’s own from its tour.'),
]
cb = ('<div style="display:flex;gap:60px;background:#0f0d0a;width:1840px">'
      '<div style="display:flex;flex-direction:column">' + row(*cards_d) + SP + row(*cards_p) + '</div>'
      f'<div class="mb" style="width:520px;flex:none;padding:40px 0 0;background:transparent;gap:18px;{ns["TOK"]}"><span class="kk">The lone stop, against today’s last stop</span>'
      '<div class="calls" style="grid-template-columns:1fr">' + ''.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in notes) + '</div></div></div>')
CW = 380 * 3 + GAP * 2 + 60 + 520
add('Card.dc.html', 'The lone-stop card · today’s last stop beside it', CW, 1000, cb)

# ---------- Surfaces ----------
pods_d = lab('P', 'S1 · DESKTOP 1300 · /friends, FIRST VISIT AFTER THE FIRST FRIEND · PODS',
             frame('v-cu-fd.webp', 1300, 950, (812, 160, 448, 166), lone('Friends', pt, pb, LONE['foot'], 'left:812px;top:349px', 'pods')))
pods_p = lab('P', 'S2 · PHONE 390 · PODS', frame('v-cu-fp.webp', 390, 844, (16, 105, 358, 166), lone('Friends', pt, pb, LONE['foot'], 'bottom:16px', 'pods', True), phone=True))
dt, db = FP['decks']
decks_d = lab('P', 'S3 · DESKTOP 1300 · A FRIEND’S PAGE, FIRST DECK SHARED · DECKS',
              frame('v-cu-gd.webp', 1300, 950, (98, 150, 78, 37), lone('Decks', dt, db, LONE['foot'], 'left:98px;top:210px')))
decks_p = lab('P', 'S4 · PHONE 390 · DECKS', frame('v-cu-gp.webp', 390, 844, (30, 212, 82, 42), lone('Decks', dt, db, LONE['foot'], 'bottom:16px', None, True), phone=True))
spares_d = lab('P', 'S5 · DESKTOP 1300 · A FRIEND’S PAGE, FIRST SPARES · SPARES',
               frame('v-sd-0.webp', 1300, 950, (266, 156, 84, 38), lone('Spares', st, sb, LONE['foot'], 'left:266px;top:217px')))
spares_p = lab('P', 'S6 · PHONE 390 · SPARES', frame('v-sp-0.webp', 390, 844, (264, 218, 118, 42), lone('Spares', st, sb, LONE['foot'], 'bottom:16px', None, True), phone=True))
W3 = 1300 * 3 + GAP * 2
add('Surfaces.dc.html', 'The lone stop on Pods, a friend’s Decks and a friend’s Spares · 1300 and 390', W3, 1000 + 60 + 900,
    row(pods_d, decks_d, spares_d) + SP + row(pods_p, decks_p, spares_p))

# ---------- Main ----------
calls = [
    ('One card serves all three', 'The lone stop is TourCard with its count taken away: kicker <code>New · Place</code>, ✕, title, body, the picture only if the lit section is empty, the last stop’s foot, and Finish. Nothing in it depends on which tour it came from, so Pods, Decks and Spares share it.'),
    ('When it plays', 'Its tour ran without it (the section was not on the page). It opens the first time the section is drawn: Pods on the first Friends visit after the pane appears (a first friend, or a first pod); Decks or Spares the first time any friend’s page opens with that tab’s count above 0, on whichever tab opened. It lights the same control its stop lights (the Pods pane, the strip’s tab), names the friend whose page it is, and waits as tours do: page settled, +600ms, no sheet open (the friend-accepted sheet holds it).'),
    ('Seen, once each', 'Each catch-up is spent when it opens, however it ends, and separately from the others and from its tour. If the reader retakes the tour from About once the section is there, the stop plays inside the tour and its catch-up is spent with it.'),
    ('The tours themselves', 'A skipped stop drops out of the count: the Friends tour with no Pods pane is four stops, so stop 1’s foot reads <code>Four stops · ✕ skips the tour</code>, and the Friends stop becomes the last (Finish, last foot). A friend’s page tour for a friend sharing nothing but a wishlist is one stop: it draws as this lone card, kicker <code>Wishlist</code> with no <i>New</i>.'),
    ('Collection and the deck tour', 'No catch-ups: every stop they light is on the page whenever they run.'),
    ('Per-friend sharing (#3475)', 'Spares “has none” means the tab shows no cards to this reader, shared-but-empty or not shared. The catch-up plays when Colin’s spares first show to the reader, which is when the body reads true.'),
]
qs = [('Q1', 'Decks and Spares due on the same open', 'A (rec.): one catch-up per page open, in the strip’s order: Decks now, Spares the next time a friend’s page opens with spares. Every catch-up stays the lone card. B: the two play back to back as a two-stop run (1 of 2, diamonds, Back), the tour card as it is.')]
copyrows = [('lone.kicker', 'New · {place}  (place: Friends, Decks, Spares)'), ('lone.close', 'Close  (the ✕’s label; the tours keep Skip the tour)'),
            ('lone.foot', 'See this tour again from About › Friends.  (the last-stop foot, reused)'), ('lone.finish', 'Finish  (tourCopy.finish)'),
            ('stops foot', '{Count} stops · ✕ skips the tour  (Friends and a friend’s page count the stops this run has)'),
            ('titles, bodies', 'The stops’ own, unchanged (friends-tour.ts pods; friend-page-tour.ts decks, spares)')]
main = ('<div class="mb" style="' + ns['TOK'] + '">'
        '<div style="display:flex;flex-direction:column;gap:10px"><span class="kk">The 99 · help · walkthroughs · catch-up stops · R1 · 2026-11-29</span>'
        '<h1>The catch-up stop</h1>'
        '<p class="lede">Three tour stops light sections that are not on the page the first time the tour runs: <b>Pods</b> before the first friend, and a friend’s <b>Decks</b> and <b>Spares</b> while the friend has none. Hugh’s ruling: the stop is skipped in its tour, then plays once, on its own, the first time its section appears. This round draws that lone stop. Boards: <b>Card</b> (the card beside today’s last stop) and <b>Surfaces</b> (Pods, Decks, Spares at 1300 and 390). Every frame is the shipped app; TODAY and PROPOSED are tagged.</p></div>'
        '<div class="calls">' + ''.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in calls) + '</div>'
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:36px;align-items:start">'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Open for Hugh</span><div class="qs">'
        + ''.join(f'<div><span class="qn">{n}</span><b>{t}</b><span>{d}</span></div>' for n, t, d in qs) + '</div>'
        '<span class="kk" style="margin-top:14px">Where it goes</span><table class="copyt">'
        '<tr><td>Addendum</td><td>design_handoff_the99_social_r3/addendum-tour/CATCH-UP.md, beside the tour README</td></tr></table></div>'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Copy (for /copy-review)</span><table class="copyt">'
        + ''.join(f'<tr><td>{k}</td><td>{v}</td></tr>' for k, v in copyrows) + '</table></div>'
        '</div></div>')
add('Main.dc.html', 'Main · the calls, the question and the copy · R1', 1600, 1000, main)

order = ['Main.dc.html', 'Card.dc.html', 'Surfaces.dc.html']
for f in os.listdir(P):
    if f.endswith('.dc.html'): os.remove(os.path.join(P, f))
boards, y = {}, 0
for name in order:
    title, w, h, body = BOARDS[name]
    open(os.path.join(P, name), 'w').write(page(title, w, h, body))
    boards[name] = {'x': 0, 'y': y, 'w': w, 'h': h, 'title': title}
    y += h + 120
canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': '2026-11-29T00:30:00Z'}, 'title': 'Walkthroughs: the catch-up stop', 'launch': {'view': 'canvas'},
          'pages': [], 'boards': boards, 'order': order, 'notes': {}, 'designSystems': []}
json.dump(canvas, open(os.path.join(P, 'canvas.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', order)
