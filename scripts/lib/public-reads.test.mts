import { describe, expect, it } from "vitest";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { importsOf, loaderFiles } from "./list-cache-tables.mjs";
import { ALLOWED_TABLES, codeOnly, FORBIDDEN_DIRS, LAZY_IMPORTS, PUBLIC_SURFACE_DIRS, IMAGE_ROUTE_MODULES, judge, judgeSurface, PAGE_ONLY_MODULES, PURE_MODULES, publicEntries, TOKEN_GRANTED_READS, publicReadFindings, publicSurfaceFindings, surfaceEntries, surfaceFiles } from "./public-reads.mjs";

const run = (files: Record<string, string>) => judge(Object.keys(files), (f) => files[f]);

describe("the public loaders, as they stand", () => {
  it("read the allowlisted catalog tables only, reach no forbidden directory and call no request API", () => {
    const { files, findings } = publicReadFindings();
    expect(findings).toEqual([]);
    // The walk really followed imports: a file the entries only reach transitively is among those read.
    expect(files).toBeGreaterThan(publicEntries().length);
  });

  it("are wired to the two public routes alone (F3 PR 2a): the proxy names each with its slash (once in `isPublic`, once in the matcher), never the signed-in lists", () => {
    const proxy = codeOnly(readFileSync("src/proxy.ts", "utf8"));
    // `isPublic` names the two public routes and no signed-in list (`/commanders` is the reader's own place); the matcher
    // may name signed-in trees too (it only decides where the proxy runs, which protects them), so it is checked apart.
    const isPublic = proxy.match(/isPublic = createRouteMatcher\(\[([^\]]*)\]/)![1];
    expect([...isPublic.matchAll(/["']\/(card|commander)s?\b[^"']*["']/g)].map((m) => m[0]).sort()).toEqual(['"/card/(.*)"', '"/commander/(.*)"']);
    const matcher = proxy.match(/matcher: \[([^\]]*)\]/)![1];
    expect([...matcher.matchAll(/["']\/(card|commander)\b[^"']*["']/g)].map((m) => m[0]).sort()).toEqual(['"/card/(.*)"', '"/commander/(.*)"']);
  });
});

