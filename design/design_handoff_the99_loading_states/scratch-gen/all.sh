#!/bin/bash
# usage: dz/all.sh TAG  (renders lb, mo, sp into out/shots/TAG)
cd "$(dirname "$0")/.."
for f in lb mo sp; do DATABASE_URL=postgres://x:y@localhost/z node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/$f.tsx 2>&1 | grep -i "fail\|error" | head -3; cp dz/frames.json dz/frames-$f.json; done
python3 -c "
import json; a=[]
for f in ['lb','mo','sp']: a+=json.load(open(f'dz/frames-{f}.json'))
json.dump(a,open('dz/frames.json','w'))"
node dz/css.mjs >/dev/null && TAG=$1 node dz/shoot.cjs 2>&1 | tail -1 && MOTION=1 TAG=$1 node dz/shoot.cjs SM 2>&1 | tail -1
