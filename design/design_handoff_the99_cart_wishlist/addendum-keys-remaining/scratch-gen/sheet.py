import sys
from PIL import Image
out=sys.argv[1]; names=sys.argv[2:]
ims=[Image.open(f'/home/user/work/out/shots/{n}.png') for n in names]
s=0.5
ims=[i.resize((int(i.width*s),int(i.height*s))) for i in ims]
W=sum(i.width for i in ims)+10*len(ims); H=max(i.height for i in ims)
sh=Image.new('RGB',(W,H),(255,0,255)); x=0
for i in ims: sh.paste(i,(x,0)); x+=i.width+10
sh.save(out)
