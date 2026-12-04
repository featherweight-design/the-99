# Render recipe
Scratch copy of main 781da6f: src, public, package.json (minus @fwd-stack devDeps), lockfile, tsconfig;
`pnpm install --ignore-scripts --no-frozen-lockfile`; dz/ = clerk.tsx, nav.ts, css.mjs, page.mjs (collection refresh's
scratch-gen), shoot.cjs, r-uc.tsx (fixtures + frames), both.sh. git init, commit "base", apply proposal.diff uncommitted
(leave upload-reading.tsx untracked, or `git stash` in both.sh fails). `bash dz/both.sh [filter]` = AFTER (a-) from the
working tree, BEFORE (b-) from base, then css and shots (2x). Boards: shots -> art/*.jpg (q84) + sizes.json, `python3 gen.py`.
