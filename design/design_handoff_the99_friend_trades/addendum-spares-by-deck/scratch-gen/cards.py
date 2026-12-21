import json,urllib.request,time
N="""Bake into a Pie|Bellowing Aegisaur|Big Score|Bitter Triumph|Dubious Delicacy|Earthshaker Dreadmaw|Ripjaw Raptor|Regisaur Alpha|Thrashing Brontodon|Gilded Goose|Trail of Crumbs|Savvy Hunter|Night's Whisper|Swiftfoot Boots|Blackblade Reforged|Puresteel Paladin|Sram, Senior Edificer|Wayfarer's Bauble|Goblin Matron|Faithless Looting|Arcane Signet|Beast Within""".split("|")
r=urllib.request.Request("https://api.scryfall.com/cards/collection",json.dumps({"identifiers":[{"name":n} for n in N]}).encode(),{"Content-Type":"application/json","User-Agent":"mock-render/1.0","Accept":"application/json"})
d=json.load(urllib.request.urlopen(r)); print(d["not_found"])
out=[]
for c in d["data"]:
    q=urllib.request.Request(c["image_uris"]["normal"],headers={"User-Agent":"mock-render/1.0"}); open(f"/home/user/work/out/art/s-{len(out)}.jpg","wb").write(urllib.request.urlopen(q).read())
    out.append({"name":c["name"],"type":c["type_line"],"ci":c["color_identity"]})
json.dump(out,open("/home/user/work/cards.json","w")); print(len(out))
