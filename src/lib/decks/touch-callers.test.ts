import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every `.ts`/`.tsx` file under `dir`, tests left out: the sites that call `touchDeck` in the app. */
async function sources(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sources(path)));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

// The build guard's one opt-out (`touchDeck`, `whileBuilding: "allow"`) belongs to the pulls alone: a pull is asked from another
// deck, and its undo puts the card back there. Dropping it at either site makes a pull from a deck being drafted throw; passing it
// anywhere else lets that site edit a deck mid-build.
describe("touchDeck's build-guard opt-out", () => {
  it("is passed by the pull and its undo, and nowhere else", async () => {
    const root = join(process.cwd(), "src");
    const sites: string[] = [];
    for (const file of await sources(root)) {
      const text = await readFile(file, "utf8");
      const calls = text.match(/touchDeck\([^)]*whileBuilding:\s*"allow"[^)]*\)/g) ?? [];
      for (let i = 0; i < calls.length; i += 1) sites.push(file.slice(root.length + 1).replaceAll("\\", "/"));
    }
    expect(sites.sort()).toEqual(["lib/decks/pull-undo.ts", "lib/decks/pull.ts"]);
  });
});
