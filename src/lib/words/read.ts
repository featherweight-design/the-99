import { createHash } from "node:crypto";

import { and, eq, inArray, ne, notInArray, or, sql } from "drizzle-orm";

import { db } from "../../db";
import { cards, decks, sets } from "../../db/schema";
import { parseBody, plainText } from "../decks/notes-body";
import { creatureTypesNamed, typedNote } from "../guided/note-themes";
import type { Billed } from "../model/allowance";
import { callModel, type ModelOutcome } from "../model/client";
import { enforceHit } from "../rate/observe";
import { WORDS_DEADLINE_MS, WORDS_MAX_TOKENS, WORDS_MODEL, wordsReply, wordsSystem, wordsUser, type WordsReply } from "./prompt";
import { resolveReading, type Lookups, type RawReading, type WordsRead } from "./rules";

/**
 * Read-back chips (guided build v2, decision 9): a player's words read once by a small model, resolved against the catalog, and
 * handed back as chips before any credit is spent. SERVER-ONLY. The read itself is free to the player, so it is bounded twice:
 * the caller's gate (`allowed`, the note call's `noteCallAllowed`: model calls on and a player who could start a run) and a
 * per-player daily count (`words-read`). Any way the read fails to answer is `{ ok: false }`: no chips, and the words still
 * reach the build as soft text. `billed` is the call's usage, for the caller to fold into the run it starts.
 */

export type WordsCall = (req: { system: string; user: string }) => Promise<ModelOutcome<WordsReply>>;

export type WordsReadOutcome =
  | { ok: true; read: WordsRead; billed?: Billed }
  /** `empty`: no typed words; `off`: the gate said no; `limit`: the day's reads are spent; `failed`: the call did not answer. */
  | { ok: false; reason: "empty" | "off" | "limit" | "failed"; billed?: Billed };

/** The trimmed words' hash: a stored read still matches only the text it was read from. Tags count, so a new tag re-reads. */
export function wordsKey(words: string): string {
  return createHash("sha256").update(words.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 24);
}

export const liveWordsCall: WordsCall = (req) =>
  callModel({ model: WORDS_MODEL, system: req.system, user: req.user, maxTokens: WORDS_MAX_TOKENS, effort: "low", schema: wordsReply, deadlineMs: WORDS_DEADLINE_MS });

/**
 * Accented letters as the plain ones a player types ("Lim-Dul", "Aether"). The SAME table folds a name in SQL (`foldedSql`) and
 * here, so the query and the lookup agree; a letter outside it is left as it is on both sides, so typing it exactly still matches.
 */
const FOLD_FROM = "áàâäãåāéèêëēíìîïīóòôöõōúùûüūýÿñçøđłš";
const FOLD_TO = "aaaaaaaeeeeeiiiiioooooouuuuuyyncodls";
const FOLD_PAIRS: readonly [string, string][] = [["æ", "ae"], ["œ", "oe"], ["ß", "ss"], ["þ", "th"]];
const FOLD_MAP = new Map([...FOLD_FROM].map((c, i) => [c, FOLD_TO[i]]));
export const fold = (s: string) => {
  let out = [...s.toLowerCase()].map((c) => FOLD_MAP.get(c) ?? c).join("");
  for (const [from, to] of FOLD_PAIRS) out = out.split(from).join(to);
  return out.replace(/\s+/g, " ").trim();
};
/** `fold` in SQL, over a name expression. */
const foldedSql = (expr: ReturnType<typeof sql>) =>
  FOLD_PAIRS.reduce((acc, [from, to]) => sql`replace(${acc}, ${from}, ${to})`, sql`translate(lower(${expr}), ${FOLD_FROM}, ${FOLD_TO})`);
const frontOf = (name: string) => name.split(" // ")[0];

/** A raw reply as the reading `rules.ts` resolves: duplicates folded, blanks dropped. */
export function rawOf(reply: WordsReply): RawReading {
  const clean = (xs: string[]) => [...new Map(xs.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).map((x) => [fold(x), x])).values()];
  return {
    sets: clean(reply.sets),
    keep: clean(reply.keep),
    avoid: clean(reply.avoid),
    want: clean(reply.want),
    lands: reply.lands === "none" ? null : reply.lands,
    themes: clean(reply.themes),
    styles: clean(reply.styles),
    pull: clean(reply.pull),
  };
}

