import { build } from "esbuild";
const r = (p) => new URL(p, import.meta.url).pathname;
const res = await build({ entryPoints: [r("./play-entry.tsx")], bundle: true, write: false, metafile: true, format: "iife", jsx: "automatic", logLevel: "silent", external: ["fs","stream","zlib","node:*","http","https","net","tls","crypto","os","path","url","util","events","buffer","child_process","async_hooks","worker_threads","perf_hooks","dns","assert","querystring","string_decoder","tty","module","vm","process"],
  alias: { "next/link": r("./stub/link.tsx"), "next/navigation": r("./stub/nav.ts"), "@clerk/nextjs": r("./clerk-stub.tsx") },
  plugins: [{ name: "stub", setup(b) { b.onResolve({ filter: /result-actions$/ }, () => ({ path: r("./stub/result.ts") })); } }] });
const m = res.metafile.inputs; const parents = {};
for (const [k, v] of Object.entries(m)) for (const i of v.imports) (parents[i.path] ??= []).push(k);
let t = Object.keys(m).find((k) => k.includes("gzip-size")); const chain = [];
while (t && chain.length < 15) { chain.push(t); t = (parents[t] ?? [])[0]; }
console.log(chain.join("\n <- "));
const roots = Object.keys(m).filter((k) => !k.startsWith("node_modules/next") && m[k].imports.some((i) => i.path.startsWith("node_modules/next/")));
for (const k of roots) console.log(k, m[k].imports.filter((i) => i.path.startsWith("node_modules/next/")).map((i) => i.path).join(","));
