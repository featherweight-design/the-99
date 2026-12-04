import * as esbuild from "esbuild";
const T = process.env.TREE ?? "prop", G = "/home/user/work";
const stub = { name: "stub", setup(b) {
  b.onResolve({ filter: /^next\/link$/ }, () => ({ path: G + "/stubs/next-link.tsx" }));
  b.onResolve({ filter: /^(next\/|@clerk|@sentry|posthog-js)/ }, () => ({ path: G + "/stubs/any.ts" }));
}};
await esbuild.build({ entryPoints: [G + "/render.tsx"], bundle: true, platform: "node", outfile: G + "/out/render-" + T + ".cjs", format: "cjs", jsx: "automatic", nodePaths: [G + "/node_modules"], plugins: [stub], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error", alias: { "@src": G + "/" + T + "-src" } });
console.log("built");
