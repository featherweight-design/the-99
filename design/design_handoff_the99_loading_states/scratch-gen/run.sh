#!/bin/bash
# usage: run.sh <tsx> <TAG> [filter]
cd "$(dirname "$0")/.." && DATABASE_URL=postgres://x:y@localhost/z node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/$1 $3 2>&1 | grep -v "^\s*at " | grep -v "^$" | head -30 && node dz/css.mjs >/dev/null && TAG=$2 node dz/shoot.cjs $3 2>&1 | tail -20
