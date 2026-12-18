import json,sys,urllib.request,urllib.parse,time,os
names=sys.argv[2:]; out={}
for n in names:
    u='https://api.scryfall.com/cards/named?exact='+urllib.parse.quote(n)
    r=urllib.request.Request(u,headers={'User-Agent':'design-rig/1.0','Accept':'application/json'})
    c=json.load(urllib.request.urlopen(r)); time.sleep(0.12)
    img=(c.get('image_uris') or c['card_faces'][0]['image_uris'])['normal']
    slug=c['oracle_id'][:8]; p=f'{sys.argv[1]}/{slug}.jpg'
    if not os.path.exists(p):
        urllib.request.urlretrieve(img,p) if False else open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(img,headers={'User-Agent':'design-rig/1.0'})).read())
    out[n]={'oracleId':c['oracle_id'],'name':c['name'],'img':f'/art/{slug}.jpg','type':c['type_line'],'ci':c['color_identity']}
    print(n,c['oracle_id'],c['color_identity'])
json.dump(out,open(sys.argv[1]+'/../cards.json','w'),indent=1,ensure_ascii=False)
