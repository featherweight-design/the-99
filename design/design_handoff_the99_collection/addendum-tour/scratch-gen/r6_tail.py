# ---------- R5: Friends, a friend's page, a first deck (frames from compose.py: art/v-*.webp) ----------
COPY.pop('tradeTour', None)
COPY['friendsTour'] = {
 'place': 'Friends',
 'steps': [
  ('head', 'How friends see you', 'Your name and signature card go beside everything you share. Change either one here.'),
  ('add', 'Friends join by link', 'Send a friend link, or show its QR code at the table. Nobody can find you by name.'),
  ('requests', 'What’s waiting on you', 'When a friend asks for one of your spares or offers a trade, it lands here with its next step. An ask with no answer lapses after 14 days.'),
  ('friends', 'Your friends', 'Each friend opens to their decks, wishlist and spares. The chips count their spares you want and your spares they want.'),
  ('pods', 'The people you play with', 'A pod is a group of friends you play with. Tick one to share your spares with it, and open its Rule 0 check to compare everyone’s deck before a game.'),
 ],
 'foot': 'Five stops · ✕ skips the tour', 'lastFoot': 'See this tour again from About › Friends.',
}
COPY['friendPageTour'] = {
 'place': {'decks': 'Decks', 'wishlist': 'Wishlist', 'spares': 'Spares'},
 'steps': [
  ('decks', 'Colin’s decks', 'The decks Colin shares, newest first. Open one to see its whole list.'),
  ('wishlist', 'What Colin is after', 'The cards Colin wants. A mark shows the ones you can spare, so you can offer one.'),
  ('spares', 'What Colin can spare', 'Cards none of Colin’s decks need. Ask for one, or trade for it from both sides. Cards on your wishlist come first.'),
 ],
 'foot': 'Three stops · ✕ skips the tour', 'lastFoot': 'See this tour again from About › Friends.',
}
COPY['deckTour'] = {
 'place': {'next': 'Next step', 'mix': 'Recommended mix', 'deck': 'Your deck', 'analysis': 'Analysis', 'tuning': 'Tuning', 'games': 'Games'},
 'steps': [
  ('next', 'What it needs next', 'The next thing this deck needs, with a press that does it. It changes as the list fills in.'),
  ('mix', 'What a deck like this runs', 'Ramp, draw, removal, wipes and land against a common starting point. Press consider under a short one to find cards for it.'),
  ('deck', 'The list', 'Every card, by type or by role. Shopping holds what you still need to buy, and the bar at the bottom adds a card by name.'),
  ('analysis', 'What’s in it, and its bracket', 'Counts the game changers, mass land denial, extra turns, two-card combos and tutors, each opening to its cards, and shows the bracket that puts the deck in. Describe the deck here too: Suggested changes reads it.'),
  ('tuning', 'Tools to tune it', 'Consider and Mana Balance are free. Suggested changes and Proposed cuts cost 1–2 credits. The tab takes you through it step by step.'),
  ('games', 'How it plays', 'Log a game in seconds: who sat down, who won, what worked. Matchups and Suggested changes read them.'),
 ],
 'foot': 'Six stops · about a minute · ✕ skips the tour', 'lastFoot': 'See this tour again from About › Decks.',
}
GEOM = {
 'friendsTour': {
  'head': ('v-fd-0.webp', (100, 36, 310, 66), 'left:100px;top:125px', 'v-fp-0.webp', (12, 134, 366, 94)),
  'add': ('v-fd-0.webp', (1123, 36, 138, 44), 'left:921px;top:103px', 'v-fp-0.webp', (14, 244, 362, 50)),
  'requests': ('v-fd-0.webp', (102, 160, 666, 530), 'left:792px;top:160px', 'v-fp-290.webp', (10, 16, 370, 560)),
  'friends': ('v-fd-121.webp', (102, 605, 666, 284), 'left:792px;top:605px', 'v-fp-990.webp', (10, 98, 370, 376)),
  'pods': ('v-fd-0.webp', (812, 160, 448, 346), 'left:812px;top:529px', 'v-fp-1406.webp', (16, 100, 358, 348)),
 },
 'friendPageTour': {
  'decks': ('v-sd-0.webp', (96, 156, 72, 38), 'left:96px;top:217px', 'v-sp-0.webp', (8, 218, 118, 42)),
  'wishlist': ('v-sd-0.webp', (172, 156, 90, 38), 'left:172px;top:217px', 'v-sp-0.webp', (136, 218, 118, 42)),
  'spares': ('v-sd-0.webp', (266, 156, 84, 38), 'left:266px;top:217px', 'v-sp-0.webp', (264, 218, 118, 42)),
 },
 'deckTour': {
  'next': ('v-ad-0.webp', (89, 308, 1185, 132), 'left:89px;top:463px', 'v-ap-400.webp', (16, 95, 358, 207)),
  'mix': ('v-ad-150.webp', (92, 332, 1176, 214), 'left:92px;top:569px', 'v-ap-640.webp', (16, 88, 358, 232)),
  'deck': ('v-ad-300.webp', (84, 408, 104, 46), 'left:84px;top:477px', 'v-ap-900.webp', (8, 62, 94, 42)),
  'analysis': ('v-ad-300.webp', (190, 408, 70, 46), 'left:190px;top:477px', 'v-ap-900.webp', (104, 62, 90, 42)),
  'tuning': ('v-ad-300.webp', (266, 408, 60, 46), 'left:266px;top:477px', 'v-ap-900.webp', (196, 62, 96, 42)),
  'games': ('v-ad-300.webp', (332, 408, 60, 46), 'left:332px;top:477px', 'v-ap-900.webp', (294, 62, 88, 42)),
 },
}
PIC = {'requests': ('pic-requests.webp', 'Waiting on you, once a friend asks'), 'friends': ('pic-friends.webp', 'Your friends, once one joins'),
       'pods': ('pic-pods.webp', 'A pod, once you make one'), 'decks': ('pic-decks.webp', 'Decks, once Colin shares one'),
       'wishlist': ('pic-wishlist.webp', 'A wishlist, with the cards you can spare'), 'spares': ('pic-spares.webp', 'Spares, once Colin shares them')}