/**
 * The creature type a theme names, read with the note lookup's own guards (`creatureTypesNamed`: everyday words like "army" or
 * "spirit" only in a deck phrase, a negated type left out). Of two, the later one: a phrase's head noun comes last ("elder dragons"
 * is Dragons, "elf tribal" is Elf).
 */
export function creatureTypeOf(text: string): string | null {
  const named = creatureTypesNamed(text);
  return named.length === 0 ? null : named[named.length - 1];
}

export type CardRow = { oracleId: string; name: string; colorIdentity: string[]; commanderLegal: boolean };
export type SetRow = { code: string; name: string; parentSetCode: string | null };

/** Set types that are never a deck's cards: a phrase matching only these names no set. */
export const NOT_DECK_SET_TYPES = ["token", "memorabilia", "minigame", "vanguard", "treasure_chest"];
/** A phrase matching more top-level sets than this is too loose to limit a deck by ("core", "commander"). */
export const SETS_PER_PHRASE_MAX = 8;

/**
 * The catalog lookups `resolveReading` asks, over rows the caller read. `identity`: the commanders' colours joined. `setsByPhrase`:
 * each phrase's matching sets, children included.
 */
export type DeckRow = { id: string; name: string };

/** A deck phrase as a deck name reads folded: "my Elves deck" and "Elves" alike. */
const deckKey = (s: string) => fold(s).replace(/^(my|the)\s+/, "").replace(/\s+deck$/, "").trim();

/**
 * The player's deck a phrase names: the one whose name it is, else the only one whose name holds it (or that it holds). Two
 * candidates name none, since pricing the wrong deck's cards as free would spend the player's cards without their say.
 */
export function deckNamed(phrase: string, rows: readonly DeckRow[]): DeckRow | null {
  const key = deckKey(phrase);
  if (key.length < 2) return null;
  const exact = rows.filter((d) => deckKey(d.name) === key);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const near = rows.filter((d) => { const n = deckKey(d.name); return n.includes(key) || (n.length >= 3 && key.includes(n)); });
  return near.length === 1 ? near[0] : null;
}

export function lookupsOver(cardRows: readonly CardRow[], setsByPhrase: ReadonlyMap<string, readonly SetRow[]>, identity: ReadonlySet<string>, deckRows: readonly DeckRow[] = []): Lookups {
  const byName = new Map<string, CardRow>();
  for (const c of cardRows) {
    byName.set(fold(c.name), c);
    if (!byName.has(fold(frontOf(c.name)))) byName.set(fold(frontOf(c.name)), c);
  }
  return {
    card: (name) => {
      const c = byName.get(fold(name));
      return c ? { oracleId: c.oracleId, name: c.name, legal: c.commanderLegal, onIdentity: c.colorIdentity.every((x) => identity.has(x)) } : null;
    },
    sets: (phrase) => {
      const rows = setsByPhrase.get(fold(phrase)) ?? [];
      const codes = new Set(rows.map((r) => r.code));
      const tops = rows.filter((r) => !r.parentSetCode || !codes.has(r.parentSetCode));
      if (tops.length === 0 || tops.length > SETS_PER_PHRASE_MAX) return null;
      const name = [...tops].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))[0].name;
      return { codes: [...codes].sort(), name };
    },
    creatureType: creatureTypeOf,
    deck: (phrase) => deckNamed(phrase, deckRows),
  };
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

