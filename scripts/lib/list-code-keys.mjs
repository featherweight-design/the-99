// The fingerprint of the code behind each cached page: what `cachePageForUser` files a reader's payload under, in place
// of the deployment, so a release that leaves that code alone leaves the saved list alone (`src/lib/cache/code-key.ts`).
//
// COMPUTED from the page's own `cachePageForUser(...)`, `cacheForCollection(...)` or `cacheForCatalog(...)` call, never listed: the call's text, every declaration of the page
// it names, and every import those name, bundled with all they import in turn. So a loader added to the call is covered by
// being written there. On top of that go the inputs no source shows: the lockfile, the migrations, and the build's own
// values of the environment variables the bundle reads.
//
// It errs towards a new fingerprint, which costs a reader one rebuild: every table definition counts, whether or not the
// loader reads that table, and so does everything a module does beside what the loader takes from it.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { build } from "esbuild";
import ts from "typescript";

/** The pages filed under their code. Every other caller of the cache keeps the deployment in its key. */
export const CODE_KEYED_PAGES = {
  home: "src/app/page.tsx",
  decks: "src/app/decks/page.tsx",
  cart: "src/app/decks/shopping/page.tsx",
  commanders: "src/lib/commanders/payload.ts",
  discover: "src/lib/discovery/payload.ts",
  // Keyed on what the reader owns (`collection-cache.ts`) rather than on every per-user table.
  collection: "src/lib/collection/payload.ts",
  sets: "src/app/collection/(list)/sets/page.tsx",
  "set-grid": "src/app/collection/(list)/sets/[code]/page.tsx",
  // The catalog alone, one entry for every reader (`catalog-read-cache.ts`).
  "precon-catalog": "src/lib/precons/link-read.ts",
  "commander-printings": "src/lib/sets/printed-in-read.ts",
  "strategy-baseline": "src/lib/strategy/load.ts",
};

/** Behind every entry whichever page it is: the wrappers that key and encode it. */
const ALWAYS = ["src/lib/cache/page-cache.ts", "src/lib/cache/collection-cache.ts"];
/** The calls that save a list, each with the list's name as its second argument. */
const CACHING = new Set(["cachePageForUser", "cacheForCollection", "cacheForCatalog"]);

const sha = (text) => createHash("sha256").update(text).digest("hex");

/** Prints a node without its comments, so a comment edit changes nothing. */
const printer = ts.createPrinter({ removeComments: true });

/** `x` in `a.x` and in `{ x: 1 }`: the name of a property, never a use of something called `x`. */
const isPropertyName = (n) => (ts.isPropertyAccessExpression(n.parent) || ts.isPropertyAssignment(n.parent)) && n.parent.name === n;

/** Whether `use` stands inside the block, function or file that `declaration` was made in. */
function inScope(declaration, use) {
  let scope = declaration.parent;
  while (!ts.isBlock(scope) && !ts.isSourceFile(scope) && !ts.isFunctionLike(scope)) scope = scope.parent;
  return scope.pos <= use.pos && use.end <= scope.end;
}

/**
 * What `page`'s cached call is made of: `text`, the call and every declaration of the file it reaches, and `imports`, the
 * `[specifier, name]` pairs those use. Types are skipped: they are gone before anything runs.
 */
