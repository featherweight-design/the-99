import { ilike, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { foldName, straightQuotes } from "./fold-name";

/** Every lowercase accented Latin letter `foldName` turns into ONE plain letter, and that letter, for `translate`. */
const [ACCENTED, PLAIN] = (() => {
  const pairs = Array.from({ length: 0x17f - 0xe0 }, (_, i) => String.fromCharCode(0xe0 + i))
    .filter((c) => c === c.toLowerCase() && foldName(c) !== c && foldName(c).length === 1);
  return [pairs.join(""), pairs.map(foldName).join("")];
})();

/** `%`, `_` and `\` are LIKE syntax, and a query comes from a text field. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * `foldName`'s comparison in SQL: the name holds what was typed, whatever the apostrophe and without the accents.
 * The accents are only folded on a name that has some (its bytes outnumber its characters), about 100 of 36,000, so
 * the common row still costs the one `ilike`. `before` and `after` are the pattern around the query: `("", "%")` asks
 * for a name that starts with it.
 */
export function nameLike(name: PgColumn, query: string, before = "%", after = "%"): SQL {
  const typed = query.trim();
  return or(
    ilike(name, `${before}${escapeLike(straightQuotes(typed))}${after}`),
    sql`(octet_length(${name}) <> char_length(${name}) and translate(replace(replace(lower(${name}), 'æ', 'ae'), 'œ', 'oe'), ${ACCENTED}, ${PLAIN}) like ${`${before}${escapeLike(foldName(typed))}${after}`})`,
  )!;
}
