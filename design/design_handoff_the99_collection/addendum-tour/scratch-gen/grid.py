import sys
from PIL import Image, ImageDraw
src, out, scale, step = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4])  # scale = image px per css px
a = Image.open(src).convert('RGB'); d = ImageDraw.Draw(a)
W, H = a.size
for c in range(0, int(W/scale)+1, step):
    x = int(c*scale); d.line([(x,0),(x,H)], fill=(0,255,255) if c%(step*5)==0 else (0,120,140), width=1); d.text((x+2,2), str(c), fill=(0,255,255))
for c in range(0, int(H/scale)+1, step):
    y = int(c*scale); d.line([(0,y),(W,y)], fill=(255,0,255) if c%(step*5)==0 else (120,0,120), width=1); d.text((2,y+2), str(c), fill=(255,0,255))
a.save(out)
