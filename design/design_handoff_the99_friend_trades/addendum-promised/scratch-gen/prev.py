import sys,re,os
d=sys.argv[1]
for f in os.listdir(d):
    if not f.endswith('.dc.html'): continue
    s=open(os.path.join(d,f)).read()
    body=s.split('<x-dc>')[1].split('</x-dc>')[0]
    body=body.replace('<helmet>','').replace('</helmet>','')
    open(os.path.join(d,f.replace('.dc.html','.prev.html')),'w').write('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">'+body+'</body></html>')