export function cachedCall(source, page) {
  const file = ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imports = new Map();
  const declared = new Map();
  const calls = [];
  const declare = (name, node) => {
    if (ts.isIdentifier(name)) declared.set(name.text, [...(declared.get(name.text) ?? []), node]);
    else for (const element of name.elements) if (ts.isBindingElement(element)) declare(element.name, node);
  };
  const collect = (node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const from = node.moduleSpecifier.text;
      if (!clause || clause.isTypeOnly) return;
      if (clause.name) imports.set(clause.name.text, [from, "default"]);
      if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) imports.set(clause.namedBindings.name.text, [from, "*"]);
      else for (const e of clause.namedBindings?.elements ?? []) if (!e.isTypeOnly) imports.set(e.name.text, [from, (e.propertyName ?? e.name).text]);
      return;
    }
    if (ts.isVariableDeclaration(node)) declare(node.name, node);
    if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) declare(node.name, node);
    if (ts.isCallExpression(node) && CACHING.has(node.expression.getText(file))) {
      const name = node.arguments[1];
      if (name && ts.isStringLiteral(name) && name.text === page) calls.push(node);
    }
    ts.forEachChild(node, collect);
  };
  collect(file);
  if (calls.length === 0) throw new Error(`no cachePageForUser, cacheForCollection or cacheForCatalog call is named "${page}"`);

  const parts = new Set();
  const used = new Map();
  const reach = (node) => {
    if (parts.has(node)) return;
    parts.add(node);
    const visit = (n) => {
      if (ts.isTypeNode(n)) return;
      if (ts.isIdentifier(n) && !isPropertyName(n)) {
        const from = imports.get(n.text);
        if (from) used.set(from.join(" "), from);
        for (const node of declared.get(n.text) ?? []) if (inScope(node, n)) reach(node);
      }
      ts.forEachChild(n, visit);
    };
    visit(node);
  };
  calls.forEach(reach);
  const text = [...parts].sort((a, b) => a.pos - b.pos).map((n) => printer.printNode(ts.EmitHint.Unspecified, n, file)).join("\n");
  return { text, imports: [...used.values()].sort((a, b) => (a.join(" ") < b.join(" ") ? -1 : 1)) };
}

/** Everything `imports` brings in, as one minified module: comments, names and file paths leave no mark on it. */
async function bundle(imports, always, dir) {
  const lines = [
    ...imports.map(([from, name], i) => (name === "*" ? `export * as x${i} from ${JSON.stringify(from)};` : `export { ${name} as x${i} } from ${JSON.stringify(from)};`)),
    ...always.map((file, i) => `export * as a${i} from ${JSON.stringify(file)};`),
  ];
  const { outputFiles } = await build({
    stdin: { contents: lines.join("\n"), resolveDir: dir, loader: "ts" },
    bundle: true, write: false, minify: true, format: "esm", platform: "node", packages: "external", logLevel: "silent",
  });
  return outputFiles[0].text;
}

/** Vercel's own per-build values. They change with every release and no list reads them, except which environment this is. */
const perBuild = (name) => /^(?:NEXT_PUBLIC_)?VERCEL_(?!ENV$)/.test(name);

/** The build's values of every variable `code` names, for the hash alone: nothing here is printed or stored. */
export function environmentOf(code, env) {
  const names = new Set([...code.matchAll(/process\.env\.([A-Za-z0-9_]+)|process\.env\["([A-Za-z0-9_]+)"\]/g)].map((m) => m[1] ?? m[2]));
  return [...names].filter((name) => !perBuild(name)).sort().map((name) => `${name}=${env[name] ?? ""}`).join("\n");
}

/**
 * Page name to fingerprint, for every page of `CODE_KEYED_PAGES`. Throws when one cannot be computed.
 *
 * @param {{ root?: string; env: Record<string, string | undefined>; pages?: Record<string, string> }} options
 * @returns {Promise<Record<string, string>>}
 */
export async function listCodeKeys({ root = process.cwd(), env, pages = CODE_KEYED_PAGES }) {
  const read = (file) => readFileSync(resolve(root, file), "utf8");
  const shared = [sha(read("pnpm-lock.yaml")), sha(read("drizzle/meta/_journal.json"))];
  const always = ALWAYS.map((file) => resolve(root, file));
  const entries = await Promise.all(Object.entries(pages).map(async ([page, file]) => {
    const { text, imports } = cachedCall(read(file), page);
    const code = await bundle(imports, always, dirname(resolve(root, file)));
    // A file read while the page renders is an input the bundle cannot show.
    if (/\breadFile(?:Sync)?\b/.test(code)) throw new Error(`${page} reads a file at run time, which its fingerprint cannot see`);
    return [page, sha([text, code, environmentOf(code, env), ...shared].join("\0")).slice(0, 16)];
  }));
  return Object.fromEntries(entries);
}
