import sys;sys.path.insert(0,'/home/user/gen3')
from marks import M,svg
LOW='--bg:#14110E;--surface:#1E1A15;--elevated:#29241F;--border-strong:#3A3229;--fg-faint:#948B78;--accent:#CF8745'
NEON='--bg:#0E0F14;--surface:#16181F;--elevated:#20222A;--border-strong:#262A35;--fg-faint:#84899B;--accent:#FF4D9A'
ROWS=[('shopping','Shopping','Deck › Shopping and the Cart page. R2 drew a card with a price tag.'),
('runs','Past runs','Tuning, Precon upgrade and Help me choose history. R2 drew two run slips with a clock.'),
('matchups','Matchups','Game matchups with no games. R2 drew you across a line from two opponents.'),
('combos','Combos','Collection › Combos. R2 drew two cards with an ∞ badge.'),
('upload','Uploads','Collection › History. R2 drew a card and a page with an up arrow.'),
('people','Friends and pods','Friends list and Pods. R2 drew two people and an open seat.'),
('lore','Lore','Lore before the first post. R2 drew a card and a quote card.'),
('shelves','Shelves','A shelf with no decks, and Unfiled. R2 used the Wishlist’s ghost cards.'),
('sets','Sets','Collection › Sets, the set page’s not-indexed and unknown states. R2 used Collection’s card fan.')]
def cell(i,t,d,b):
    return f'''<div style="width:400px;flex:none;display:flex;flex-direction:column;gap:10px">
<div style="display:flex;gap:14px;align-items:center;justify-content:center;background:var(--surface);border:1px solid var(--border-strong);border-radius:10px;padding:18px 12px;{LOW}">{svg(b,100)}{svg(b,64)}<div style="padding:8px;border-radius:8px;background:var(--surface);{NEON}">{svg(b,64)}</div></div>
<div style="font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{chr(65+i)}. {t}</div><div style="font-size:13px;line-height:1.55;color:#B1B6C7">{d}</div></div>'''
rows=''.join(f'''<section style="display:flex;gap:28px;align-items:flex-start;border-top:1px solid #262A35;padding-top:24px"><div style="width:260px;flex:none;display:flex;flex-direction:column;gap:8px"><h2 style="margin:0;font:600 18px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{n}. {title}</h2><p style="margin:0;font-size:13.5px;line-height:1.6;color:#C9CDDA">{where}</p></div><div style="display:flex;gap:28px">{''.join(cell(i,*o) for i,o in enumerate(M[k]))}</div></section>''' for n,(k,title,where) in enumerate(ROWS,1))
doc=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Mark options</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500;600&amp;family=Chakra+Petch:wght@600;700&amp;family=Cinzel:wght@700&amp;display=swap" rel="stylesheet">
<style>body{{margin:0}}</style>
</helmet>
<div style="width:1680px;box-sizing:border-box;padding:48px 56px 64px;background:#0A0B0F;font-family:'IBM Plex Sans',sans-serif;color:#E6E8F0;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px"><h1 style="margin:0;font:700 30px 'Chakra Petch',sans-serif">Mark options, R3</h1><p style="margin:0;font-size:15px;line-height:1.6;color:#B1B6C7;max-width:1400px">Three ideas for every empty-state graphic except the 99 fan, none built on a card. Same family as the Notes mark: raised outlined back piece, accent front piece, faint rules for text. Each shows at 100 (desktop) and 64 (phone) on the Low Sun theme, then 64 on Neon Rain to show it follows the theme. Pick one per row and I’ll render the picks in place.</p><p style="margin:0;font-size:14px;line-height:1.6;color:#C9CDDA;max-width:1400px">Friend’s Decks and friend’s Wishlist keep the Wishlist’s ghost cards, the friend-page pattern; they can take the Shelves pick instead if you’d rather.</p></div>
{rows}
</div>
</x-dc>
</body>
</html>'''
open('/mnt/project-files/empty-states/canvas/project/Options.dc.html','w').write(doc)