def card_pic(n, count, place, title, body, foot, pos, k, phone=False):
    html = card(n, count, place, title, body, foot, pos)
    if k not in PIC: return html
    src, cap = PIC[k]
    pic = (f'<div style="margin-top:12px;height:{128 if phone else 118}px;overflow:hidden;border-radius:9px;border:1px solid var(--border-strong)"><img src="art/{src}" alt="" style="display:block;width:100%;height:100%;object-fit:cover"></div>'
           f'<span style="display:block;margin-top:6px;font:500 10px IBM Plex Mono,monospace;color:var(--fg-faint)">{cap}</span>')
    i = html.index('</p>', html.index('class="zb"')) + 4
    return html[:i] + pic + html[i:]
NEW = {
 'friendsTour': {
  'head': ('v-fe-d.webp', (100, 36, 480, 64), 'left:100px;top:123px', 'v-fe-p-0.webp', (16, 138, 358, 105)),
  'add': ('v-fe-d.webp', (1123, 36, 138, 44), 'left:921px;top:103px', 'v-fe-p-0.webp', (16, 261, 358, 44)),
  'requests': ('v-fe-d.webp', (102, 160, 666, 198), 'left:792px;top:160px', 'v-fe-p-120.webp', (16, 207, 358, 198)),
  'friends': ('v-fe-d.webp', (102, 382, 666, 180), 'left:792px;top:382px', 'v-fe-p-440.webp', (16, 99, 358, 222)),
  'pods': ('v-fe-d.webp', (812, 160, 448, 166), 'left:812px;top:349px', 'v-fe-p-680.webp', (16, 105, 358, 166)),
 },
 'friendPageTour': {
  'decks': ('v-ge-d.webp', (98, 150, 62, 39), 'left:98px;top:212px', 'v-ge-p.webp', (30, 212, 86, 42)),
  'wishlist': ('v-ge-d.webp', (170, 150, 73, 39), 'left:170px;top:212px', 'v-ge-p.webp', (146, 212, 94, 42)),
  'spares': ('v-ge-d.webp', (253, 150, 66, 39), 'left:253px;top:212px', 'v-ge-p.webp', (272, 212, 86, 42)),
 },
}
def tour(key, letter, empty=False):
    T = COPY[key]; steps = T['steps']; N = len(steps); df, pf = [], []
    for i, (k, t, b) in enumerate(steps):
        n = i + 1
        foot = T['foot'] if n == 1 else (T['lastFoot'] if n == N else '')
        place = T['place'][k] if isinstance(T['place'], dict) else T['place']
        dimg, dcut, dpos, pimg, pcut = (NEW if empty else GEOM)[key][k]
        pk = k if empty else None
        df.append(labelled(f'{letter}{n} · DESKTOP · STOP {n} OF {N} · {place.upper()}', frame(dimg, 1300, 950, dcut, card_pic(n, N, place, t, b, foot, dpos, pk))))
        pf.append(labelled(f'{letter}{n + N} · PHONE · STOP {n} OF {N}', frame(pimg, 390, 844, pcut, card_pic(n, N, place, t, b, foot, 'bottom:16px', pk, True), phone=True)))
    return df, pf
