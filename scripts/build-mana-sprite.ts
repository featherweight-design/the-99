/**
 * Writes `public/mana/sprite-<count>.svg` from the committed per-symbol files, one square cell per symbol.
 * `pnpm fetch:mana` runs this after it writes them; run it by hand after editing one. Touches no
 * database and no network. See `src/lib/cards/mana-sprite.ts` for why the sprite exists.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { buildManaSprite, isManaSpriteFile, manaSpriteFile, spriteOrder } from "../src/lib/cards/mana-sprite";

const DIR = "public/mana";

export async function writeManaSprite(): Promise<number> {
  const files = (await readdir(DIR)).filter((f) => f.endsWith(".svg") && !isManaSpriteFile(f));
  const symbols = await Promise.all(
    files.map(async (f) => ({ slug: f.slice(0, -4), svg: await readFile(`${DIR}/${f}`, "utf8") })),
  );
  // The order comes from the files on disk, never the imported manifest: `fetch:mana` rewrites the
  // manifest in the same run, after this module has read it, so a symbol it just added would be
  // missing from a sheet built to the manifest this process loaded.
  await writeFile(`${DIR}/${manaSpriteFile(symbols.length)}`, buildManaSprite(symbols, spriteOrder(symbols.map((s) => s.slug))));
  return symbols.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeManaSprite().then((n) => console.log(`wrote ${DIR}/${manaSpriteFile(n)}`));
}
