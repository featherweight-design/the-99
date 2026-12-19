import json,sys,time,urllib.request,urllib.parse,re
names=sys.argv[1:]
out={}
for n in names:
    u="https://api.scryfall.com/cards/named?exact="+urllib.parse.quote(n)
    req=urllib.request.Request(u,headers={"User-Agent":"design-rig/1.0","Accept":"application/json"})
    d=json.load(urllib.request.urlopen(req))
    slug=re.sub(r'[^a-z0-9]+','-',n.lower()).strip('-')
    iu=d.get('image_uris') or d['card_faces'][0]['image_uris']
    for kind,key in (("c","normal"),("a","art_crop")):
        r=urllib.request.Request(iu[key],headers={"User-Agent":"design-rig/1.0"})
        open(f"/home/user/work/out/art/{kind}-{slug}.jpg","wb").write(urllib.request.urlopen(r).read())
    out[n]={k:d.get(k) for k in ("oracle_id","name","mana_cost","type_line","oracle_text","flavor_text","artist","set","collector_number","rarity","color_identity","released_at","id")}
    time.sleep(0.15)
json.dump(out,open("/home/user/work/fx/sf.json","w"),indent=1)
print(len(out))