GAP = 60
def row(*fs): return f'<div style="display:flex;gap:{GAP}px;align-items:flex-start;background:#0f0d0a">' + ''.join(fs) + '</div>'
SP = '<div style="height:60px;background:#0f0d0a"></div>'
BOARDS = {}
def add(name, title, w, h, body): BOARDS[name] = (title, w, h, body)
W3 = 1300 * 3 + GAP * 2
add('Collection.dc.html', 'Collection tour · desktop and phone, every stop (approved)', W3, 1000 * 2 + 60 + 900, row(*cdf[:3]) + SP + row(*cdf[3:]) + SP + row(*cpf))
fndf, fnpf = tour('friendsTour', 'N', True)
add('Friends-New.dc.html', 'Friends tour · a brand-new account (nothing yet)', W3, 1000 * 2 + 60 + 900, row(*fndf[:3]) + SP + row(*fndf[3:]) + SP + row(*fnpf))
fdf, fpf = tour('friendsTour', 'F')
add('Friends.dc.html', 'Friends tour · the same stops, once there are friends', W3, 1000 * 2 + 60 + 900, row(*fdf[:3]) + SP + row(*fdf[3:]) + SP + row(*fpf))
gndf, gnpf = tour('friendPageTour', 'Q', True)
add('Friend-New.dc.html', 'A friend’s page tour · a friend with nothing shared yet', W3, 1000 + 60 + 900, row(*gndf) + SP + row(*gnpf))
gdf, gpf = tour('friendPageTour', 'P')
add('Friend.dc.html', 'A friend’s page tour · the same stops, once they share', W3, 1000 + 60 + 900, row(*gdf) + SP + row(*gpf))
ddf, dpf = tour('deckTour', 'D')
add('Deck.dc.html', 'Deck tour · your first deck', W3, 1000 * 2 + 60 + 900, row(*ddf[:3]) + SP + row(*ddf[3:]) + SP + row(*dpf))

