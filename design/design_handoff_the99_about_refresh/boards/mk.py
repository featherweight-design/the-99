# About refresh R1: pinned crops from rig shots. python3 mk.py <shotsdir> <artdir>
import sys, json, os
from PIL import Image, ImageDraw, ImageFont
S, OUT = sys.argv[1], sys.argv[2]
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 26) if os.path.exists("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") else ImageFont.load_default()
# key: (source, crop css (x0,y0,x1,y1) or None, [(n, x, y)] css)
F = {
 "play-game-390": ("game-390", None, [(1,100,140),(2,218,205),(3,150,365),(4,218,538),(5,218,598),(6,290,700)]),
 "play-who-390": ("who-390", (0,100,390,844), [(1,22,318),(2,22,262),(3,22,580)]),
 "play-over-390": ("over-390", None, [(1,22,296),(2,22,645),(3,22,733)]),
 "play-game-1300": ("game-1300", None, []),
 "play-who-1300": ("who-1300", None, []),
 "play-over-1300": ("over-1300", None, []),
 "home-390": ("home-390", (0,0,390,450), [(1,26,232)]),
 "home-1300": ("home-1300", (0,0,1300,400), [(1,100,100)]),
 "coll-390": ("coll-390", (0,0,390,700), [(1,362,78),(2,368,192),(3,240,246),(4,196,568)]),
 "collmenu-390": ("collmenu-390", None, [(2,200,742)]),
 "coll-1300": ("coll-1300", (0,0,1300,500), [(1,1262,50),(2,975,50),(3,335,210)]),
 "fr-wl-390": ("fr-wl-390", (0,0,390,640), [(1,362,140),(2,364,290)]),
 "fr-trade-390": ("fr-trade-390", (0,0,390,560), [(3,24,148)]),
 "fr-wl-1300": ("fr-wl-1300", None, []),
 "fr-trade-1300": ("fr-trade-1300", None, []),
 "ix-390": ("ix-390", None, []),
 "ix-1300": ("ix-1300", None, []),
}
sizes = {}
for k, (src, crop, pins) in F.items():
    im = Image.open(f"{S}/base-{src}.png").convert("RGB")
    d = ImageDraw.Draw(im)
    for n, x, y in pins:
        X, Y, r = x*2, y*2, 22
        d.ellipse((X-r-3, Y-r-3, X+r+3, Y+r+3), fill="#14110E")
        d.ellipse((X-r, Y-r, X+r, Y+r), fill="#E8A25C")
        d.text((X, Y), str(n), font=FONT, fill="#14110E", anchor="mm")
    if crop: im = im.crop(tuple(c*2 for c in crop))
    im.save(f"{OUT}/a1-{k}.webp", quality=86); sizes["a1-"+k] = [im.width//2, im.height//2]
json.dump(sizes, open(f"{OUT}/sizes.json", "w"), indent=0); print(sizes)
