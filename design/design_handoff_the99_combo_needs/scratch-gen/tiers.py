import json,gzip,re,sys,collections
GE_RE=re.compile(r'(?i)^(infinite |win the game|.*loses? the game|each opponent .*loses)')
d=json.load(gzip.open(sys.argv[1]));vs=d['variants']
t=collections.Counter(); ex=collections.defaultdict(list)
def kind(l,names):
    s=l
    for nm in names:
        for part in nm.split(' // '): s=s.replace(part,'X').replace(part.split(',')[0],'X')
    if 'summoning sickness' in s or re.search(r"didn't enter this turn",s): return 'trivial'
    if re.search(r'^X (is |on |has |with |attached|paired)|attached to X|paired with X|counters? on X|^X and X',s): return 'trivial'
    if re.search(r'(creatures|nonland permanents|permanents|artifacts|lands) you control can tap to produce|tap to produce',s,re.I): return 'mana'
    if re.search(r'lifelink',s,re.I): return 'lifelink'
    if re.search(r'way to gain life',s,re.I): return 'gainlife'
    return 'other'
for v in vs:
    u=v['uses']
    if len(u)!=2 or v.get('requires') or len({x['card']['oracleId'] for x in u})!=2: continue
    if not any(GE_RE.match(p['feature']['name']) for p in v['produces']): continue
    names=[x['card']['name'] for x in u]
    st={p['feature'].get('status') for p in v['produces']}
    if not st & {'S','C'}: k='A outcome needs a payoff (Spellbook helper-only)'
    else:
        lines=[l.strip() for l in (v.get('notablePrerequisites') or '').split('\n') if l.strip()]
        ks={kind(l,names) for l in lines}-{'trivial'}
        if not ks: k='B sure two-card (no needs, or needs only about the two pieces)'
        elif ks<= {'mana','lifelink','gainlife'}: k='C needs a deck-checkable thing: '+'+'.join(sorted(ks))
        else: k='D needs something else'
    t[k]+=1; ex[k].append(v)
for k,n in sorted(t.items()): print(n,k)
for k in sorted(ex):
  print('\n==',k)
  for v in sorted(ex[k],key=lambda v:-(v.get('popularity') or 0))[:6]:
    print('  ',' + '.join(x['card']['name'] for x in v['uses']),'|',(v.get('notablePrerequisites') or '').strip().replace('\n',' / ')[:110])
