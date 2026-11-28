# Help panels R3 (2026-11-28, Hugh 2:29 PM MT): no panels. Collection gets a one-time walkthrough of its tabs, Trades a
# one-time walkthrough inside the trade sheet the first time it opens, and Games gets nothing new (the shipped empty
# state already says it). Both walkthroughs are the shipped first-run tour (src/components/discovery/first-run-tour.tsx):
# a 66% scrim with one cutout, R1's halo ring, and TourCard (340 wide from md, docked at 390).
# Frames are the shipped renders (collection-quick-filters qf-*-r2-full, friend trades R11 S2) with the tour drawn over them.
# Usage: python3 gen_r3.py <root>
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = sys.argv[1]
P = os.path.join(ROOT, 'project')
src = open(os.path.join(HERE, 'tuning_gen.py')).read()
src = src[:src.index('DW, PW = 1300, 390')]
g = {'__name__': 'ti', '__file__': os.path.join(HERE, 'tuning_gen.py')}
_argv = sys.argv; sys.argv = ['ti', ROOT]
exec(src, g)
sys.argv = _argv
ns = g['ns']; labelled = g['labelled']; page = g['page']

CSS = '''
.zf{position:relative;overflow:hidden;font-family:"IBM Plex Sans",sans-serif;color:var(--fg-body)}
.zf > img{display:block}
.zf svg.zscrim{position:absolute;inset:0}
.zf .zhalo{position:absolute;box-shadow:0 0 0 2px color-mix(in oklab,var(--accent) 75%,transparent),0 0 0 6px color-mix(in oklab,var(--accent) 20%,transparent)}
.zc{position:absolute;width:340px;box-sizing:border-box;display:flex;flex-direction:column;border-radius:14px;border:1px solid var(--border-strong);background:var(--surface-raised,#211D18);padding:14px 16px 14px 18px;z-index:2;box-shadow:0 24px 60px rgba(0,0,0,.55);color:var(--fg-body);text-align:left}
.zf.zph .zc{width:auto;left:16px;right:16px;padding:14px 16px 16px}
.zc .zhd{display:flex;align-items:center;justify-content:space-between;gap:10px}
.zc .zk{font:500 10.5px "IBM Plex Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
.zc .zx{width:32px;height:32px;margin:-6px -10px -6px 0;display:flex;align-items:center;justify-content:center;font-size:15px;color:var(--fg-faint);border:0;background:transparent}
.zc h2{margin-top:6px;font-family:"Cinzel",serif;font-weight:600;font-size:19px;line-height:1.2;color:var(--fg)}
.zf.zph .zc h2{font-size:20px;margin-top:8px}
.zc p.zb{margin-top:6px;font-size:13.5px;line-height:1.55}
.zf.zph .zc p.zb{font-size:14px}
.zc p.zfoot{margin-top:10px;font:500 10.5px "IBM Plex Mono",monospace;color:var(--fg-faint)}
.zc .zft{margin-top:14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.zc .zdm{display:flex;align-items:center;gap:6px}
.zc .zdm i{display:block;width:6px;height:6px;transform:rotate(45deg);background:var(--border-strong)}
.zc .zdm i.zp1{background:color-mix(in oklab,var(--accent) 45%,transparent)}
.zc .zdm i.zc1{width:8px;height:8px;background:var(--accent)}
.zc .zbt{display:flex;gap:8px}
.zc .zbk{height:32px;border-radius:8px;border:1px solid var(--border-strong);background:transparent;padding:0 12px;font-size:12.5px;color:var(--fg);font-family:inherit}
.zc .znx{height:32px;border-radius:8px;border:0;background:var(--fg);padding:0 14px;font-size:12.5px;font-weight:600;color:var(--bg);font-family:inherit}
.zf.zph .zc .zbk{height:44px;border-radius:10px;padding:0 16px;font-size:14px}
.zf.zph .zc .znx{height:44px;border-radius:10px;padding:0 20px;font-size:14px}
'''
ns['CSS'] = ns['CSS'] + CSS
X = '✕'

