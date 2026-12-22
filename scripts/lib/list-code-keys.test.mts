// @vitest-environment node
// esbuild refuses to start under jsdom, whose TextEncoder answers with another realm's Uint8Array.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { cachedCall, environmentOf, listCodeKeys } from "./list-code-keys.mjs";

const page = (body = "loadDecks(userId)", rest = "") => `
import { cachePageForUser } from "../lib/cache/page-cache";
import { loadDecks } from "../lib/decks";
import { helper } from "../lib/helper";
import { Heading } from "../lib/heading";
async function readSeen(id) { return helper(id); }
export default async function Page() {
  const userId = "u";
  const data = await cachePageForUser(userId, "home", [], async () => ({ value: await ${body}, store: true }));
  ${rest}
  return <Heading name={data} />;
}`;

describe("cachedCall", () => {
  const names = (source: string) => cachedCall(source, "home").imports.map(([, name]: string[]) => name);

  it("takes the imports the call uses, and none of the page's others", () => {
    expect(names(page())).toEqual(["cachePageForUser", "loadDecks"]);
  });

  it("follows a helper declared in the page", () => {
    expect(names(page("readSeen(userId)"))).toEqual(["cachePageForUser", "helper"]);
  });

  it("does not mistake a property, or a name in another scope, for a use", () => {
    expect(names(page("loadDecks({ helper: 1 }).Heading"))).toEqual(["cachePageForUser", "loadDecks"]);
    expect(names(page("loadDecks(row)", "if (data) { const row = helper(1); }"))).toEqual(["cachePageForUser", "loadDecks"]);
  });

  it("changes with the call and not with a comment or the rest of the page", () => {
    const text = (source: string) => cachedCall(source, "home").text;
    expect(text(page("loadDecks(userId) /* why */", "helper(2);"))).toBe(text(page()));
    expect(text(page("loadDecks(userId, 2)"))).not.toBe(text(page()));
  });

  it("reads a list saved under what the reader owns the same way", () => {
    const source = page().replaceAll("cachePageForUser", "cacheForCollection").replace("async () => ({ value: await loadDecks(userId), store: true })", "() => loadDecks(userId)");
    expect(names(source)).toEqual(["cacheForCollection", "loadDecks"]);
  });

  it("throws when no call carries the name", () => {
    expect(() => cachedCall(page(), "decks")).toThrow(/"decks"/);
  });
});

describe("environmentOf", () => {
  it("reads the variables the code names, without Vercel's per-build ones", () => {
    const code = "process.env.A;process.env.VERCEL_DEPLOYMENT_ID;process.env.VERCEL_ENV;process.env.VERCEL_GIT_COMMIT_SHA";
    expect(environmentOf(code, { A: "1", VERCEL_ENV: "production", VERCEL_DEPLOYMENT_ID: "d", B: "2" })).toBe("A=1\nVERCEL_ENV=production");
  });
});

describe("listCodeKeys", () => {
  let root: string;
  const write = (file: string, text: string) => {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const keys = async (env = {}) => (await listCodeKeys({ root, env, pages: { home: "src/app/page.tsx" } })).home;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "list-code-keys-"));
    write("pnpm-lock.yaml", "one");
    write("drizzle/meta/_journal.json", "[]");
    write("src/app/page.tsx", page());
    write("src/lib/cache/page-cache.ts", "export const cachePageForUser = (...a: unknown[]) => a;");
    write("src/lib/cache/collection-cache.ts", "export const cacheForCollection = (...a: unknown[]) => a;");
    write("src/lib/decks.ts", `import { deep } from "./deep"; export const loadDecks = (id: string) => [id, deep, process.env.MODE];`);
    write("src/lib/deep.ts", "export const deep = 1;");
    write("src/lib/helper.ts", "export const helper = 1;");
    write("src/lib/heading.tsx", "export const Heading = 1;");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("holds still for a comment, and for code the list does not run", async () => {
    const before = await keys();
    write("src/lib/deep.ts", "// a note\nexport const deep = 1;");
    write("src/lib/heading.tsx", "export const Heading = 2;");
    expect(await keys()).toBe(before);
  });

  it.each([
    ["a module the loader imports", "src/lib/deep.ts", "export const deep = 2;"],
    ["the wrapper", "src/lib/cache/page-cache.ts", "export const cachePageForUser = (...a: unknown[]) => [a];"],
    ["a dependency", "pnpm-lock.yaml", "two"],
    ["a migration", "drizzle/meta/_journal.json", "[1]"],
  ])("moves with %s", async (_name, file, text) => {
    const before = await keys();
    write(file, text);
    expect(await keys()).not.toBe(before);
  });

  it("moves with a variable the loader reads, and with no other", async () => {
    const before = await keys({ MODE: "a" });
    expect(await keys({ MODE: "a", OTHER: "x" })).toBe(before);
    expect(await keys({ MODE: "b" })).not.toBe(before);
  });

  it("refuses a loader that reads a file while it runs", async () => {
    write("src/lib/deep.ts", `import { readFileSync } from "node:fs"; export const deep = readFileSync("x");`);
    await expect(keys()).rejects.toThrow(/reads a file/);
  });
});
