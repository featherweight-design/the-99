# Builds each tour stop's viewport (2x webp) from the shipped/approved renders: the page scrolled, with its fixed
# rail, tab bar and add bar kept in place. Usage: python3 compose.py <root>
import sys, os
from PIL import Image
R = sys.argv[1]; S = f'{R}/src'; A = f'{R}/project/art'
BG = (26, 23, 17)
def im(f): return Image.open(f'{S}/{f}').convert('RGB')

# Friends, desktop: L1 plus the Pods column (right of the 1160 container, 448 wide).
fd = im('L1-desk.webp'); fd.paste(im('pods-d.png'), (812*2, 160*2))
# Friends, phone: L1 down to its friends card, then Pods.
l1p = im('L1-phone.webp'); pp = im('pods-p.png')
fp = Image.new('RGB', (780, (1490 + 16 + pp.height//2 + 520)*2), BG)
fp.paste(l1p.crop((0, 0, 780, 1490*2)), (0, 0)); fp.paste(pp, (16*2, 1506*2))
TAB_P = l1p.crop((0, l1p.height - 70*2, 780, l1p.height))
PAGES = {
 'fd': (fd, 'desk', None), 'fp': (fp, 'phone', TAB_P),
 'sd': (im('S0-desk.webp'), 'desk', None), 'sp': (im('S0-phone.webp'), 'phone', None),
 'ad': (im('A-desk.jpg'), 'desk', 'addbar'), 'ap': (im('A-phone.jpg'), 'phone', None),
}
def view(key, scroll):
    pg, kind, fixed = PAGES[key]
    if kind == 'desk':
        vw, vh = 1300*2, 950*2
        v = Image.new('RGB', (vw, vh), BG); v.paste(pg.crop((0, scroll*2, vw, min(pg.height, scroll*2 + vh))), (0, 0))
        rail = pg.crop((0, 0, 62*2, pg.height))
        v.paste(rail.crop((0, 0, 124, vh - 90*2)), (0, 0)); v.paste(rail.crop((0, rail.height - 90*2, 124, rail.height)), (0, vh - 90*2))
        if fixed == 'addbar':
            v.paste(pg.crop((62*2, pg.height - 58*2, vw, pg.height)), (62*2, vh - 58*2))
    else:
        vw, vh = 390*2, 844*2
        v = Image.new('RGB', (vw, vh), BG); v.paste(pg.crop((0, scroll*2, vw, min(pg.height, scroll*2 + vh))), (0, 0))
        strip = fixed if fixed is not None else pg.crop((0, pg.height - (135 if key == 'ap' else 70)*2, vw, pg.height))
        v.paste(strip, (0, vh - strip.height))
    return v
STOPS = {  # name: (page, scroll)
 'fd-0': ('fd', 0), 'fd-121': ('fd', 121), 'fp-0': ('fp', 0), 'fp-290': ('fp', 290), 'fp-990': ('fp', 990), 'fp-1406': ('fp', 1406),
 'sd-0': ('sd', 0), 'sp-0': ('sp', 0),
 'ad-0': ('ad', 0), 'ad-150': ('ad', 150), 'ad-300': ('ad', 300), 'ap-400': ('ap', 400), 'ap-640': ('ap', 640), 'ap-900': ('ap', 900),
}
for n, (k, s) in STOPS.items():
    view(k, s).save(f'{A}/v-{n}.webp', quality=86)
print('ok', len(STOPS))

# R6: brand-new states (empties.py + render_empties.js) and the tour pictures.
import shutil
for n in ('fe-d', 'ge-d', 'ge-p'):
    im(f'{n}.png').save(f'{A}/v-{n}.webp', quality=86)
fe = im('fe-p.png'); page_ = Image.new('RGB', (780, fe.height + 1400), BG); page_.paste(fe, (0, 0)); tab = im('ph-tab.png')
for sc in (0, 120, 440, 680):
    v = page_.crop((0, sc*2, 780, sc*2 + 1688)); v.paste(tab, (0, 1688 - tab.height)); v.save(f'{A}/v-fe-p-{sc}.webp', quality=86)
for n in ('requests', 'friends', 'pods', 'decks', 'wishlist', 'spares'):
    im(f'pic-{n}.webp').save(f'{A}/pic-{n}.webp', quality=86)
print('r6 ok')