COPY = {
 'collectionTour': {
  'place': {'cards': 'Cards', 'sets': 'Sets', 'proxies': 'Proxies', 'history': 'History', 'wishlist': 'Wishlist', 'add': 'Add cards'},
  'steps': [
   ('cards', 'Everything you own', 'Search, filter and sort every card. The Quick row finds the ones in no deck, two-card combos and game changers.'),
   ('sets', 'How close you are to a set', 'Every set you hold cards in, newest first, with how much of its checklist you have.'),
   ('proxies', 'What you’re printing', 'Every card your decks mark as a proxy. A proxy fills its slot and uses none of your copies.'),
   ('history', 'Every change, and a way back', 'Every upload and edit from the last 90 days. A revert takes one back as of today.'),
   ('wishlist', 'Cards you’re after', 'Cards you want that no deck is asking for. Friends see it, their spares list it first, and you hear when one gets cheaper.'),
   ('add', 'New cards, as you get them', 'Search any card by name, or scan it with your camera, and set its printing, foil and how many. Nothing is saved until you press Save.'),
  ],
  'foot': 'Six stops · about a minute · ✕ skips the tour',
  'lastFoot': 'Take it again from About, under Collection.',
 },
 'tradeTour': {
  'place': 'Trades',
  'steps': [
   ('switch', 'Pick from both sides', 'Switch between Colin’s spares and yours, and add from each. Cards on your wishlist are listed first.'),
   ('box', 'One offer, both sides', 'What each of you gives sits here, with a total for each side.'),
   ('foot', 'Send it, then swap in person', 'Colin has 14 days to say yes, say no or counter. Once you agree, hand the cards over when you meet and mark it traded. Your collection stays as it is until you change it.'),
  ],
  'foot': 'Three stops · ✕ skips the tour',
 },
 'shared': {'back': 'Back', 'next': 'Next', 'finish': 'Finish', 'skip': 'Skip the tour', 'kicker': '{n} of {count} · {place}',
            'aboutPress': 'Take the tour →'},
}

def card(n, count, place, title, body, foot='', pos=''):
    dm = ''.join(f'<i class="{"zc1" if i == n else ("zp1" if i < n else "")}"></i>' for i in range(1, count + 1))
    back = '' if n == 1 else f'<button type="button" class="zbk">{COPY["shared"]["back"]}</button>'
    nxt = COPY['shared']['finish'] if n == count else COPY['shared']['next']
    return (f'<div class="zc" role="dialog" aria-label="{title}" style="{pos}"><div class="zhd"><span class="zk">{n} of {count} · {place}</span>'
            f'<button type="button" class="zx" aria-label="{COPY["shared"]["skip"]}">{X}</button></div>'
            f'<h2>{title}</h2><p class="zb">{body}</p>{f"<p class=zfoot>{foot}</p>" if foot else ""}'
            f'<div class="zft"><span class="zdm" role="img" aria-label="Step {n} of {count}">{dm}</span><span class="zbt">{back}<button type="button" class="znx">{nxt}</button></span></div></div>')

def frame(img, w, h, cut, card_html, phone=False, pad=5, r=14):
    x, y, cw, ch = cut
    x, y, cw, ch = x - pad, y - pad, cw + pad * 2, ch + pad * 2
    mid = f'm{abs(hash((img, x, y)))%100000}'
    scrim = (f'<svg class="zscrim" width="{w}" height="{h}" aria-hidden="true"><defs><mask id="{mid}"><rect width="{w}" height="{h}" fill="white"/>'
             f'<rect x="{x}" y="{y}" width="{cw}" height="{ch}" rx="{r}" fill="black"/></mask></defs>'
             f'<rect width="{w}" height="{h}" fill="rgba(6,5,8,.66)" mask="url(#{mid})"/></svg>')
    halo = f'<div class="zhalo" style="left:{x}px;top:{y}px;width:{cw}px;height:{ch}px;border-radius:{r}px"></div>'
    return (f'<div class="zf{" zph" if phone else ""}" style="width:{w}px;height:{h}px;{ns["TOK"]}"><img src="art/{img}" alt="" style="width:{w}px;height:{h}px;object-fit:cover;object-position:top">'
            f'{scrim}{halo}{card_html}</div>')

