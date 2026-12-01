# Collection refresh R1 (2026-11-30): how the frames were made
Scratch copy of main 2758827 at /home/user/work (ephemeral): src, public, package.json (minus @fwd-stack devDeps), lockfile,
tsconfig; `pnpm install --ignore-scripts --no-frozen-lockfile`; node_modules/postcss -> .pnpm/postcss@8.5.32 symlink.
dz/ = clerk.tsx, nav.ts, css.mjs, page.mjs, shoot.cjs (from deck_details_refresh/scratch-gen/r5), r-cr.tsx (fixtures + frames),
both.sh, cmp.py; tsconfig.render.json at the root. git init with commit "base" = main; proposal.diff applied uncommitted.
Render: `bash dz/both.sh [filter]` = AFTER (PFX=a, working tree) then `git stash` BEFORE (PFX=b) then `git stash pop`, css, shoot.
RUN css.mjs AFTER every source edit (new Tailwind classes). Shots out/shots/{a,b}-<id>.png (2x).
Boards: copy shots to canvas/project/art/*.jpg (q84) + sizes.json, `python3 gen.py` writes P1-*/P2-*.dc.html; Main.dc.html hand-written. P2 frames: E N O X (notices), K KX (credits), T TC (Rule 0), D (deck import).
Canvas (Design type): https://claude.ai/artifact/9udKJYyBq6TnvNiH9qaNHs ; publish with root = folder holding project/.
Fixture art: shoot.cjs routes https://cards.example/art/* to out/art/ (copied from design/*/art/crop-*.jpg; saved in scratch-gen/art/). Never ship a frame with a broken image.