calls = [
    ('One pattern, four tours', 'Every tour is Home’s shipped first-run tour: a 66% scrim, one cutout around the real control with its halo, and the tour card (kicker <code>N of M · Place</code>, ✕ to skip, diamonds, Back / Next / Finish). Each shows once per account, on its own page, and never stays on screen. Desktop cards sit 18px under or 24px beside the lit control; phone cards dock 16px from the bottom and the page scrolls the target up.'),
    ('Collection (approved R4)', 'Six stops: Cards, Sets, Proxies, History, Wishlist, then Add cards (Add + on phone). First Collection visit with cards in.'),
    ('Friends', 'Five stops: how friends see you (name and signature card), Add a friend, the requests box (Waiting on you, Your requests, Trades), the friends list and its chips, then Pods (sharing spares, Rule 0 check). It opens on the first Friends visit, friends or not.'),
    ('A brand-new account', 'The tours run on the page as it is. A lit section that is still empty (no requests, no friends, no pods; a friend with no decks, wishlist or spares) is lit anyway, and its card carries a picture of that section once it fills, captioned as Home’s tour captions its pictures (<i>Commanders, once your cards are in</i>). The copy reads true either way, so one set of strings serves both. Boards <b>Friends-New</b> and <b>Friend-New</b>; the full boards show the same stops without pictures.'),
    ('A friend’s page', 'Three stops on the strip: Decks, Wishlist, Spares. Spares carries what the trade tour said (ask, or trade from both sides). The first time any friend’s page opens. If the per-friend share box from <i>Share spares with a single friend</i> is approved, Spares’ line follows it.'),
    ('A deck (your first)', 'Six stops: the next-step box, Recommended mix, then the tabs Your deck, Analysis, Tuning, Games. It opens the first time a deck of the reader’s own opens, which for a new account is the deck they just built. Tuning’s stop points at the tab’s own How to tune a deck panel rather than repeating it.'),
    ('Trade sheet: dropped', 'No tour inside the trade sheet (Hugh, 3:21 PM). The friend’s page tour’s Spares stop says how a trade works.'),
]
tours = [('The 99 (Home)', '6 to 8', 'First run, on Home', 'Account menu’s <code>Take the tour</code> (as now), and About’s head press'),
         ('Collection', '6', 'First Collection visit with cards', 'About › Collection: <code>Take the tour →</code>'),
         ('Friends', '5', 'First Friends visit', 'About › Friends: <code>Take the tour →</code>'),
         ('A friend’s page', '3', 'First friend’s page opened', 'About › Friends: <code>Tour a friend’s page →</code>, on the first friend in the list'),
         ('A deck', '6', 'First own deck opened', 'About › Your deck: <code>Take the tour →</code>, on the latest deck')]
ttext = ('The account menu’s <code>Take the tour</code> stays as it is: it runs the app-wide tour on Home. Each page tour is taken again from that page’s <b>?</b>, which already opens its About page: '
         'that page’s head gets <code>Take the tour →</code>, drawn as About’s own head press is. So the menu keeps one row, and each tour lives beside the page it explains.')
qs = [('Q1', 'Who gets the deck tour?', 'Approved as recommended (Hugh, 4:16 PM): every account once, the next time it opens a deck of its own. For a new account that is the first deck it builds.'),
      ('Q2', 'Take the tour', 'Approved as recommended (Hugh, 4:16 PM): the menu row stays Home’s tour; page tours are retaken from each page’s ? (About).')]
copyrows = []
for key, fname in (('friendsTour', 'friends-tour.ts'), ('friendPageTour', 'friend-page-tour.ts'), ('deckTour', 'deck-tour.ts')):
    copyrows.append((f'<b style="color:var(--fg)">{fname}</b>', ''))
    for k, t, b in COPY[key]['steps']: copyrows.append((k, f'<b>{t}</b> · {b}'))
    copyrows += [('foot (stop 1)', COPY[key]['foot']), ('foot (last)', COPY[key]['lastFoot'])]
