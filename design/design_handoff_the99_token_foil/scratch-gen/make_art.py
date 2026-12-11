# crops shots -> art/tf-<id>.webp + sizes.json (css px)
import json
from PIL import Image
S="out/shots/"
C={}
def crop(src,key,box=None):
    im=Image.open(S+src+".png")
    if box: im=im.crop(tuple(int(v*2) for v in box))
    im.save(f"art/tf-{key}.webp","WEBP",quality=86); C[f"tf-{key}"]=[im.width//2,im.height//2]
for w in (390,1300):
    ph=w<1000
    for k in ["det-none","det-all","det-part","sheet","ask","split","allfoil","reopen","one","onelit","nofoil","remove","saved"]:
        crop(f"prop-{k}-{w}",f"{k}-{w}", None if ph else ((200,100,1100,900) if k.startswith("det") or k=="saved" else (800,0,1300,900)))
    crop(f"prop-grid-{w}",f"grid-{w}",(0,245,390,1000) if ph else (0,281,1300,770))
    crop(f"prop-rows-{w}",f"rows-{w}",(0,245,390,760) if ph else (0,281,1300,620))
    crop(f"base-grid-{w}",f"base-grid-{w}",(0,245,390,1000) if ph else (0,281,1300,770))
for k in ["none","all","part"]: crop(f"prop-det-{k}-art-390",f"det-{k}-art-390",(0,0,390,800))
json.dump(C,open("art/sizes.json","w"),indent=0)
print(len(C))
