import json,gzip,re,sys,collections
GE_RE=re.compile(r'(?i)^(infinite |win the game|.*loses? the game|each opponent .*loses)')
d=json.load(gzip.open(sys.argv[1]));vs=d['variants']
c=collections.Counter(); per=collections.Counter(); nlines=collections.Counter()
for v in vs:
    u=v['uses']
    if len(u)!=2 or v.get('requires') or len({x['card']['oracleId'] for x in u})!=2: continue
    if not any(GE_RE.match(p['feature']['name']) for p in v['produces']): continue
    n=(v.get('notablePrerequisites') or '').strip()
    if not n: continue
    names=[x['card']['name'] for x in u]
    lines=[l.strip() for l in n.split('\n') if l.strip()]
    nlines[len(lines)]+=1
    kinds=set()
    for l in lines:
        s=l
        for nm in names:
            for part in nm.split(' // '):
                s=s.replace(part,'X').replace(part.split(',')[0],'X')
        s=re.sub(r'\{[^}]+\}','{M}',s); s=re.sub(r'\b\d+\b','N',s)
        s=re.sub(r'(\{M\})+','{M}',s)
        k=('summoning sickness' if 'summoning sickness' in s else
           'tap to produce' if 'tap to produce' in s else
           'way to gain life' if re.search('way to gain life',s,re.I) else
           'way to give lifelink' if re.search('lifelink',s,re.I) else
           'a way to ...' if re.search(r'have a way to|you have a way',s,re.I) else
           'X attached/paired/counters (setup of the 2 pieces)' if re.search(r'^X (is |on |has |with |attached|paired)|attached to X|paired with X|counters? on X',s) else
           'you control another/additional/at least' if re.search(r'You control (an? additional|another|at least|a |an |N)',s,re.I) else
           'opponent state' if re.search('opponent',s,re.I) else
           'life total' if re.search('life',s,re.I) else
           'cards in hand/graveyard/library' if re.search('hand|graveyard|library',s,re.I) else
           'mana available' if re.search('mana',s,re.I) else 'other')
        c[k]+=1; kinds.add(k)
        if k=='other': c['ex:'+s[:90]]+=1
    per[frozenset(kinds)]+=1
print('lines per combo',nlines)
for k,n in c.most_common(45): print(n,k)
print('\ncombos whose ONLY needs are summoning-sickness / setup-of-pieces:', sum(n for k,n in per.items() if k<= {'summoning sickness','X attached/paired/counters (setup of the 2 pieces)'}))
