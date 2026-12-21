import json,sys;sys.path.insert(0,'/home/user/gen3')
from marks import svg
from marks4 import N
ids="4cf4598eacc443394ba5c179dc136ebe c93dc5f11a7da8db9ad91b734bc5198b ab3b43571bc6c0a42831b82253ed52c3 7dc476b5deed9f40db3605a15979b610 b9ecfd136bd656eab9bec175be504773 6413661fd3fe64c43304e2bdc9dfc843 9bd16f874a18b7337e65ccb40422c8da 329eeaea818d2f5637daf83713560fbe 162b4bc7009ccfb4cfb236e7afe13940 d10a6bfc394922a906044273bd5ce26e d205b2151b95e10d86e3a234c34e7776 00d8301b935e06fc2a90bafe3ea45077 f358226d4d02eefd03556622a53d66dc 831ed990d230a6c0cc4d020dd7b6b91c 456e992ba63ce5b2a385d89c81a9d38b fa1ec7b4d99152f111a8ed5513db3670 479bf6b0546a73643beb70e5dc9d362a 4d8780da1f21049a7ad26f4fe209950c ad81a9c0597e55ee635c430aad7c71d4 e91299c2686a1d4c748ff96c54c316f5 6024be8eb0f006ca10f6f9df4c558548 d32c9ae83f4fa89b8dba0ccda59062a1 773cd78f8e0fa6c247f92155e903fc54 65327cefdaf811306b6e45039c0ba494 a001525ee811a36c3c7517d937a350d2".split()
files=json.load(open('/tmp/e4files.json')); S=json.load(open('/tmp/e4sizes.json'))
Bm={f['name'][:-5]:'/_blob/'+i for f,i in zip(files,ids)}
Bm.update({'e4-combos-390':'/_blob/04df1a24b0ab93e0a9ebb2ad03307eae','e4-combos-1300':'/_blob/b6d893f0b6450dcb93f9d72aef27314b','e4-sets-390':'/_blob/8f27fa57e54764b70e8eb39e00e06753','e4-sets-1300':'/_blob/1b8b830cb51575e06fc4b2ebcf1a8ea0'})
json.dump(Bm,open('/mnt/project-files/empty-states/scratch-gen/blobs-r4.json','w'))
LOW='--bg:#14110E;--surface:#1E1A15;--elevated:#29241F;--border-strong:#3A3229;--fg-faint:#948B78;--accent:#CF8745'
NEON='--bg:#0E0F14;--surface:#16181F;--elevated:#20222A;--border-strong:#262A35;--fg-faint:#84899B;--accent:#FF4D9A'
H2="font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0;margin:0"
def fig(k,w,cap):
    iw,ih=S[k];h=round(ih*w/iw)
    return f'<figure style="margin:0;display:flex;flex-direction:column;gap:8px;flex:none"><figcaption style="font:600 11.5px \'IBM Plex Mono\',monospace;letter-spacing:.04em;color:#959AAD">{cap}</figcaption><img src="{Bm[k]}" alt="{cap}" width="{w}" height="{h}" style="display:block;width:{w}px;height:{h}px;border:1px solid #262A35;border-radius:10px"></figure>'
def row(t,c,figs): return f'<section style="display:flex;gap:28px;align-items:flex-start;border-top:1px solid #262A35;padding-top:24px"><div style="width:260px;flex:none;display:flex;flex-direction:column;gap:8px"><h2 style="{H2}">{t}</h2><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA">{c}</p></div><div style="display:flex;gap:24px;align-items:flex-start">{"".join(figs)}</div></section>'
std=lambda k:[fig(f'e4-{k}-390',390,'R4 · 390'),fig(f'e4-{k}-1300',650,'R4 · 1300')]
def cell(i,t,d,b): return f'''<div style="width:400px;flex:none;display:flex;flex-direction:column;gap:10px"><div style="display:flex;gap:14px;align-items:center;justify-content:center;background:var(--surface);border:1px solid var(--border-strong);border-radius:10px;padding:18px 12px;{LOW}">{svg(b,100)}{svg(b,64)}<div style="padding:8px;border-radius:8px;background:var(--surface);{NEON}">{svg(b,64)}</div></div><div style="font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{chr(65+i)}. {t}</div><div style="font-size:13px;line-height:1.55;color:#B1B6C7">{d}</div></div>'''
def opt(t,c,k): return f'<section style="display:flex;gap:28px;align-items:flex-start;border-top:1px solid #262A35;padding-top:24px"><div style="width:260px;flex:none;display:flex;flex-direction:column;gap:8px"><h2 style="{H2}">{t}</h2><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA">{c}</p></div><div style="display:flex;gap:28px">{"".join(cell(i,*o) for i,o in enumerate(N[k]))}</div></section>'
body=''.join([
 row('4A. Combos: accent loop','Collection › Combos. The loop all in accent with a piece at each end; shadow dropped.',std('combos')),
 row('9A. Sets: accent gem','Collection › Sets. The same gem shows on a set we haven’t indexed and an unknown set code.',std('sets')),
 row('1B. Shopping: receipt','Deck › Shopping tab.',[fig('e4-u-390',390,'R4 · 390'),fig('e4-u-1300',650,'R4 · 1300')]),
 row('1B. Shopping: receipt','Cart page.',std('cart')),
 row('2A. Past runs: hourglass','Tuning history.',std('tuning')),
 row('2A. Past runs: hourglass','Precon upgrade history.',std('upgrade')),
 row('2A. Past runs: hourglass','Help me choose history, page and desktop side column.',std('hmcView')+[fig('e4-hmcColumn-1300',390,'R4 · COLUMN 1300')]),
 row('3A. Matchups: crossed swords','Game matchups.',std('matchups')),
 row('5A. Uploads: box and arrow','Collection › History.',std('history')),
 row('6A. Friends: talk bubbles','Friends list.',std('friends')),
 row('6A. Friends: talk bubbles','Pods.',std('pods')),
 row('7A. Lore: open book','Lore before the first post.',std('lore')),
 row('8A. Shelves: bookshelf','A shelf with no decks.',std('shelf')),
 row('8A. Shelves: bookshelf','Unfiled.',std('unfiled')),
])
doc=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Picks in place, R4</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;display=swap" rel="stylesheet">
<style>body{{margin:0}}</style>
</helmet>
<div style="width:1900px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px"><h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif">Picks in place, R4</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1400px">All nine picks built into the app and rendered from the R4 branch (main plus this work). Friend’s Decks and Wishlist keep the Wishlist’s ghost cards; Decks and set filtered-to-nothing states take the diamond rule.</p></div>
{body}
</div>
</x-dc>
</body>
</html>'''
open('/mnt/project-files/empty-states/canvas/project/PicksR4.dc.html','w').write(doc)
