from PIL import Image
import json
O='/mnt/project-files/foil-part-film/art/'
S='out/shots/base-'
sizes={}
def crop(src,box,name,scale=1):
    im=Image.open(S+src+'.png'); b=tuple(int(v*2) for v in box); c=im.crop(b)
    if scale!=2: c=c.resize((int(c.width*scale/2),int(c.height*scale/2)),Image.LANCZOS)
    c.save(O+name+'.webp',quality=88); sizes[name]=[c.width,c.height]
for r,t in [('sole','today'),('held','prop')]:
    crop(f'grid-390-{r}',(0,438,390,1385),f'pf-grid390-{t}',2)
    crop(f'grid-1300-{r}',(0,360,1300,1290),f'pf-grid1300-{t}',2)
    crop(f'grid-1300-{r}',(655,375,1065,712),f'pf-close-{t}',2)
    crop(f'rows-1300-{r}',(30,510,720,930),f'pf-rows1300-{t}',2)
json.dump(sizes,open(O+'sizes.json','w'),indent=1); print(sizes)
