from PIL import Image
import json
O="/home/user/canvas/project/art/"
def save(im,name,w=None):
    if w: im=im.resize((w,int(im.size[1]*w/im.size[0])),Image.LANCZOS)
    im.convert("RGB").save(O+name,quality=84); return list(im.size)
sizes={}
for t in ["base","prop"]:
    for n in ["AN","AE","AL","AW","AF","OL"]:
        d=Image.open(f"{t}/{n}-desk.png"); sizes[f"{t[0]}-{n}-desk.jpg"]=save(d.crop((144,1130,2600,3700)),f"{t[0]}-{n}-desk.jpg",1228)
        p=Image.open(f"{t}/{n}-phone.png"); sizes[f"{t[0]}-{n}-phone.jpg"]=save(p.crop((0,1470,780,1470+4300)),f"{t[0]}-{n}-phone.jpg",780)
    for n in ["ML","MS","MF","SI","SB","SM","SF","SL"]:
        for dv in ["desk","phone"]:
            im=Image.open(f"{t}/{n}-{dv}.png"); sizes[f"{t[0]}-{n}-{dv}.jpg"]=save(im,f"{t[0]}-{n}-{dv}.jpg",1300 if dv=="desk" else 780)
    for n in ["SB","SM"]:
        im=Image.open(f"{t}/{n}-desk.png").crop((1490,1150,1830,1330)); sizes[f"{t[0]}-{n}-zoom.jpg"]=save(im,f"{t[0]}-{n}-zoom.jpg",680)
json.dump(sizes,open("/home/user/canvas/sizes.json","w"))
