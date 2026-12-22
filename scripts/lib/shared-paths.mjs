// Which `revalidatePath` calls name a page that several readers share and that draws saved lists.
//
// `revalidatePath` expires every saved entry read on that path, whoever it belongs to: a path carries no reader. So
// `revalidatePath("/decks")` in one player's action throws away every player's saved deck list (found 2026-12-21).
// Used by `scripts/check-shared-paths.mjs`.

/** Pages whose loaders store per-reader entries, with everything under them. `/` is matched alone. */
export const SHARED = ["/decks", "/collection", "/commanders", "/discover", "/release"];

/** Under a shared page, but read live: nothing saved is lost by naming it. */
export const LIVE = ["/collection/wishlist"];

/** Lists of a deck's own addresses, asserted in `src/lib/decks/revalidate.test.ts`. */
const OWN_LISTS = ["deckSurfaces", "claimSurfaces"];

/** Is this literal path one every reader shares? */
export function isShared(path) {
  if (LIVE.includes(path)) return false;
  return path === "/" || SHARED.some((p) => path === p || path.startsWith(`${p}/`));
}

/** The first argument of a call whose text starts just after its `(`. */
function firstArgument(rest) {
  const quoted = rest.match(/^\s*(["'])(.*?)\1/);
  if (quoted) return { kind: "literal", text: quoted[2] };
  const template = rest.match(/^\s*`([^`]*)`/);
  if (template) return { kind: "template", text: template[1] };
  const name = rest.match(/^\s*([A-Za-z_$][\w$]*)\s*[,)]/);
  return name ? { kind: "name", text: name[1] } : { kind: "other", text: rest.trim().slice(0, 40) };
}

/** Comments blanked, lines kept, so a call quoted in prose is not read as one. A `//` inside a string (a URL) stays. */
const withoutComments = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .replace(/(^|[\s;{(])\/\/[^\n]*/g, (c, before) => before + " ".repeat(c.length - before.length));

/** Every call in `source` that names a shared page, or an address this cannot read. */
export function sharedPathCalls(source) {
  const src = withoutComments(source);
  const found = [];
  for (const call of src.matchAll(/\brevalidatePath\(/g)) {
    const arg = firstArgument(src.slice(call.index + call[0].length));
    const line = src.slice(0, call.index).split("\n").length;
    let path = null;
    if (arg.kind === "literal") path = arg.text;
    // One deck's own address has one reader. Any other built address is reported: say which reader it belongs to.
    else if (arg.kind === "template" && /^\/decks\/\$\{[^}]+\}(\/changes)?$/.test(arg.text)) continue;
    else if (arg.kind === "name") {
      const constant = src.match(new RegExp(`\\bconst ${arg.text}\\s*=\\s*["']([^"']+)["']`));
      if (constant) path = constant[1];
      else if (new RegExp(`for \\(const ${arg.text} of (${OWN_LISTS.join("|")})\\(`).test(src.slice(0, call.index).split("\n").slice(-3).join("\n"))) continue;
    }
    if (path === null) found.push({ line, text: arg.text, why: "an address this check cannot read" });
    else if (isShared(path)) found.push({ line, text: path, why: "a page every reader shares" });
  }
  return found;
}
