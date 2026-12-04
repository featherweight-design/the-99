set -e
export DATABASE_URL=postgres://x:y@localhost/z
PFX=a node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/r-uc.tsx $1
git stash -q
PFX=b node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/r-uc.tsx $1 || true
git stash pop -q
node dz/css.mjs >/dev/null
node dz/shoot.cjs $1