# ---------- Collection: the place strip's tabs ----------
CT = COPY['collectionTour']
TAB_D = {'cards': (86, 113, 58, 34), 'sets': (148, 113, 48, 34), 'proxies': (201, 113, 66, 34), 'history': (272, 113, 66, 34), 'wishlist': (342, 113, 72, 34), 'add': (1157, 57, 108, 37)}
TAB_P = {'cards': (8, 82, 62, 42), 'sets': (84, 82, 38, 42), 'proxies': (138, 82, 58, 42), 'history': (202, 82, 58, 42), 'wishlist': (265, 82, 64, 42), 'add': (334, 82, 48, 42)}
cdf, cpf = [], []
for i, (k, t, b) in enumerate(CT['steps']):
    n = i + 1
    foot = CT['foot'] if n == 1 else (CT['lastFoot'] if n == 6 else '')
    rx, ry, rw, rh = TAB_D[k]
    cdf.append(labelled(f'C{n} · DESKTOP · STOP {n} OF 6 · {CT["place"][k].upper()}',
                        frame('cd-full.webp', 1300, 950, TAB_D[k], card(n, 6, CT['place'][k], t, b, foot, f'left:{rx if rx + 340 <= 1284 else rx + rw - 340}px;top:{ry + rh + 23}px'))))
    cpf.append(labelled(f'C{n+6} · PHONE · STOP {n} OF 6',
                        frame('cp-full.webp', 390, 844, TAB_P[k], card(n, 6, CT['place'][k], t, b, foot, 'bottom:16px'), phone=True)))

# ---------- Trades: inside the sheet, the first time it opens ----------
TT = COPY['tradeTour']
CUT_D = {'switch': (350, 535, 268, 38), 'box': (350, 212, 600, 303), 'foot': (350, 472, 600, 43)}
CUT_P = {'switch': (16, 472, 358, 50), 'box': (16, 130, 358, 322), 'foot': (16, 410, 358, 42)}
POS_D = {'switch': 'left:350px;top:596px', 'box': 'left:610px;top:540px', 'foot': 'left:610px;top:540px'}
tdf, tpf = [], []
for i, (k, t, b) in enumerate(TT['steps']):
    n = i + 1
    foot = TT['foot'] if n == 1 else ''
    tdf.append(labelled(f'T{n} · DESKTOP · STOP {n} OF 3', frame('ts-desk.webp', 1300, 780, CUT_D[k], card(n, 3, TT['place'], t, b, foot, POS_D[k]), r=12)))
    tpf.append(labelled(f'T{n+3} · PHONE · STOP {n} OF 3', frame('ts-phone.webp', 390, 844, CUT_P[k], card(n, 3, TT['place'], t, b, foot, 'bottom:16px'), phone=True, r=12)))

GAP = 60
def row(*fs): return f'<div style="display:flex;gap:{GAP}px;align-items:flex-start;background:#0f0d0a">' + ''.join(fs) + '</div>'
BOARDS = {}
def add(name, title, w, h, body): BOARDS[name] = (title, w, h, body)
add('Collection.dc.html', 'Collection tour · desktop and phone, every stop', 1300 * 3 + GAP * 2, 1000 * 2 + 60 + 900,
    row(*cdf[:3]) + '<div style="height:60px;background:#0f0d0a"></div>' + row(*cdf[3:]) + '<div style="height:60px;background:#0f0d0a"></div>' + row(*cpf))
add('Trades.dc.html', 'Trade tour · inside the sheet, first time', 1300 * 2 + GAP, 830 * 2 + 60 + 900,
    row(*tdf[:2]) + '<div style="height:60px;background:#0f0d0a"></div>' + row(tdf[2]) + '<div style="height:60px;background:#0f0d0a"></div>' + row(*tpf))

calls = [
    ('No panels', 'All three panels are gone. Where help earns a place it’s the walkthrough the app already has, the first-run tour on Home: a 66% scrim, one cutout around the real control with its halo, and the tour card (kicker <code>N of M · Place</code>, ✕ to skip, diamonds, Back / Next / Finish). It shows once and never stays on screen.'),
    ('Collection: a tour of its tabs', 'Six stops: the tabs <b>Cards</b>, <b>Sets</b>, <b>Proxies</b>, <b>History</b>, <b>Wishlist</b>, each a title and one line saying what that tab is for, then <b>Add cards</b> (phone: <b>Add +</b>), how new cards get in. The card under Add cards right-aligns to it on desktop. No import or Sync (onboarding covers them). It opens on the first Collection visit with cards in, once the page settles (the tour’s +600ms). It’s spent on step 1 per account, whatever ends it. About’s Collection section gets <code>Take the tour →</code>, as Home’s tour does.'),
    ('Trades: three stops in the sheet', 'The first time the trade sheet opens (the draft), three stops: the spares switch, the trade box, then the line where Send offer sits. Then it’s spent, so nothing is on screen for the Spares tab after that.'),
    ('Games: nothing new', 'Dropped. The Games tab’s shipped empty state (<i>Three games is a pattern.</i>, the cost in seconds, Log your first game) already says what a log is for, and the log form names its marks and note.'),
    ('Placement', 'Desktop: the card sits 18px under the lit tab, left-aligned to it, as the shipped tour places a card under a slot. In the sheet it sits over the grid, inside the sheet. Phone: the card is docked 16px from the bottom, full width less 16px a side, with 44px presses.'),
]
qs = [('Q1', 'Who gets the Collection tour?', 'Decided (Hugh, 2:39 PM): every account once, on its next Collection visit with cards.'),
      ('Q2', 'Trades: who sees the sheet tour?', 'Decided (Hugh, 2:39 PM): every account once, the first time it opens the trade sheet after this ships.')]
