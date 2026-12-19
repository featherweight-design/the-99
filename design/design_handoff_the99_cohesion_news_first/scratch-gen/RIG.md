# Render rig (shipped components SSR'd with shipped CSS)
Your tree: /home/user/work-<name> = copy of the-99 main 86d3a404 (src, public, node_modules). git: commit "base" = main.
- Fixture/frame file: dz/r-<name>.tsx. Import `app` from "./rig". app(id, "desk"|"phone", path, () => <Jsx/>, { vh, bare, theme }).
  Non-bare wraps the frame in the shipped app shell (NavRail/TabBar/MobileHeader). bare:true for pages without the shell (landing, emails-as-html, sheets alone).
- Next stubs: dz/clerk.tsx, dz/nav.ts (next/navigation), dz/headers.ts via tsconfig.render.json paths. Add stubs there if a module needs one (e.g. a server action file imported by a client component: stub via a path alias in tsconfig.render.json, or pass props that avoid calling it; renderToString never calls actions).
- Render BEFORE (main):  git stash -q (if you have src edits); export DATABASE_URL=postgres://x:y@localhost/z; PFX=b node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/r-<name>.tsx [idFilter]; git stash pop -q
- Render AFTER (your src edits): PFX=a ... same command without stash.
- Then: node dz/css.mjs (ALWAYS after src edits; compiles Tailwind over src) && node dz/shoot.cjs [idFilter]  -> out/shots/<a|b>-<id>.png at 2x (390 phone / 1300 desk viewport, height = vh).
- Look at shots with the Read tool. Card art: route images to https://cards.example/art/<file>.jpg and put files in out/art/ (copy crops from /home/user/the-99/design/*/art/ e.g. find /home/user/the-99/design -name 'crop-*.jpg'). NEVER leave a broken image in a frame.
- Client components render their initial state only (no effects). Drive states via props / initial state props.
