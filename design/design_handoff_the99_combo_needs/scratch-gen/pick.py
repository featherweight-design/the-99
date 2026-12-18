import json,gzip,sys
d=json.load(gzip.open(sys.argv[1]));vs=d['variants']
want=[{"Gilraen, Dúnedain Protector","Village Bell-Ringer"},{"Archangel of Thune","Walking Ballista"},{"Exquisite Blood","Sanguine Bond"},{"Bloodchief Ascension","Mindcrank"}]
out=[]
for v in vs:
    names={u['card']['name'] for u in v['uses']}
    if len(v['uses'])==2 and not v.get('requires') and names in want:
        want.remove(names)
        out.append({"variantId":v['id'],"cards":[{"oracleId":u['card']['oracleId'],"name":u['card']['name']} for u in v['uses']],"produces":[p['feature']['name'] for p in v['produces']],"bracketTag":v['bracketTag'],"manaNeeded":v.get('manaNeeded') or None,"manaValueNeeded":v.get('manaValueNeeded'),"steps":v.get('description'),"notablePrerequisites":(v.get('notablePrerequisites') or None)})
json.dump(out,open(sys.argv[2],'w'),indent=1,ensure_ascii=False)
for o in out: print(o['cards'][0]['name'],'|',o['notablePrerequisites'],'|',o['manaNeeded'],o['manaValueNeeded'],'|',o['produces'])