copyrows = [('<b style="color:var(--fg)">collection-tour.ts</b>', '')]
for k, t, b in CT['steps']:
    copyrows.append((k, f'<b>{t}</b> · {b}'))
copyrows += [('foot (stop 1)', CT['foot']), ('foot (stop 6)', CT['lastFoot']), ('About press', COPY['shared']['aboutPress']), ('<b style="color:var(--fg)">trade-tour.ts</b>', '')]
for k, t, b in TT['steps']:
    copyrows.append((k, f'<b>{t}</b> · {b}'))
copyrows += [('foot (stop 1)', TT['foot']), ('shared', 'Back · Next · Finish · Skip the tour (tourCopy, as shipped)')]
main = ('<div class="mb" style="' + ns['TOK'] + '">'
        '<div style="display:flex;flex-direction:column;gap:10px"><span class="kk">The 99 · help · Collection, Friend trades · R4 · 2026-11-28</span>'
        '<h1>One-time walkthroughs, not panels</h1>'
        '<p class="lede">Collection gets a tour of its tabs, and the trade sheet gets three stops the first time it opens. Both use the walkthrough Home’s first-run tour already uses, drawn over the shipped screens. Games gets nothing new. '
        'Boards: <b>Collection</b> (C1–C6 desktop, C7–C12 phone), <b>Trades</b> (T1–T3 desktop, T4–T6 phone).</p></div>'
        '<div class="r2"><span class="kk">R4 · Hugh, 2:39 PM</span><span>Collection’s tour also lights Add cards (Add + on phone) as its last stop, and both tours show once to every account. Before that, R3 (2:29 PM): Collection’s panel missed: onboarding already covers import and Sync, so this is a one-time walkthrough of the tabs. Games’ three steps stretched one log across three, so it’s dropped. Trades was useful but shouldn’t sit on the page for good, so it’s a one-time walkthrough in the sheet.</span></div>'
        '<div class="calls">' + ''.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in calls) + '</div>'
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:36px;align-items:start">'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Decided</span><div class="qs">'
        + ''.join(f'<div><span class="qn">{n}</span><b>{t}</b><span>{d}</span></div>' for n, t, d in qs) + '</div>'
        '<span class="kk" style="margin-top:14px">Where the addenda go</span><table class="copyt">'
        '<tr><td>Collection</td><td>design_handoff_the99_collection/addendum-tour/</td></tr>'
        '<tr><td>Trades</td><td>design_handoff_the99_friend_trades/addendum-tour/</td></tr></table></div>'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Copy (for /copy-review)</span><table class="copyt">'
        + ''.join(f'<tr><td>{k}</td><td>{v}</td></tr>' for k, v in copyrows) + '</table></div>'
        '</div></div>')
add('Main.dc.html', 'Main · the calls, decisions and copy · R4', 1600, 1500, main)

order = ['Main.dc.html', 'Collection.dc.html', 'Trades.dc.html']
os.makedirs(P, exist_ok=True)
boards, y = {}, 0
for name in order:
    title, w, h, body = BOARDS[name]
    open(os.path.join(P, name), 'w').write(page(title, w, h, body))
    boards[name] = {'x': 0, 'y': y, 'w': w, 'h': h, 'title': title}
    y += h + 120
canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': '2026-11-28T22:00:00Z'}, 'title': 'Help panels: Games, Collection, Trades', 'launch': {'view': 'canvas'},
          'pages': [], 'boards': boards, 'order': order, 'notes': {}, 'designSystems': []}
json.dump(canvas, open(os.path.join(P, 'canvas.json'), 'w'), indent=1, ensure_ascii=False)
json.dump(COPY, open(os.path.join(ROOT, 'copy.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', order)
