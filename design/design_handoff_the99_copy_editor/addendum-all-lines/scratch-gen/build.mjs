import path from "node:path"; import fs from "node:fs";
import * as esbuild from "/home/user/the-99/.worktrees/copy-editor-modals/node_modules/.pnpm/esbuild@0.28.1/node_modules/esbuild/lib/main.js";
const T = process.env.TREE ?? "base", W = "/home/user/the-99/.worktrees/copy-editor-modals", G = "/home/user/rig";
const stub = { name: "stub", setup(b) {
  b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: G + "/stubs/next-navigation.ts" }));
  b.onResolve({ filter: /app-router-context/ }, () => ({ path: G + "/stubs/router-ctx.ts" }));
  b.onResolve({ filter: /^next\/link$/ }, () => ({ path: G + "/stubs/next-link.tsx" }));
  b.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: G + "/stubs/next-dynamic.tsx" }));
  b.onResolve({ filter: /^next\/(image|headers|cache|server)$/ }, () => ({ path: G + "/stubs/any.cjs" }));
  b.onResolve({ filter: /^@clerk\/(nextjs|clerk-react)$/ }, () => ({ path: G + "/stubs/clerk.ts" }));
  b.onResolve({ filter: /^(@sentry|posthog-js|@clerk|server-only|@neondatabase|stripe|ws)$|^(@sentry|posthog-js|@clerk|server-only|@neondatabase|stripe)/ }, () => ({ path: G + "/stubs/any.cjs" }));
  b.onResolve({ filter: /\/db(\/index)?$/ }, () => ({ path: G + "/stubs/any.cjs" }));
  b.onResolve({ filter: /\/actions$|-actions?$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path), namespace: "act" }));
  b.onLoad({ filter: /.*/, namespace: "act" }, (a) => {
    let src = ""; for (const ext of [".ts", ".tsx", "/index.ts"]) { try { src = fs.readFileSync(a.path + ext, "utf8"); break; } catch {} }
    const names = new Set([...src.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map((m) => m[1]));
    return { contents: 'const f = new Proxy(async function(){ return { ok: true }; }, { get: (_t, k) => (k === "then" ? undefined : f) });\n' + [...names].map((n) => /Fingerprint/.test(n) ? `export const ${n} = async () => "";` : `export const ${n} = (...a) => (globalThis.__act && globalThis.__act["${n}"] ? globalThis.__act["${n}"](...a) : f(...a));`).join("\n") + "\nexport default f;", loader: "js" };
  });
}};
await esbuild.build({ entryPoints: [G + "/" + (process.env.ENTRY ?? "entry.tsx")], bundle: true, outfile: G + "/out/" + (process.env.OUTJS ?? T) + ".js", loader: { ".txt": "text" }, format: "esm", jsx: "automatic", nodePaths: [G + "/node_modules"], plugins: [stub], define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" }, logLevel: "error", alias: { "@": W + "/src", "react": G + "/node_modules/react", "react-dom": G + "/node_modules/react-dom" } });
console.log("built", T);
