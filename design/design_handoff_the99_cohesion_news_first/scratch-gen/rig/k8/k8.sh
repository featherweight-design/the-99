#!/bin/bash
# usage: dz/k8.sh [filter]  -> renders b (stashed) and a, shoots both
cd /home/user/work-k8; export DATABASE_URL=postgres://x:y@localhost/z
git stash -q && PFX=b node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/r-k8.tsx $1 2>&1 | grep -v "^$" | tail -3; node dz/css.mjs >/dev/null 2>&1; git stash pop -q
node dz/shoot.cjs b-$1 | tail -1
PFX=a node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/r-k8.tsx $1 2>&1 | tail -3; node dz/css.mjs >/dev/null 2>&1
node dz/shoot.cjs a-$1 | tail -1
git diff --stat | tail -1
