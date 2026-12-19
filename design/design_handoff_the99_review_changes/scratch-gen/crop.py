import json,sys
from PIL import Image, ImageChops
shots='out/shots/'; out='/mnt/project-files/review-changes/art/'
def trim(im, pad=40):
    bg=im.getpixel((im.size[0]-5, im.size[1]-5 if im.size[0]>1000 else im.size[1]-260))
    w,h=im.size; x0=200 if w>1000 else 0
    px=im.convert('RGB').load(); last=0
    for y in range(h-1,0,-4):
        row=[px[x,y] for x in range(x0,w,9)]
        if any(sum(abs(a-b) for a,b in zip(p,bg))>30 for p in row): last=y; break
    return im.crop((0,0,w,min(h,last+pad)))
J={}
def save(name, src, box=None, trimit=True):
    im=Image.open(shots+src+'.png').convert('RGB')
    if box: im=im.crop(box)
    elif trimit: im=trim(im)
    im.save(out+'r1-'+name+'.webp',quality=86); J['r1-'+name]=[im.size[0]//2, im.size[1]//2]
spec=json.loads(sys.argv[1])
for n,s,b in spec: save(n,s,tuple(b) if b else None)
try: old=json.load(open(out+'sizes.json'))
except: old={}
old.update(J); json.dump(old,open(out+'sizes.json','w'))
print(J)
