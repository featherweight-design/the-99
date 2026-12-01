import { build } from "esbuild";
const r = (p) => new URL(p, import.meta.url).pathname;
await build({ entryPoints: [r("./sheet-entry.tsx")], bundle: true, outfile: "out/sheet.js", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error",
  alias: { "next/link": r("./stub/link.tsx"), "next/navigation": r("./stub/nav.ts"), "@clerk/nextjs": r("./clerk-stub.tsx") },
  plugins: [{ name: "stub", setup(b) { b.onResolve({ filter: /result-actions$/ }, () => ({ path: r("./stub/result.ts") })); b.onResolve({ filter: /sentry\/capture-client$/ }, () => ({ path: r("./stub/sentry.ts") })); b.onResolve({ filter: /^@sentry\/nextjs$/ }, () => ({ path: r("./stub/sentry.ts") })); } }],
  loader: { ".svg": "dataurl", ".woff2": "dataurl" } });
console.log("built");