async function readCatalog(raw: RawReading, tagged: readonly { name: string }[], commanderIds: readonly string[], userId: string) {
  const names = [...new Set([...raw.keep, ...raw.avoid, ...raw.want, ...tagged.map((t) => t.name)].map(fold))];
  const cardRows: CardRow[] = names.length === 0 ? [] : await db
    .select({ oracleId: cards.oracleId, name: cards.name, colorIdentity: cards.colorIdentity, commanderLegal: cards.commanderLegal })
    .from(cards)
    .where(or(inArray(foldedSql(sql`${cards.name}`), names), inArray(foldedSql(sql`split_part(${cards.name}, ' // ', 1)`), names)));
  const commanders = commanderIds.length === 0 ? [] : await db.select({ colorIdentity: cards.colorIdentity }).from(cards).where(inArray(cards.oracleId, [...commanderIds]));
  const identity = new Set(commanders.flatMap((c) => c.colorIdentity));
  const setsByPhrase = new Map<string, SetRow[]>();
  for (const phrase of raw.sets) {
    const key = fold(phrase);
    if (key.length < 3 || setsByPhrase.has(key)) continue;
    const pattern = `%${likeEscape(phrase.trim())}%`;
    const direct = await db
      .select({ code: sets.code, name: sets.name, parentSetCode: sets.parentSetCode })
      .from(sets)
      .where(and(sql`${sets.name} ilike ${pattern}`, notInArray(sets.setType, NOT_DECK_SET_TYPES), sql`not ${sets.digital}`));
    const codes = direct.map((r) => r.code);
    const children = codes.length === 0 ? [] : await db
      .select({ code: sets.code, name: sets.name, parentSetCode: sets.parentSetCode })
      .from(sets)
      .where(and(inArray(sets.parentSetCode, codes), notInArray(sets.setType, NOT_DECK_SET_TYPES), sql`not ${sets.digital}`));
    setsByPhrase.set(key, [...new Map([...direct, ...children].map((r) => [r.code, r])).values()]);
  }
  // Owner-scoped: only the reader's own decks can be named. A deck led by this commander is left out: it is most likely the one
  // being built, and a chip naming it would free nothing.
  const lead = commanderIds[0];
  const deckRows: DeckRow[] = raw.pull.length === 0 ? [] : await db.select({ id: decks.id, name: decks.name }).from(decks)
    .where(lead === undefined ? eq(decks.userId, userId) : and(eq(decks.userId, userId), ne(decks.commanderOracleId, lead)));
  return lookupsOver(cardRows, setsByPhrase, identity, deckRows);
}

/**
 * The words read back as chips. `commanderIds`: the deck's commander (and partner), whose colours bound every card chip.
 * `allowed`: the caller's gate. Seams (`call`, `catalog`, `limit`) are for tests.
 */
export async function readWords(
  userId: string,
  words: string,
  commanderIds: readonly string[],
  opts: {
    allowed: boolean;
    now?: Date;
    call?: WordsCall;
    catalog?: typeof readCatalog;
    limit?: (userId: string, now: Date) => Promise<number | null>;
  },
): Promise<WordsReadOutcome> {
  const typed = typedNote(words);
  const tagged = parseBody(words).flatMap((s) => (s.kind === "tag" ? [{ oracleId: s.oracleId, name: s.name }] : []));
  if (typed === "" && tagged.length === 0) return { ok: false, reason: "empty" };
  if (!opts.allowed) return { ok: false, reason: "off" };
  const now = opts.now ?? new Date();
  const refused = await (opts.limit ?? ((u, n) => enforceHit(u, "words-read", n)))(userId, now);
  if (refused !== null) return { ok: false, reason: "limit" };

  let raw: RawReading = { sets: [], keep: [], avoid: [], want: [], lands: null, themes: [], styles: [], pull: [] };
  let billed: Billed | undefined;
  if (typed !== "") {
    let out: ModelOutcome<WordsReply>;
    try {
      // The tags read as their names, so "no [[Sol Ring]]" reaches the model as a card turned down, not a bare "no".
      out = await (opts.call ?? liveWordsCall)({ system: wordsSystem(), user: wordsUser(plainText(words)) });
    } catch {
      return { ok: false, reason: "failed" };
    }
    billed = out.usage ? { model: WORDS_MODEL, usage: out.usage, step: "words_read", effort: "low" } : undefined;
    if (!out.ok) return { ok: false, reason: "failed", billed };
    raw = rawOf(out.value);
  }
  let look: Lookups;
  try {
    look = await (opts.catalog ?? readCatalog)(raw, tagged, commanderIds, userId);
  } catch {
    return { ok: false, reason: "failed", billed };
  }
  return { ok: true, read: { wordsKey: wordsKey(words), chips: resolveReading(raw, tagged, look) }, billed };
}
