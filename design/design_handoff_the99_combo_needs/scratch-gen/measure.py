import json,gzip,re,sys,collections,random
GE={"Each opponent loses the game","Each opponent loses the game at the beginning of their next upkeep","Each opponent with 20 or more life loses the game","Each opponent with an even life total loses the game","On each of your turns, you take an extra turn unless an opponent chooses to lose the game","Skip all your future turns, causing your opponents to eventually draw from an empty library and lose the game","Target opponent loses the game","Target opponent loses the game at the beginning of their next end step","Target opponent loses the game at the beginning of their next upkeep","Target player loses the game","Target player loses the game on each of your turns","Up to three target opponents lose the game","Win the game","Win the game at the beginning of your next upkeep"}
d=json.load(gzip.open(sys.argv[1]))
vs=d['variants']
print('variants',len(vs))
counted=[]
for v in vs:
    if v.get('status') not in (None,'OK','E'): pass
    uses=v['uses']; 
    if len(uses)!=2 or v.get('requires'): continue
    if len({u['card']['oracleId'] for u in uses})!=2: continue
    prod=[p['feature'] for p in v['produces']]
    if not any(re.match('(?i)infinite ',f['name']) or f['name'] in GE for f in prod): continue
    counted.append(v)
print('counted by app',len(counted))
cls=collections.Counter(); ex=collections.defaultdict(list)
for v in counted:
    prod=[p['feature'] for p in v['produces']]
    notable=bool((v.get('notablePrerequisites') or '').strip())
    stand=any(f.get('status')=='S' for f in prod)
    border=any(f.get('status') in ('S','C') for f in prod)
    extra=int(notable)+int(not border)
    # commander-zone pieces Spellbook counts as arguable; ignore here (deck has commander)
    k=('definite' if extra==0 else 'arguable(+1)' if extra==1 else 'needs 2 more')
    k2=k+(' standalone' if stand else ' contextual-only' if border else ' helper-only')
    cls[k]+=1; cls[k2]+=1
    ex[k].append(v)
for k,n in sorted(cls.items()): print(f'{n:6d} {k}')
def show(v):
    names=' + '.join(u['card']['name'] for u in v['uses'])
    return f"{names} | {[p['feature']['name'] for p in v['produces']][:3]} | NEEDS: {(v.get('notablePrerequisites') or '').strip()[:160]!r} | pop {v.get('popularity')} | tag {v.get('bracketTag')}"
for name in ['Village Bell-Ringer','Heroic Feast']:
    for v in counted:
        if any(name==u['card']['name'] for u in v['uses']): print('EX',show(v), [ (p['feature']['name'],p['feature'].get('status')) for p in v['produces']])
random.seed(1)
for k in ex:
    pop=sorted(ex[k],key=lambda v:-(v.get('popularity') or 0))[:15]
    print('\n== top popular',k); [print(' ',show(v)) for v in pop]
