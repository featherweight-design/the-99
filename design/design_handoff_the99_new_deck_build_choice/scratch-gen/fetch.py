import json, sys, time, urllib.request, urllib.parse, re
names=[l.strip() for l in open(sys.argv[1]) if l.strip()]
out={}
H={"User-Agent":"design-rig/1.0","Accept":"application/json"}
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=30).read()
for n in names:
    d=json.loads(get("https://api.scryfall.com/cards/named?exact="+urllib.parse.quote(n)))
    iu=d.get("image_uris") or d["card_faces"][0]["image_uris"]
    s=re.sub(r"[^a-z0-9]+","-",n.lower()).strip("-")
    open(f"{sys.argv[2]}/c-{s}.jpg","wb").write(get(iu["normal"]))
    open(f"{sys.argv[2]}/a-{s}.jpg","wb").write(get(iu["art_crop"]))
    out[n]={"type":d.get("type_line"),"mana":d.get("mana_cost",""),"usd":(d.get("prices") or {}).get("usd"),"text":d.get("oracle_text") or d["card_faces"][0].get("oracle_text"),"ci":d.get("color_identity")}
    time.sleep(0.15)
json.dump(out,open(sys.argv[3],"w"),indent=1)
print(len(out))
