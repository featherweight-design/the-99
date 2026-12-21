// The base stage's extras: the two small tables the About frames need that the decks and uploads never wrote, and which
// touch NO deck. The five decks' card lists, quantities, ids and totals are pinned (a paid demo was generated from them),
// so nothing here writes `deck_cards`, `deck_locks` or a deck row, and the collection additions are cards that are in no deck.
//
//   - `collection_history`: two entries (an add, then an edit raising one of its cards) through the app's own
//     `applyCollectionChange`, so /collection/history lists them with a live Revert. Cards the player does not own, that
//     no deck holds, that no deck's commander indexes (they never become a "shared card" or a shopping line), and that
//     are none of the unowned buys.
//   - `deck_proxies`: a few cards already in one deck, marked proxy, so /collection/proxies has rows; and Fury on Played
//     (Ashling), the one proxy the landing demo's deck rows draw (a proxy asks nothing of the collection and is never billed).
//   - tokens: three the account holds (two copies each), through the same `applyCollectionChange` as an Add cards sheet's
//     tokens, so Collection's Tokens chip keeps them, each wears its TOKEN tag, and History lists the add. None is a
//     token any deck's cards make, so no deck's token buy box moves.
//   - Played's Maybeboard (`deck_maybe_cards`): three cards Played's commander's page picks that no deck holds and the
//     player does not own, sent from a row's ⋮ (`list`). Nothing in that table moves a count, the analysis or Shopping.
//   - Played's card tags (`deck_card_tags`): two tags on four of its cards, so the grouping well draws By tag and its
//     groups have something to read. Tags never move a count or a grade.
//   The last two are deck-side tables, but neither is `deck_cards`, `deck_locks` nor a deck row.
import { readPrintings, type Sql } from "./catalog";
import { DAY, type Ctx } from "./context";
import type { DeckPlan } from "./decks";
import { ABOUT_DECK_IDS, uuidV5, type DeckRole } from "./rng";

/**
 * THE deck that carries the proxy marks (three cards). Null holds those three back, a role writes them on that deck.
 * Played always carries its own one, `proxyOnPlayed`: Fury, so Played is never this deck (its Shopping total stays the
 * demo's two buys).
 */
export const PROXY_DECK_ROLE: DeckRole | null = "versioned";
export const PROXY_COUNT = 3;
export const HISTORY_ADD_COUNT = 3;
export const TOKEN_COUNT = 3;
export const MAYBE_COUNT = 3;
/** Played's tags, each on two of its cards (`pickTagCards`). */
export const PLAYED_TAGS = ["Win cons", "Pet cards"] as const;

/** Cards of Played to tag: not a basic, not the commander; the first four by oracle id, two per tag. */
export function pickTagCards(rows: ReadonlyMap<string, number>, commander: string, basics: ReadonlySet<string>): [string, string][] {
  const picks = [...rows.keys()].filter((id) => id !== commander && !basics.has(id)).sort().slice(0, PLAYED_TAGS.length * 2);
  return picks.map((id, i) => [id, PLAYED_TAGS[Math.floor(i / 2)]]);
}

/** Cards of one deck to mark proxy: not a basic, not the commander, a single copy; the first by oracle id. */
export function pickProxyCards(rows: ReadonlyMap<string, number>, commander: string, basics: ReadonlySet<string>, count = PROXY_COUNT): string[] {
  return [...rows]
    .filter(([id, n]) => n === 1 && id !== commander && !basics.has(id))
    .map(([id]) => id)
    .sort()
    .slice(0, count);
}

export type ExtrasInput = {
  decks: readonly DeckPlan[];
  basics: ReadonlySet<string>;
  /** Cards the account must never own (the buys, the faces): left out of the history additions. */
  exclude: readonly string[];
  /** The card of Played marked proxy: Ashling's Fury (cast.ts). A proxy asks nothing of the collection, so it is not a buy. */
  proxyOnPlayed: string;
};

