# How the frames were made (2026-12-04)
Scratch /home/user/work (ephemeral): `npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild`, symlink /opt/node-tools/node_modules/playwright into node_modules.
`cp -r the-99/src prop-src && (cd prop-src && patch -p? < proposal.diff)` (diff is `diff -ru the-99/src prop-src`). Symlink out/fonts -> prop-src/app/fonts. stubs/ replace next/*, Clerk, Sentry, PostHog.
    node build.mjs && node out/render-prop.cjs && node css.mjs
    node shot.mjs prop <id>:<key>@p|d[:kb|:crop|:focus] ...   # keys in render.tsx; ids listed in blobs.json
    webp at q86 -> out/webp/pf-<id>.webp ; sizes.json = px/2
    python3 gen.py canvas <canvas>/project ; python3 gen.py repo <handoff dir>   # blobs.json maps ids to canvas uploads
