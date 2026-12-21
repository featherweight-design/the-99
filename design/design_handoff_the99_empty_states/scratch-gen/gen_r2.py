import json,html
B=json.load(open('/tmp/e2blobs.json')); S=json.load(open('/tmp/e2sizes.json'))
OUT='/mnt/project-files/empty-states/canvas/project/'
def fig(key,w,cap):
    iw,ih=S[key]; h=round(ih*w/iw)
    return f'<figure style="margin:0;display:flex;flex-direction:column;gap:8px;flex:none"><figcaption style="font:600 11.5px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD">{cap}</figcaption><img src="{B[key]}" alt="{html.escape(cap)}" width="{w}" height="{h}" style="display:block;width:{w}px;height:{h}px;border:1px solid #262A35;border-radius:10px"></figure>'
def row(title,calls,figs):
    return f'<section style="display:flex;gap:28px;align-items:flex-start;border-top:1px solid #262A35;padding-top:24px"><div style="width:300px;flex:none;display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font:600 18px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{title}</h2><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA">{calls}</p></div><div style="display:flex;gap:24px;align-items:flex-start">{"".join(figs)}</div></section>'
def std(k): return [fig(f'e2-base-{k}-390',390,'TODAY · 390'),fig(f'e2-prop-{k}-390',390,'R2 · 390'),fig(f'e2-prop-{k}-1300',650,'R2 · 1300')]
def note(t,b): return f'<section style="display:flex;gap:28px;border-top:1px solid #262A35;padding-top:24px"><div style="width:300px;flex:none"><h2 style="margin:0;font:600 18px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{t}</h2></div><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA;max-width:1100px">{b}</p></section>'
def board(name,title,intro,body,w=1900):
    doc=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">
<style>body{{margin:0}}</style>
</helmet>
<div style="width:{w}px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px"><h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif;color:#E6E8F0">{title}</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1400px">{intro}</p></div>
{body}
</div>
</x-dc>
</body>
</html>'''
    open(OUT+name,'w').write(doc)
RUNS='New <b>runs mark</b>: two run slips built like the Notes slips, the front one accent with a clock. Sits left of the words in the dashed box, 64 on phones and 80 from tablet up.'
board('DecksR2.dc.html','Decks and play, R2','Rendered from main (Today) and from the R2 branch. Every mark is drawn in theme tokens, so it follows the reader’s theme. Words are unchanged unless named.',''.join([
 row('Cart, no deck missing a card','The approved <b>Shopping mark</b> above the heading, 64 on phones and 100 from tablet up.',std('cart')),
 row('Proxies, nothing to print','The <b>99 fan</b> Games already draws, above the heading.',std('proxies')),
 row('Proxies, no decks yet','Same 99 fan.',std('proxiesNoDecks')),
 row('Tuning history, no runs',RUNS,std('tuning')),
 row('Precon upgrade history, no runs','Same runs mark.',std('upgrade')),
 row('Help me choose history, no runs','Same runs mark, on the page.',std('hmcView')),
 row('Help me choose, desktop side column','Same runs mark at 64.',[fig('e2-base-hmcColumn-1300',650,'TODAY · 1300'),fig('e2-prop-hmcColumn-1300',650,'R2 · 1300')]),
 row('Game matchups, no games','New <b>matchups mark</b>: you (accent) across a dashed line from two opponents.',std('matchups')),
 row('Decks › Stats, Last played with no games','A small 99 fan beside the line; the box keeps its height on desktop.',std('recency')),
 row('Shelf with no decks','The Wishlist’s <b>ghost cards</b> above the words.',std('shelf')),
 row('Unfiled, every deck on a shelf','Same ghost cards.',std('unfiled')),
 note('Decks, filtered to nothing','Gains the <b>diamond rule</b> every other filtered state draws (Commanders, Collection). One line, not rendered here: the Decks page is too heavy to stage outside the app.'),
]))
board('CollectionR2.dc.html','Collection, R2','Same render recipe.',''.join([
 row('Combos, none in your cards','New <b>combo pair mark</b>: two cards with an accent ∞ badge. The muted line becomes the dashed box the other panels use.',std('combos')),
 row('History, no uploads','New <b>upload mark</b>: a card and an accent page with an up arrow. ZeroState gains an optional mark (default stays the diamond rule).',std('history')),
 row('Sets, none yet','The <b>card fan</b> Collection already draws.',std('sets')),
 note('Set page states','The same card fan on a set we haven’t indexed and on an unknown set code; the diamond rule on the three filtered-to-nothing states. Not rendered: same marks as above.'),
]))
board('FriendsR2.dc.html','Friends and lore, R2','Same render recipe.',''.join([
 row('Friends, none yet','New <b>people mark</b>: two people and a dashed accent seat with a plus.',std('friends')),
 row('Pods, none yet','Same people mark.',std('pods')),
 row('Friend’s Decks, none shared','The ghost cards, now on phones too.',std('friendDecks')),
 row('Friend’s Wishlist, empty','Its ghost cards showed only from tablet up; now on phones too.',std('friendWishlist')),
 row('Lore, nothing yet','New <b>lore mark</b>: a card and an accent card with a dashed art window and a quote mark.',std('lore')),
]))
