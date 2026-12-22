import http from "node:http"; import fs from "node:fs";
export function serve(port, js) { return new Promise((r) => { const s = http.createServer((q, a) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/api/copy-edit/rows") { a.setHeader("content-type", "application/json"); return a.end(`{"rows":${fs.readFileSync("/home/user/the-99/.worktrees/copy-editor-modals/.generated/copy-rows.json", "utf8")}}`); }
  if (u.pathname === "/") { a.setHeader("content-type", "text/html"); return a.end(`<!doctype html><html data-theme="kamigawa" class="h-full antialiased"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body class="flex min-h-full flex-col bg-[color:var(--bg)] text-[color:var(--fg)]"><div id="root" class="flex flex-1 flex-col"></div><script>window.process={env:{}};window.FIX=${u.searchParams.get("fix") ?? "{}"}</script><script type="module" src="/${js}"></script></body></html>`); }
  const f = "/home/user/rig/out" + u.pathname; if (fs.existsSync(f)) { a.setHeader("content-type", f.endsWith("css") ? "text/css" : "text/javascript"); return a.end(fs.readFileSync(f)); }
  a.statusCode = 404; a.end();
}); s.listen(port, () => r(s)); }); }
