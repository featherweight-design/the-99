import postcss from "./w/node_modules/.pnpm/postcss@8.5.32/node_modules/postcss/lib/postcss.mjs"; import tw from "./w/node_modules/.pnpm/@tailwindcss+postcss@4.3.3/node_modules/@tailwindcss/postcss/dist/index.mjs"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const W = "/home/user/work/w", G = "/home/user/work";
const extra = process.argv[2] ? readFileSync(process.argv[2], "utf8") : "";
let src = readFileSync(W + "/src/app/globals.css", "utf8").replace(/@import "\.\/([\w-]+\.css)"/g, '@import "' + W + '/src/app/$1"').replace(/@source not "[^"]+";/, "").replace('@import "tailwindcss";', '@import "tailwindcss" source(none);\n@source "' + (process.env.SRC ?? W + "/src") + '";\n@source "' + G + '/entry.tsx";') + extra;
mkdirSync(G + "/css", { recursive: true }); writeFileSync(G + "/css/in.css", src);
const r = await postcss([tw({ base: G })]).process(src, { from: G + "/css/in.css" });
writeFileSync(G + "/out/" + (process.env.OUT ?? "app.css"), r.css); console.log(r.css.length);
