import json, os, sys
from PIL import Image, ImageChops
S="out/shots"; A="/mnt/project-files/decks-stats-page/art"; os.makedirs(A, exist_ok=True)
sizes={}
def trim(im):
    bg=Image.new(im.mode, im.size, im.getpixel((im.width-2, im.height-2)))
    # find last row differing from bg (ignore the left 140px rail on desktop)
    diff=ImageChops.difference(im.convert("RGB"), bg.convert("RGB")).convert("L").point(lambda v:255 if v>12 else 0)
    box=diff.getbbox()
    return im.crop((0,0,im.width,min(im.height, box[3]+48))) if box else im
for f in sorted(os.listdir(S)):
    if not f.endswith(".png"): continue
    k=f[:-4]; im=Image.open(f"{S}/{f}").convert("RGB")
    if not k.startswith(("base-m","prop-m")) and "phone" not in k: pass
    pass
    im.save(f"{A}/{k}.webp", quality=86); sizes[k]=[im.width//2, im.height//2]
json.dump(sizes, open(f"{A}/sizes.json","w"), indent=1); print(sizes)