copyrows += [('About press', 'Take the tour → · Tour a friend’s page →'), ('shared', 'Back · Next · Finish · Skip the tour (tourCopy, as shipped). Colin = the friend’s ThirdPartyName.')]
main = ('<div class="mb" style="' + ns['TOK'] + '">'
        '<div style="display:flex;flex-direction:column;gap:10px"><span class="kk">The 99 · help · walkthroughs · R6 · 2026-11-28</span>'
        '<h1>One-time walkthroughs</h1>'
        '<p class="lede">Four page tours, all Home’s first-run tour drawn over the current screens. Boards: <b>Collection</b> (approved), <b>Friends-New</b> (N1–N10) and <b>Friends</b> (F1–F10), <b>Friend-New</b> (Q1–Q6) and <b>Friend</b> (P1–P6), <b>Deck</b> (D1–D12). Desktop first, then phone.</p></div>'
        '<div class="r2"><span class="kk">R6 · Hugh, 3:50 PM</span><span>Collection’s desktop cards are back on screen (a placement bug from R4). Friends and a friend’s page are drawn for a brand-new account, with pictures standing in for empty sections. Analysis’ stop now covers the whole tab. The last stop reads <i>See this tour again from About › …</i>. Before that, R5 (3:21 and 3:32 PM): No tour in the trade sheet; an overview of Friends and a friend’s page instead. A deck tour when a reader builds their first deck. And how Take the tour works now that there are several.</span></div>'
        '<div class="calls">' + ''.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in calls) + '</div>'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Take the tour, with several tours</span><p class="lede" style="font-size:14.5px;max-width:1300px">' + ttext + '</p>'
        '<table class="copyt"><tr><td><b>Tour</b></td><td><b>Stops</b></td><td><b>Opens on its own</b></td><td><b>Taken again from</b></td></tr>'
        + ''.join(f'<tr><td>{a}</td><td>{b}</td><td>{c}</td><td>{d}</td></tr>' for a, b, c, d in tours) + '</table></div>'
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:36px;align-items:start">'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Decided</span><div class="qs">'
        + ''.join(f'<div><span class="qn">{n}</span><b>{t}</b><span>{d}</span></div>' for n, t, d in qs) + '</div>'
        '<span class="kk" style="margin-top:14px">Where the addenda go</span><table class="copyt">'
        '<tr><td>Collection</td><td>design_handoff_the99_collection/addendum-tour/</td></tr>'
        '<tr><td>Friends, friend’s page</td><td>design_handoff_the99_social_r3/addendum-tour/</td></tr>'
        '<tr><td>Deck</td><td>design_handoff_the99_deck_details_refresh/addendum-tour/</td></tr>'
        '<tr><td>About presses</td><td>each addendum’s README, About section</td></tr></table></div>'
        '<div style="display:flex;flex-direction:column;gap:12px"><span class="kk">Copy (for /copy-review)</span><table class="copyt">'
        + ''.join(f'<tr><td>{k}</td><td>{v}</td></tr>' for k, v in copyrows) + '</table></div>'
        '</div></div>')
add('Main.dc.html', 'Main · the calls, questions and copy · R6', 1600, 2420, main)

order = ['Main.dc.html', 'Collection.dc.html', 'Friends-New.dc.html', 'Friends.dc.html', 'Friend-New.dc.html', 'Friend.dc.html', 'Deck.dc.html']
os.makedirs(P, exist_ok=True)
boards, y = {}, 0
for name in order:
    title, w, h, body = BOARDS[name]
    open(os.path.join(P, name), 'w').write(page(title, w, h, body))
    boards[name] = {'x': 0, 'y': y, 'w': w, 'h': h, 'title': title}
    y += h + 120
canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': '2026-11-28T22:00:00Z'}, 'title': 'Help walkthroughs: Collection, Friends, Deck', 'launch': {'view': 'canvas'},
          'pages': [], 'boards': boards, 'order': order, 'notes': {}, 'designSystems': []}
json.dump(canvas, open(os.path.join(P, 'canvas.json'), 'w'), indent=1, ensure_ascii=False)
json.dump(COPY, open(os.path.join(ROOT, 'copy.json'), 'w'), indent=1, ensure_ascii=False)
print('wrote', order)