export async function writeExtras(ctx: Ctx, input: ExtrasInput): Promise<void> {
  const { sql, viewer } = ctx;
  const commanders = input.decks.map((d) => d.commander.oracleId);
  const inDecks = [...new Set(input.decks.flatMap((d) => [...d.rows.keys()]))];

  // ---- collection history, through the app's own write.
  const candidates = (await sql`select c.oracle_id::text "oracleId", c.name from cards c
    where c.commander_legal and c.layout = 'normal' and c.type_line not like 'Basic%' and c.type_line not like '%Land%'
      and c.type_line not like 'Legendary%' and c.image_uri is not null
      and not exists (select 1 from collection_items ci where ci.user_id = ${viewer} and ci.oracle_id = c.oracle_id)
      and c.oracle_id::text <> all(${[...input.exclude, ...commanders, ...inDecks]})
      and not exists (select 1 from commander_support_cards s where s.oracle_id = c.oracle_id and s.commander_oracle_id::text = any(${commanders}))
      and exists (select 1 from printings p where p.oracle_id = c.oracle_id and p.image_uri is not null and 'nonfoil' = any(p.finishes))
    order by c.oracle_id limit ${HISTORY_ADD_COUNT}`) as { oracleId: string; name: string }[];
  if (candidates.length < HISTORY_ADD_COUNT) throw new Error(`the catalog offers ${candidates.length} cards for the history, not ${HISTORY_ADD_COUNT}`);
  const printings = await readPrintings(sql as unknown as Sql, candidates.map((c) => c.oracleId));
  const items = candidates.map((c) => {
    const p = printings.get(c.oracleId)?.find((x) => x.finishes.includes("nonfoil"));
    if (!p) throw new Error(`no nonfoil printing for ${c.name}`);
    return { oracleId: c.oracleId, setCode: p.setCode, collectorNumber: p.collectorNumber, finish: "nonfoil" as const, scryfallId: p.scryfallId, condition: null, quantity: 1, name: c.name };
  });
  const { applyCollectionChange } = await import("../../../src/lib/collection/write");
  const ids = [uuidV5("history:add"), uuidV5("history:edit")];
  const added = await applyCollectionChange(viewer, { kind: "add", items }, { id: ids[0] });
  if (added.status !== "applied") throw new Error(`the history add was ${added.status}`);
  const [first] = items;
  const edited = await applyCollectionChange(
    viewer,
    { kind: "edit", rows: [{ oracleId: first.oracleId, setCode: first.setCode, collectorNumber: first.collectorNumber, finish: first.finish, quantity: 2, expected: 1 }] },
    { id: ids[1] },
  );
  if (edited.status !== "applied") throw new Error(`the history edit was ${edited.status}`);
  const now = Date.now();
  await sql`update collection_history set created_at = ${new Date(now - 9 * DAY)} where id = ${ids[0]}`;
  await sql`update collection_history set created_at = ${new Date(now - 3 * DAY)} where id = ${ids[1]}`;
  console.log(`history: an add of ${items.length} cards and an edit, held by no deck`);

  // ---- tokens, through the app's own write (an Add with token lines only), dated between the history's two entries.
  const tokenPicks = (await sql`select t.oracle_id::text "oracleId" from tokens t
    where t.layout = 'token'
      and exists (select 1 from token_printings tp where tp.token_oracle_id = t.oracle_id and tp.image_uri is not null)
      and not exists (select 1 from card_tokens ct where ct.token_oracle_id = t.oracle_id
        and ct.card_oracle_id::text = any(${[...inDecks, ...commanders]}))
    order by t.oracle_id limit ${TOKEN_COUNT}`) as { oracleId: string }[];
  if (tokenPicks.length < TOKEN_COUNT) throw new Error(`the catalog offers ${tokenPicks.length} tokens, not ${TOKEN_COUNT}`);
  const tokenId = uuidV5("history:tokens");
  const tokensAdded = await applyCollectionChange(viewer, { kind: "add", items: [], tokenRows: tokenPicks.map((t) => ({ tokenOracleId: t.oracleId, quantity: 2 })) }, { id: tokenId });
  if (tokensAdded.status !== "applied") throw new Error(`the token add was ${tokensAdded.status}`);
  await sql`update collection_history set created_at = ${new Date(now - 6 * DAY)} where id = ${tokenId}`;
  console.log(`tokens: ${tokenPicks.length}, two copies each`);

  // ---- Played's Maybeboard and tags.
  const played = input.decks.find((d) => d.role === "played")!;
  const maybe = (await sql`select s.oracle_id::text "oracleId" from commander_support_cards s join cards c on c.oracle_id = s.oracle_id
    where s.commander_oracle_id = ${played.commander.oracleId} and c.image_uri is not null and c.type_line not like 'Basic%'
      and not exists (select 1 from collection_items ci where ci.user_id = ${viewer} and ci.oracle_id = s.oracle_id)
      and s.oracle_id::text <> all(${[...input.exclude, ...commanders, ...inDecks]})
    order by s.oracle_id limit ${MAYBE_COUNT}`) as { oracleId: string }[];
  if (maybe.length < MAYBE_COUNT) throw new Error(`Played's commander's page offers ${maybe.length} cards for the Maybeboard, not ${MAYBE_COUNT}`);
  for (const [i, m] of maybe.entries()) {
    await sql`insert into deck_maybe_cards (deck_id, oracle_id, source, added_at)
      values (${ABOUT_DECK_IDS.played}, ${m.oracleId}, 'list', ${new Date(now - (i + 2) * DAY)}) on conflict do nothing`;
  }
  const tagged = pickTagCards(played.rows, played.commander.oracleId, input.basics);
  for (const [oracleId, tag] of tagged) {
    await sql`insert into deck_card_tags (deck_id, oracle_id, tag) values (${ABOUT_DECK_IDS.played}, ${oracleId}, ${tag}) on conflict do nothing`;
  }
  console.log(`played: ${maybe.length} on the Maybeboard, ${tagged.length} cards tagged`);

  // ---- proxies: cards already in a deck.
  if (PROXY_DECK_ROLE === "played") throw new Error("the proxy deck is not Played: Played carries Fury alone");
  if (!played.rows.has(input.proxyOnPlayed)) throw new Error("the proxy on Played is not a card of the deck");
  await sql`insert into deck_proxies (deck_id, oracle_id) values (${ABOUT_DECK_IDS.played}, ${input.proxyOnPlayed}) on conflict do nothing`;
  console.log("proxies: 1 on played");
  if (PROXY_DECK_ROLE === null) {
    console.log("proxies: held back (PROXY_DECK_ROLE is null)");
    return;
  }
  const deck = input.decks.find((d) => d.role === PROXY_DECK_ROLE)!;
  const picks = pickProxyCards(deck.rows, deck.commander.oracleId, input.basics);
  for (const oracleId of picks) {
    await sql`insert into deck_proxies (deck_id, oracle_id) values (${ABOUT_DECK_IDS[PROXY_DECK_ROLE]}, ${oracleId}) on conflict do nothing`;
  }
  console.log(`proxies: ${picks.length} on ${PROXY_DECK_ROLE}`);
}
