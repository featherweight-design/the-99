import json,urllib.request,urllib.parse,time
H={"User-Agent":"card-mock/1.0","Accept":"application/json"}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=30).read()
C=json.load(open("cards.json"))
names=[c["name"] for s in("yours","theirs") for c in C[s]]
for s in("yours","theirs"):
  for c in C[s]:
    n=c["name"].split(" // ")[0]; time.sleep(.12)
    x=json.loads(get("https://api.scryfall.com/cards/named?exact="+urllib.parse.quote(n)))
    c["print"]=dict(setCode=x["set"],setName=x["set_name"],number=x["collector_number"],finish="nonfoil"); c["cents"]=round(float(x["prices"]["usd"] or .15)*100)
    open(f"out/c/{c['oracleId']}.jpg","wb").write(get((x.get("image_uris") or x["card_faces"][0]["image_uris"])["normal"]))
P=lambda k,s,sn,n,f,c,**o:dict(key=k,setCode=s,setName=sn,number=n,finish=f,imageUri=f"/c/itb-{s}{n}.jpg",cents=c,**o)
C["itb"]=[P("roe7","roe","Rise of the Eldrazi","7","nonfoil",1085),P("roe7f","roe","Rise of the Eldrazi","7","foil",7248),P("cmm805","cmm","Commander Masters","805","nonfoil",2005,deck="Gishath")]
r=json.loads(get("https://api.scryfall.com/cards/search?unique=prints&order=released&q="+urllib.parse.quote('!"Swords to Plowshares" game:paper -is:oversized -is:digital usd>0')))["data"]
C["stp"]=[]
for x in r[:9]:
  k=x["set"]+x["collector_number"]; open(f"out/c/stp-{k}.jpg","wb").write(get(x["image_uris"]["normal"])); time.sleep(.1)
  C["stp"].append(dict(key=k,setCode=x["set"],setName=x["set_name"],number=x["collector_number"],finish=x["finishes"][0],imageUri=f"/c/stp-{k}.jpg",cents=round(float(x["prices"]["usd"] or x["prices"]["usd_foil"] or .5)*100),finishes=x["finishes"]))
json.dump(C,open("cards.json","w"))
print([(c["name"],c["print"]["setCode"],c["print"]["number"],c["cents"]) for s in("yours","theirs") for c in C[s]]); print([(p["setName"],p["number"],p["finishes"]) for p in C["stp"]])
