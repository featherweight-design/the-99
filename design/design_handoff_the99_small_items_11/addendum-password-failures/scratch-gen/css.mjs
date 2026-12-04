import postcss from "postcss"; import tw from "@tailwindcss/postcss"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const T = process.env.TREE ?? "prop", G = "/home/user/work", W = G + "/" + T + "-src";
let src = readFileSync(W + "/app/globals.css", "utf8").replace(/@import "\.\/([^"]+)";/g, (m, f) => `@import "${W}/app/${f}";`).replace(/@source[^;]*;\n?/g, "").replace('@import "tailwindcss";', '@import "tailwindcss" source(none);\n@source "' + W + '";');
mkdirSync(G + "/css", { recursive: true }); writeFileSync(G + "/css/in.css", src);
const r = await postcss([tw({ base: G })]).process(src, { from: G + "/css/in.css" });
writeFileSync(G + "/out/" + T + ".css", r.css); console.log(r.css.length);
