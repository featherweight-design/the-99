// One command to look at signed-in routes at phone (390) and desktop (1300) width.
//
//   pnpm probe:routes --routes /settings,/decks            # an ad-hoc list
//   pnpm probe:routes --set signed-in-core                 # docs/superpowers/probe-route-sets/<name>.json
//   pnpm probe:routes --routes /decks/<id> --base http://localhost:3101
//
// It builds a throwaway inventory and hands it to `scripts/contact-sheet.mjs`, which owns the
// sign-in (the audit account, a `+clerk_test` address, code 424242: no secret is printed or
// stored), the widths and the sheet. There is deliberately no second sign-in or screenshot
// path here. Read-only: it only loads and photographs pages. Output: contact-sheets/probe-routes/
// (one PNG per cell plus `sheet.png`; downscale before reading: `sips -Z 1200 -s format jpeg -s formatOptions 70 <png> --out <scratch>.jpg`).
//
// Flags:  --routes a,b   --set name   --wait <selector>   --base <url>   --out <dir>
// `--wait` is page-scoped and defaults to `h1`; never `main` (a step is already inside it).
// The base must be this machine: a signed-in probe never points at staging or production.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const fail = (message) => {
  console.error(message);
  process.exit(2);
};

const known = new Set(["routes", "set", "wait", "base", "out"]);
for (const arg of args.filter((a) => a.startsWith("--"))) {
  if (!known.has(arg.slice(2))) fail(`Unknown flag ${arg}. Flags: --routes --set --wait --base --out.`);
}

const base = (flag("base") ?? process.env.PROBE_BASE ?? "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(base)) {
  fail("probe:routes signs in with the local development Clerk instance, so --base must be http://localhost:<port>.");
}

const defaultWait = flag("wait") ?? "h1";
const routes = [];
if (flag("set")) {
  const name = flag("set");
  if (!/^[a-z0-9-]+$/.test(name)) fail("--set takes a bare name, e.g. signed-in-core.");
  const file = path.join(root, "docs/superpowers/probe-route-sets", `${name}.json`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    fail(`No route set at docs/superpowers/probe-route-sets/${name}.json.`);
  }
  routes.push(...parsed.routes);
}
if (flag("routes")) {
  routes.push(...flag("routes").split(",").map((p) => ({ path: p.trim() })).filter((r) => r.path));
}
if (routes.length === 0) fail("Give --routes /a,/b or --set <name>.");
for (const route of routes) {
  if (!route.path.startsWith("/")) fail(`Route ${route.path} must start with /.`);
}

const slug = (p) => (p.replace(/^\/|\/$/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "home");
const seen = new Set();
const rows = routes.map((route) => {
  let id = slug(route.path);
  for (let n = 2; seen.has(id); n += 1) id = `${slug(route.path)}-${n}`;
  seen.add(id);
  return {
    id,
    label: route.path,
    steps: [{ goto: route.path, wait: route.wait ?? defaultWait, settle: 800 }],
  };
});

const out = path.resolve(process.cwd(), flag("out") ?? "contact-sheets/probe-routes");
const dir = mkdtempSync(path.join(tmpdir(), "probe-routes-"));
const inventoryPath = path.join(dir, "probe-routes.json");
writeFileSync(inventoryPath, JSON.stringify({ feature: "probe:routes", out, rows }, null, 2));

// The child inherits this process's environment, so the base goes in by assignment.
process.env.PROBE_BASE = base;
const run = spawnSync(process.execPath, [path.join(root, "scripts/contact-sheet.mjs"), inventoryPath], {
  stdio: "inherit",
});
process.exit(run.status ?? 1);
