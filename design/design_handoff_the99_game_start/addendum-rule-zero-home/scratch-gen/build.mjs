import { build } from "esbuild";
const r = (p) => new URL(p, import.meta.url).pathname;
await build({ entryPoints: [r(`./${process.argv[2] ?? "entry"}.tsx`)], bundle: true, outfile: `out/${process.argv[2] ?? "entry"}.js`, format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" }, logLevel: "error", metafile: true,
  alias: { "next/link": r("./stub/link.tsx"), "next/navigation": r("./stub/nav.ts"), },
  plugins: [{ name: "stub", setup(b) {
    b.onLoad({ filter: /\/src\/.*\.tsx?$/ }, async (a) => { const fs = await import("node:fs"); const t = fs.readFileSync(a.path, "utf8"); if (!/^(\s*\/\/.*\n|\s*\n)*\s*["']use server["']/.test(t)) return undefined;
      const names = [...t.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map((m) => m[1]);
      return { contents: names.map((n) => `export const ${n} = async () => null;`).join("\n") || "export {}", loader: "ts" }; });
    b.onResolve({ filter: /(\/app\/.*actions?$|\/db(\/index)?$)/ }, () => ({ path: r("./stub/any.cjs") }));
    b.onResolve({ filter: /^@clerk\/nextjs$/ }, () => ({ path: r("./clerk-stub.tsx") }));
    b.onResolve({ filter: /^(node:|@clerk\/|server-only$|postgres|@neondatabase|stripe|@anthropic|openai|web-push|resend|posthog-node|pg$)/ }, () => ({ path: r("./stub/any.cjs") }));
    b.onResolve({ filter: /copy-editor\/provider$/ }, () => ({ path: r("./stub/misc.tsx") }));
    b.onResolve({ filter: /sentry\/capture-client$|^@sentry\/nextjs$/ }, () => ({ path: r("./stub/sentry.ts") }));
  } }],
  loader: { ".svg": "dataurl", ".woff2": "dataurl", ".png": "dataurl" } });
console.log("built");
