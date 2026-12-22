import postcss from "/home/user/the-99/.worktrees/copy-editor-modals/node_modules/.pnpm/postcss@8.5.32/node_modules/postcss/lib/postcss.mjs"; import tw from "@tailwindcss/postcss"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const W = "/home/user/the-99/.worktrees/copy-editor-modals", G = "/home/user/rig";
const extra = process.argv[2] ? readFileSync(process.argv[2], "utf8") : "";
let src = readFileSync(W + "/src/app/globals.css", "utf8").replace('@import "./release-fx.css";', '@import "' + W + '/src/app/release-fx.css";').replace('@import "./bracket-marks.css";', '@import "' + W + '/src/app/bracket-marks.css";').replace(/@source not "[^"]+";/, "").replace('@import "tailwindcss";', '@import "tailwindcss" source(none);\n@source "' + (process.env.SRC ?? W + "/src") + '";\n@source "' + G + '/' + (process.env.ENTRY ?? 'entry-d.tsx') + '";') + extra;
mkdirSync(G + "/css", { recursive: true }); writeFileSync(G + "/css/in.css", src);
const r = await postcss([tw({ base: G })]).process(src, { from: G + "/css/in.css" });
writeFileSync(G + "/out/" + (process.env.OUT ?? "app.css"), r.css); console.log(r.css.length);