describe("judge fails on what it must", () => {
  it("a table off the allowlist, by binding and by raw SQL, including one `user_id` never names", () => {
    expect(run({ "src/lib/public/a.ts": `import { pods } from "../../db/schema";\nexport const q = db.select().from(pods);` }).map((f) => f.why))
      .toEqual(["reads `pods`, which is not on the public allowlist"]);
    expect(run({ "src/lib/public/a.ts": "export const q = sql`select 1 from payment_records`;" }).map((f) => f.why))
      .toEqual(["reads `payment_records`, which is not on the public allowlist"]);
    expect(run({ "src/lib/public/a.ts": `import { collectionItems } from "../../db/schema";` }).length).toBe(1);
  });

  it("a reachable file in a forbidden directory", () => {
    const findings = run({ "src/lib/public/a.ts": "export {}", "src/lib/social/friends.ts": "export {}", "src/lib/flags/request.ts": "export {}" });
    expect(findings.map((f) => f.path)).toEqual(["src/lib/social/friends.ts", "src/lib/flags/request.ts"]);
  });

  it("the model paths are forbidden too (public landing PR 4a): model, tuning, synopsis, intake and swaps", () => {
    const dirs = ["src/lib/model/", "src/lib/tuning/", "src/lib/synopsis/", "src/lib/intake/", "src/lib/swaps/"];
    for (const d of dirs) expect(FORBIDDEN_DIRS).toContain(d);
    const findings = run({ "src/lib/public/a.ts": "export {}", "src/lib/model/x.ts": "export {}", "src/lib/synopsis/limits.ts": "export {}", "src/lib/swaps/y.ts": "export {}" });
    expect(findings.map((f) => f.path)).toEqual(["src/lib/model/x.ts", "src/lib/synopsis/limits.ts", "src/lib/swaps/y.ts"]);
  });

  it("the landing's own directory is walked as public surface", () => {
    expect(PUBLIC_SURFACE_DIRS).toContain("src/components/landing");
    expect(PUBLIC_SURFACE_DIRS).toEqual(expect.arrayContaining(["src/app/lore", "src/components/lore"]));
  });

  it("a request API, the auth library, or an import from the app or components", () => {
    const why = (src: string) => run({ "src/lib/public/a.ts": src }).map((f) => f.why);
    expect(why(`import { headers } from "next/headers";`)).toContain("imports next/headers (a request API)");
    expect(why("const c = await cookies();")).toContain("calls cookies()");
    expect(why("const { userId } = await auth();")).toContain("calls auth()");
    expect(why(`import { currentUser } from "@clerk/nextjs/server";`)).toContain("imports the auth library");
    expect(why(`import { Card } from "../../components/cards/card";`)).toContain("imports from src/app or src/components");
  });

  it("an edge the walk cannot follow: a dynamic import, require, a side-effect import, or a file outside src/lib", () => {
    const why = (src: string) => run({ "src/lib/public/a.ts": src }).map((f) => f.why);
    expect(why('const m = await import("../social/friends");')).toContain("uses a dynamic import (the guard cannot follow it)");
    expect(why('const m = require("../social/friends");')).toContain("uses require (the guard cannot follow it)");
    expect(why('import "../social/boot";')).toContain("has a side-effect import (the guard cannot follow it)");
    expect(why('import { x } from "../../server/x";')).toContain("imports src/server/x, outside src/lib and src/db, which the guard does not read");
    expect(why('import { x } from "../bracket/flags-read";')).toEqual([]);
    expect(why('import { db } from "../../db";')).toEqual([]);
    expect(why('import { cards } from "../../db/schema";')).toEqual([]);
    // An aliased import is judged like the relative one, and a db HELPER is not the entry point or the schema.
    expect(why('import { x } from "@/server/reader";')).toContain("imports src/server/reader, outside src/lib and src/db, which the guard does not read");
    expect(why('import { x } from "@/lib/bracket/flags-read";')).toEqual([]);
    expect(why('import { x } from "../../db/catalog-helper";')).toContain("imports src/db/catalog-helper, outside src/lib and src/db, which the guard does not read");
  });

  it("the walk follows an INDENTED import, and the full walk finds what it leads to", () => {
    expect(importsOf('  import { x } from "../reader";\n\timport { y } from "../other";')).toEqual(["../reader", "../other"]);
    const dir = "src/lib/public/zz-fixture";
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/entry.ts`, 'export const a = 1;\n  import { loadSecret } from "./helper";\n');
      writeFileSync(`${dir}/helper.ts`, "export const loadSecret = async () => cookies();\n");
      const files = loaderFiles([`${dir}/entry.ts`], {});
      expect(files).toContain(`${dir}/helper.ts`);
      expect(judge(files, (f) => readFileSync(f, "utf8")).map((f) => f.why)).toContain("calls cookies()");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("a barrel FILE named like a forbidden directory, and SQL the old pattern missed", () => {
    expect(run({ "src/lib/social.ts": "export {}" }).map((f) => f.path)).toEqual(["src/lib/social.ts"]);
    expect(run({ "src/lib/social/index.ts": "export {}" }).map((f) => f.path)).toEqual(["src/lib/social/index.ts"]);
    expect(run({ "src/lib/public/a.ts": "const q = sql`insert into pods values (1)`;" }).map((f) => f.why)).toEqual(["reads `pods`, which is not on the public allowlist"]);
    expect(run({ "src/lib/public/a.ts": 'const q = sql`select 1 from "public"."pods"`;' }).map((f) => f.why)).toEqual(["reads `pods`, which is not on the public allowlist"]);
  });

  it("a // inside a string does not hide the rest of its line", () => {
    expect(run({ "src/lib/public/a.ts": 'const s = " // "; const c = await cookies();' }).map((f) => f.why)).toContain("calls cookies()");
  });

  it("passes the allowlist and ignores a comment that names a cookie or a table", () => {
    const ok = `// reads no cookies() and never touches pods\n/* auth() is not called */\nimport { cards } from "../../db/schema";\nexport const q = db.select().from(cards);`;
    expect(run({ "src/lib/public/a.ts": ok })).toEqual([]);
    expect([...ALLOWED_TABLES].sort()).toEqual(["card_bracket_flags", "cards", "catalog_refreshes", "commander_strategies", "commander_support", "commander_support_cards", "lore_pieces", "magic_story_posts", "precon_cards", "precon_synopses", "precons", "printings", "sets", "spellbook_variants"]);
  });
});

