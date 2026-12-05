# How the D9 frames were made (2026-12-05)
Canvas https://claude.ai/artifact/MsiWiE78qnFJxb2vEyZArn (slug a90b8b66-b4bf-435d-ab53-9b5f37a92ceb), boards Main, Phone, Desktop.
Scratch /home/user/work (ephemeral). npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright. prop = git worktree of main 4d8b6fa with credits-modal.tsx at src/components/credits/.
out/fonts = src/app/fonts/*.woff2 (no card art in this modal).
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
    PIL: png -> art/cm-<id>.webp q86; phone *-390 shots cropped to the sheet top - 24px (sizes.json = css px); upload_asset; urls in blobs.json
    python3 gen.py canvas ../canvas/project ; publish_files patch   |  python3 gen.py repo <handoff dir>
entry.tsx: FIX.kind base-where / base-what render the shipped sheets; prop renders CreditsModal (layout defaults to "b", the approved row; FIX.layout a|b|c|stack) with FIX.state held|out|locked|nodeck|expiring, FIX.tip, FIX.foot.