describe("the public surface (F3): the page files and every component they draw", () => {
  it("as it stands, reaches no session read, per-user module or server action", () => {
    const { files, findings } = publicSurfaceFindings();
    expect(findings).toEqual([]);
    expect(files).toBeGreaterThan(surfaceEntries().length);
  });

  const surface = (files: Record<string, string>, entries = Object.keys(files)) =>
    judgeSurface(Object.keys(files), (f: string) => files[f], entries).map((f) => `${f.path}: ${f.why}`);

  it("fails on a per-user directory a component reaches", () => {
    expect(surface({ "src/components/public/a.tsx": "export {}", "src/lib/collection/sync.ts": "export {}" }, ["src/components/public/a.tsx"]))
      .toEqual(["src/lib/collection/sync.ts: reachable from a public page, and holds or fronts per-user data"]);
  });

  it("lets a page file read headers() for the counter, and nothing it imports", () => {
    expect(surface({ "src/app/card/[slug]/page.tsx": "const h = await headers();" })).toEqual([]);
    expect(surface({ "src/components/public/a.tsx": "const h = await headers();" })).toEqual(["src/components/public/a.tsx: calls headers()"]);
    expect(surface({ "src/app/card/[slug]/page.tsx": "const c = await cookies();" })).toEqual(["src/app/card/[slug]/page.tsx: calls cookies()"]);
    expect(surface({ "src/app/card/[slug]/page.tsx": "const { userId } = await auth();" })).toEqual(["src/app/card/[slug]/page.tsx: calls auth()"]);
    expect(surface({ "src/app/card/layout.tsx": "const h = await headers();" })).toEqual(["src/app/card/layout.tsx: calls headers()"]);
  });

  it("fails on the auth library, a server action, and a reach into another page or action", () => {
    expect(surface({ "src/components/public/a.tsx": `import { useUser } from "@clerk/nextjs";` })).toEqual(["src/components/public/a.tsx: imports the auth library"]);
    expect(surface({ "src/components/public/a.tsx": `"use server";\nexport async function f() {}` })).toEqual(["src/components/public/a.tsx: is a server action module"]);
    expect(surface({ "src/components/public/a.tsx": "export {}", "src/app/cards/tag-actions.ts": "export {}" }, ["src/components/public/a.tsx"]))
      .toEqual(["src/app/cards/tag-actions.ts: a public page reaches into src/app (a page or an action)"]);
  });

  it("fails on an edge the walk cannot follow, and allows a stylesheet", () => {
    expect(surface({ "src/components/public/a.tsx": `const P = dynamic(() => import("../decks/deck-panel"));` })).toEqual(["src/components/public/a.tsx: uses a dynamic import (the guard cannot follow it)"]);
    expect(surface({ "src/components/public/a.tsx": `const m = require("../decks/x");` })).toEqual(["src/components/public/a.tsx: uses require (the guard cannot follow it)"]);
    expect(surface({ "src/components/public/a.tsx": `import "../decks/register";` })).toEqual(["src/components/public/a.tsx: has a side-effect import (the guard cannot follow it)"]);
    expect(surface({ "src/components/public/a.tsx": `import "./a.css";` })).toEqual([]);
  });

  it("reads a table in a page file or a component too, not only under src/lib", () => {
    expect(surface({ "src/app/card/[slug]/page.tsx": `import { decks } from "@/db/schema";\nexport const q = db.select().from(decks);` }))
      .toEqual(["src/app/card/[slug]/page.tsx: reads `decks`, which is not on the public allowlist"]);
  });

  it("reads tables only where a file can: a schema import fails on `decks`, a sentence naming decks does not", () => {
    expect(surface({ "src/lib/x.ts": `import { decks } from "../db/schema";\nexport const q = db.select().from(decks);` })).toEqual(["src/lib/x.ts: reads `decks`, which is not on the public allowlist"]);
    expect(surface({ "src/lib/copy/x.ts": `export const s = "your decks";` })).toEqual([]);
  });

  it("names a raw-SQL table off the allowlist, bare, quoted or schema-qualified", () => {
    for (const q of ["select 1 from payment_records", 'select 1 from "payment_records"', 'select 1 from "public"."payment_records"', "select 1 from public.payment_records"]) {
      expect(surface({ "src/components/public/a.tsx": `export const q = sql\`${q}\`;` })).toEqual(["src/components/public/a.tsx: reads `payment_records`, which is not on the public allowlist"]);
    }
  });

  it("stops at the database entry and the schema, so a page drawing from a public loader is clean", () => {
    const files = surfaceFiles(["src/lib/public/card.ts", "src/lib/public/commander.ts"]);
    expect(files).not.toContain("src/db/schema.ts");
    expect(files).not.toContain("src/db/index.ts");
    expect(judgeSurface(files, (f: string) => readFileSync(f, "utf8"), [])).toEqual([]);
  });

  it("lets a PAGE FILE import the counter, the switch resolver and the launch list's action unwalked, and walks them from anywhere else", () => {
    expect([...PAGE_ONLY_MODULES.keys()]).toEqual(["src/lib/rate/anon.ts", "src/lib/flags/snapshot.ts", "src/app/landing-actions.ts"]);
    const files: Record<string, string> = {
      "src/app/card/[slug]/page.tsx": `import { observeAnonymousHit } from "../../../lib/rate/anon";`,
      "src/components/public/a.tsx": `import { resolveFlags } from "../../lib/flags/snapshot";`,
      "src/lib/rate/anon.ts": "export {}",
      "src/lib/flags/snapshot.ts": "export {}",
    };
    const resolveFn = (_from: string, spec: string) => (spec.endsWith("rate/anon") ? "src/lib/rate/anon.ts" : spec.endsWith("flags/snapshot") ? "src/lib/flags/snapshot.ts" : null);
    expect(surfaceFiles(["src/app/card/[slug]/page.tsx"], (f) => files[f], resolveFn)).toEqual(["src/app/card/[slug]/page.tsx"]);
    const fromComponent = surfaceFiles(["src/components/public/a.tsx"], (f) => files[f], resolveFn);
    expect(fromComponent).toContain("src/lib/flags/snapshot.ts");
    expect(judgeSurface(fromComponent, (f: string) => files[f], ["src/components/public/a.tsx"]).map((f) => f.path)).toEqual(["src/lib/flags/snapshot.ts"]);
  });

  it("lets a PAGE FILE hand the launch list's action down, and fails a component or a layout that imports it", () => {
    const action = "src/app/landing-actions.ts";
    const source = `import { saveLandingLaunchEmailAction } from "../../landing-actions";`;
    const files: Record<string, string> = {
      "src/app/card/[slug]/page.tsx": source,
      "src/app/card/[slug]/layout.tsx": source,
      "src/components/public/a.tsx": source,
      [action]: `"use server";\nexport async function saveLandingLaunchEmailAction() {}`,
    };
    const walk = (entry: string) => {
      const reached = surfaceFiles([entry], (f) => files[f], (_from: string, spec: string) => (spec.endsWith("landing-actions") ? action : null));
      return judgeSurface(reached, (f: string) => files[f], [entry]).map((f) => f.path);
    };
    expect(walk("src/app/card/[slug]/page.tsx")).toEqual([]);
    expect(walk("src/app/card/[slug]/layout.tsx")).toContain(action);
    expect(walk("src/components/public/a.tsx")).toContain(action);
  });

  it("lets a link-preview image route import the switch resolver unwalked, but not the counter, and never call headers()", () => {
    expect([...IMAGE_ROUTE_MODULES.keys()]).toEqual(["src/lib/flags/snapshot.ts"]);
    const route = "src/app/card/[slug]/opengraph-image.tsx";
    const files: Record<string, string> = {
      [route]: `import { resolveFlags } from "../../../lib/flags/snapshot";\nimport { observeAnonymousHit } from "../../../lib/rate/anon";`,
      "src/lib/rate/anon.ts": "export {}",
      "src/lib/flags/snapshot.ts": "export {}",
    };
    const resolveFn = (_from: string, spec: string) => (spec.endsWith("rate/anon") ? "src/lib/rate/anon.ts" : spec.endsWith("flags/snapshot") ? "src/lib/flags/snapshot.ts" : null);
    expect(surfaceFiles([route], (f) => files[f], resolveFn)).toEqual([route, "src/lib/rate/anon.ts"]);
    const calls: Record<string, string> = { [route]: `import { headers } from "next/headers";\nawait headers();` };
    expect(judgeSurface([route], (f: string) => calls[f], [route]).map((f) => f.why)).toContain("calls headers()");
  });

  it("lets a /d page or image file import the one token-granted read unwalked, and walks it from anywhere else", () => {
    expect([...TOKEN_GRANTED_READS.keys()]).toEqual(["src/lib/social/public-deck.ts"]);
    const read = "src/lib/social/public-deck.ts";
    const files: Record<string, string> = {
      "src/app/d/[token]/page.tsx": `import { loadPublicDeck } from "../../../lib/social/public-deck";`,
      "src/app/d/[token]/opengraph-image.tsx": `import { loadPublicDeck } from "../../../lib/social/public-deck";`,
      "src/app/card/[slug]/page.tsx": `import { loadPublicDeck } from "../../../lib/social/public-deck";`,
      "src/components/public/a.tsx": `import { loadPublicDeck } from "../../lib/social/public-deck";`,
      [read]: "export {}",
    };
    const resolveFn = (_from: string, spec: string) => (spec.endsWith("social/public-deck") ? read : null);
    expect(surfaceFiles(["src/app/d/[token]/page.tsx"], (f) => files[f], resolveFn)).toEqual(["src/app/d/[token]/page.tsx"]);
    expect(surfaceFiles(["src/app/d/[token]/opengraph-image.tsx"], (f) => files[f], resolveFn)).toEqual(["src/app/d/[token]/opengraph-image.tsx"]);
    for (const entry of ["src/app/card/[slug]/page.tsx", "src/components/public/a.tsx"]) {
      const reached = surfaceFiles([entry], (f) => files[f], resolveFn);
      expect(reached).toContain(read);
      expect(judgeSurface(reached, (f: string) => files[f], [entry]).map((f) => f.path)).toContain(read);
    }
  });

  describe("PURE_MODULES relaxes the directory rule for one exact file and nothing else", () => {
    const pure = new Map([["src/lib/decks/format.ts", "arithmetic on numbers it is handed"]]);
    const judged = (files: Record<string, string>) =>
      judgeSurface(Object.keys(files), (f: string) => files[f], ["src/components/public/a.tsx"], undefined, pure).map((f) => `${f.path}: ${f.why}`);
    const dirRule = "reachable from a public page, and holds or fronts per-user data";

    it("passes a listed pure file and still fails an unlisted file in the same directory", () => {
      expect(judged({ "src/components/public/a.tsx": "export {}", "src/lib/decks/format.ts": "export const f = 1;" })).toEqual([]);
      expect(judged({ "src/components/public/a.tsx": "export {}", "src/lib/decks/other.ts": "export {}" })).toEqual([`src/lib/decks/other.ts: ${dirRule}`]);
    });

    it("still fails a listed file that reads a table, calls auth() or a request API, is an action, or imports dynamically", () => {
      const listed = (text: string) => judged({ "src/components/public/a.tsx": "export {}", "src/lib/decks/format.ts": text });
      expect(listed(`import { db } from "../../db";
import { decks } from "../../db/schema";
await db.select().from(decks);`)).toContain("src/lib/decks/format.ts: reads `decks`, which is not on the public allowlist");
      expect(listed("const { userId } = await auth();")).toEqual(["src/lib/decks/format.ts: calls auth()"]);
      expect(listed(`import { headers } from "next/headers";
await headers();`)).toContain("src/lib/decks/format.ts: calls headers()");
      expect(listed(`"use server";
export async function f() {}`)).toEqual(["src/lib/decks/format.ts: is a server action module"]);
      expect(listed(`const m = await import("./x");`)).toEqual(["src/lib/decks/format.ts: uses a dynamic import (the guard cannot follow it)"]);
    });

    it("fails an unlisted forbidden-directory file the listed one imports", () => {
      const files: Record<string, string> = {
        "src/components/public/a.tsx": `import { f } from "../../lib/decks/format";`,
        "src/lib/decks/format.ts": `import { g } from "./stats";`,
        "src/lib/decks/stats.ts": "export const g = 1;",
      };
      const resolveFn = (from: string, spec: string) => (spec.endsWith("decks/format") ? "src/lib/decks/format.ts" : spec === "./stats" ? "src/lib/decks/stats.ts" : null);
      const reached = surfaceFiles(["src/components/public/a.tsx"], (f) => files[f], resolveFn);
      expect(judgeSurface(reached, (f: string) => files[f], ["src/components/public/a.tsx"], undefined, pure).map((f) => f.path)).toEqual(["src/lib/decks/stats.ts"]);
    });
  });

  describe("LAZY_IMPORTS allows literal dynamic imports in one exact file, and follows them", () => {
    const demo = "src/components/landing/demo/demo.tsx";
    const spec = "../../../lib/demo/projected";
    const stepsSpec = "./demo-steps";
    const judged = (text: string) => judgeSurface([demo], () => text, [demo]).map((f) => f.why);

    it("accepts the listed literal and nothing else in that file", () => {
      expect(judged(`const m = await import("${spec}");`)).toEqual([]);
      expect(judged(`const [m, s] = await Promise.all([import("${spec}"), import("${stepsSpec}")]);`)).toEqual([]);
      expect(judged(`const m = await import("../../../lib/social/friends");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      expect(judged(`const m = await import(name);`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      expect(judged(`const P = dynamic(() => import("${spec}"));\nconst m = await import("../x");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
    });

    it("treats a commented-out dynamic import the same in the walk and in the rule", () => {
      const resolveFn = (_from: string, s: string) => (s === spec ? "src/lib/demo/projected.ts" : null);
      for (const text of [`// const m = await import("${spec}");`, `/* const m = await import("${spec}"); */`]) {
        expect(judged(text)).toEqual([]);
        expect(surfaceFiles([demo], () => text, resolveFn)).toEqual([demo]);
      }
      // A commented-out listed call beside a live unlisted one: only the live one is a finding.
      expect(judged(`// await import("${spec}");\nconst m = await import("../x");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
    });

    it("refuses the same import in any other file", () => {
      for (const s of [spec, stepsSpec]) {
        expect(judgeSurface(["src/components/public/a.tsx"], () => `await import("${s}");`, []).map((f) => f.why)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      }
    });

    it("refuses a near miss of the steps' literal (another file beside it, a path that only ends the same way)", () => {
      expect(judged(`await import("./demo-step-deck");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      expect(judged(`await import("../demo-steps");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      expect(judged(`await import("./demo-steps.tsx");`)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
    });

    it("walks into the target as if it were a static import", () => {
      const files: Record<string, string> = { [demo]: `await import("${spec}");`, "src/lib/demo/projected.ts": "export {}" };
      const resolveFn = (_from: string, s: string) => (s === spec ? "src/lib/demo/projected.ts" : null);
      expect(surfaceFiles([demo], (f) => files[f], resolveFn)).toEqual([demo, "src/lib/demo/projected.ts"].sort());
    });

    it("walks into the steps too, and judges what they import", () => {
      const steps = "src/components/landing/demo/demo-steps.tsx";
      const files: Record<string, string> = { [demo]: `await import("${stepsSpec}");`, [steps]: `import { x } from "../../../lib/social/friends";`, "src/lib/social/friends.ts": "export const x = 1;" };
      const resolveFn = (_from: string, s: string) => (s === stepsSpec ? steps : s.includes("social/friends") ? "src/lib/social/friends.ts" : null);
      expect(surfaceFiles([demo], (f) => files[f], resolveFn)).toEqual([demo, steps, "src/lib/social/friends.ts"].sort());
      expect(judgeSurface([demo, steps, "src/lib/social/friends.ts"], (f: string) => files[f], [demo]).length).toBeGreaterThan(0);
    });

    it("allows the card details' loader its generated chunk files, follows them, and refuses any other dynamic import in the loader", () => {
      const loader = "src/lib/demo/card-details.ts";
      const generated = "./card-details/played.generated";
      const target = "src/lib/demo/card-details/played.generated.ts";
      const files: Record<string, string> = { [loader]: `played: () => import("${generated}"),`, [target]: "export const cardDetailsJson = null;" };
      const resolveFn = (_from: string, s: string) => (s === generated ? target : null);
      expect(judgeSurface([loader], (f: string) => files[f], [loader]).map((f) => f.why)).toEqual([]);
      expect(surfaceFiles([loader], (f) => files[f], resolveFn)).toEqual([loader, target].sort());
      for (const near of [`import("./card-details.generated")`, `import("./card-details/played.generated.ts")`, `import("../demo/card-details/played.generated")`]) {
        expect(judgeSurface([loader], () => near, [loader]).map((f) => f.why)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
      }
      // The same literal in any other file is refused.
      expect(judgeSurface(["src/components/landing/demo/demo-steps.tsx"], () => `import("${generated}");`, []).map((f) => f.why)).toEqual(["uses a dynamic import (the guard cannot follow it)"]);
    });

    it("lists only files that exist and say why", () => {
      for (const [file, { specs, why }] of LAZY_IMPORTS) {
        expect(statSync(file).isFile(), file).toBe(true);
        expect(specs.length).toBeGreaterThan(0);
        expect(why.length).toBeGreaterThan(0);
      }
    });
  });

  it("lists only files that exist, sit in a forbidden directory, and say why", () => {
    for (const [file, why] of PURE_MODULES) {
      expect(statSync(file).isFile(), file).toBe(true);
      expect(FORBIDDEN_DIRS.some((d) => `${file.replace(/\.(?:m?[jt]sx?)$/, "")}/`.startsWith(d)), `${file} is not in a forbidden directory`).toBe(true);
      expect(why.length, `${file} needs a reason`).toBeGreaterThan(0);
    }
  });

  it("follows value imports and not type imports", () => {
    const files: Record<string, string> = {
      "src/components/public/a.tsx": `import type { T } from "../../lib/collection/browse";\nimport { b } from "./b";`,
      "src/components/public/b.tsx": "export const b = 1;",
      "src/lib/collection/browse.ts": "export {}",
    };
    const resolveFn = (from: string, spec: string) => (spec === "./b" ? "src/components/public/b.tsx" : spec.includes("collection/browse") ? "src/lib/collection/browse.ts" : null);
    expect(surfaceFiles(["src/components/public/a.tsx"], (f) => files[f], resolveFn)).toEqual(["src/components/public/a.tsx", "src/components/public/b.tsx"]);
  });
});
