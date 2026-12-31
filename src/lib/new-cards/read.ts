import { sql } from "drizzle-orm";

import { db } from "../../db";
import { readOwnedPrintings, resolveOwnedPrintings, type OwnedPrinting } from "../collection/owned-printings";
import { loadCompletionPartners } from "../combos/near-miss";
import { loadHiddenIds } from "../commanders/hidden";
import { loadAvailability } from "../decks/availability-query";
import { getRankedList } from "../recs/ranked-list";
import { cardThemes, creatureSubtypes } from "../recs/themes";
import { reportSurvived } from "../sentry/survived";
import { deckThemes, joinedTheme, readDeckCards, type DeckCard, type DeckThemes } from "../swaps/fits";
import { loadCreatureTypes } from "../swaps/gather";
import { loadNewArrivals } from "./arrivals";
import { isFree } from "./line";
import type { Range } from "./range";
import { shapeNewCards, SYNERGY_MIN, type NewCardFace, type NewCardLead, type NewCardsRead } from "./shape";

type CardRow = {
  oracle_id: string; name: string; type_line: string; oracle_text: string | null;
  color_identity: string[] | null; image_uri: string | null; art_crop_uri: string | null;
};
type DeckRow = {
  id: string; name: string; commander_oracle_id: string; partner_oracle_id: string | null;
  commander_names: string[]; commander_types: string[]; identity: string[];
};

/**
 * DECKS FOR YOUR NEW CARDS (`design/design_handoff_the99_new_cards/`): the new cards no deck has taken, each under the one
 * deck it stands out for. No model call. A card's match is a two-card combo or the commander's play data (`shape.ts`).
 *
 * Read when the page opens or its range changes, never with another page. A failure of any read that decides a match throws,
 * and the page draws its failed state; the leads and the art are extras and fail soft.
 */
export async function loadNewCards(userId: string, range: Range, env: NodeJS.ProcessEnv, now: Date = new Date()): Promise<NewCardsRead> {
  const [arrivals, { rows: decks }] = await Promise.all([
    loadNewArrivals(userId, range, now),
    db.execute<DeckRow>(sql`
      select d.id, d.name, d.commander_oracle_id, d.partner_oracle_id,
        array_remove(array[cc.name, pc.name], null) as commander_names,
        array_remove(array[cc.type_line, pc.type_line], null) as commander_types,
        array(select distinct x from unnest(coalesce(cc.color_identity, '{}') || coalesce(pc.color_identity, '{}')) x) as identity
      from decks d
      join cards cc on cc.oracle_id = d.commander_oracle_id
      left join cards pc on pc.oracle_id = d.partner_oracle_id
      where d.user_id = ${userId}`),
  ]);
  const nothing: NewCardsRead = { all: 0, fit: 0, decks: [], leads: [], rest: [], hasDeck: decks.length > 0 };
  if (arrivals.length === 0) return nothing;
  const availability = await loadAvailability(userId, { oracleIds: arrivals.map((a) => a.id) });
  const ids = arrivals.map((a) => a.id).filter((id) => isFree(availability, id));
  if (ids.length === 0) return nothing;

  const idList = sql.param(ids);
  const { rows: cards } = await db.execute<CardRow>(sql`
    select oracle_id, name, type_line, oracle_text, color_identity, image_uri, art_crop_uri
    from cards where oracle_id = any(${idList}::uuid[])`);
  // Only a deck whose colors take one of the cards is read further.
  const open = decks.filter((d) => cards.some((c) => (c.color_identity ?? []).every((x) => d.identity.includes(x))));

  const [deckCards, pieces, synergyRows, parkedRows, creatureTypes, art, leads] = await Promise.all([
    open.length === 0 ? [] as DeckCard[] : readDeckCards(open.map((d) => d.id)),
    // Each card's partners in a two-card combo: a superset, so the full-rule read below runs only for a deck holding one.
    open.length === 0 ? [] : db.execute<{ card: string; piece: string }>(sql`
      select distinct me.oracle_id as card, other.oracle_id as piece
      from spellbook_variant_cards me
      join spellbook_variants v on v.variant_id = me.variant_id and v.card_count = 2 and cardinality(v.requires_template_ids) = 0
      join spellbook_variant_cards other on other.variant_id = me.variant_id and other.oracle_id <> me.oracle_id
      where me.oracle_id = any(${idList}::uuid[])`).then((r) => r.rows),
    open.length === 0 ? [] : db.execute<{ deck_id: string; oracle_id: string; synergy: number | string }>(sql`
      select d.id as deck_id, s.oracle_id, s.synergy
      from decks d
      join commander_support_cards s on s.commander_oracle_id = d.commander_oracle_id
      where d.user_id = ${userId} and d.partner_oracle_id is null
        and s.oracle_id = any(${idList}::uuid[]) and s.synergy >= ${SYNERGY_MIN}
      union all
      select d.id, s.oracle_id, s.synergy
      from decks d
      join commander_pair_support_cards s
        on s.commander_oracle_id = least(d.commander_oracle_id, d.partner_oracle_id)
       and s.partner_oracle_id = greatest(d.commander_oracle_id, d.partner_oracle_id)
      where d.user_id = ${userId} and d.partner_oracle_id is not null
        and s.oracle_id = any(${idList}::uuid[]) and s.synergy >= ${SYNERGY_MIN}
      union all
      -- A pair nobody has data on as a pair: either commander's own figure stands in.
      select d.id, s.oracle_id, max(s.synergy)
      from decks d
      join commander_support_cards s on s.commander_oracle_id in (d.commander_oracle_id, d.partner_oracle_id)
      where d.user_id = ${userId} and d.partner_oracle_id is not null
        and s.oracle_id = any(${idList}::uuid[]) and s.synergy >= ${SYNERGY_MIN}
        and not exists (
          select 1 from commander_pair_support_cards p
          where p.commander_oracle_id = least(d.commander_oracle_id, d.partner_oracle_id)
            and p.partner_oracle_id = greatest(d.commander_oracle_id, d.partner_oracle_id)
        )
      group by d.id, s.oracle_id`).then((r) => r.rows),
    open.length === 0 ? [] : db.execute<{ deck_id: string; oracle_id: string }>(sql`
      select m.deck_id, m.oracle_id from deck_maybe_cards m
      join decks d on d.id = m.deck_id
      where d.user_id = ${userId} and m.oracle_id = any(${idList}::uuid[])`).then((r) => r.rows),
    open.length === 0 ? new Set<string>() : loadCreatureTypes(),
    // Each card as the reader's own copy draws it. Without it, the catalog's art and name.
    readOwnedPrintings(userId, ids).catch((error) => {
      reportSurvived("new-cards.art", error);
      return new Map<string, OwnedPrinting>();
    }),
    loadLeads(userId, cards, env).catch((error) => {
      reportSurvived("new-cards.leads", error);
      return [] as NewCardLead[];
    }),
  ]);

  const byDeck = new Map<string, DeckCard[]>(open.map((d) => [d.id, []]));
  for (const c of deckCards) byDeck.get(c.deck_id)?.push(c);
  const wantedBy = new Map<string, string[]>();
  for (const p of pieces) wantedBy.set(p.piece, [...(wantedBy.get(p.piece) ?? []), p.card]);

  // The deck page's own completion read (its three rules), for the decks holding a partner and the cards that want it.
  const combos = new Map<string, Map<string, NewCardFace>>();
  await Promise.all(open.map(async (d) => {
    const list = byDeck.get(d.id) ?? [];
    const commanders = d.partner_oracle_id ? [d.commander_oracle_id, d.partner_oracle_id] : [d.commander_oracle_id];
    const candidates = [...new Set([...list.map((c) => c.oracle_id), ...commanders].flatMap((id) => wantedBy.get(id) ?? []))];
    if (candidates.length === 0) return;
    const partners = await loadCompletionPartners({
      deckOracleIds: list.map((c) => c.oracle_id),
      commanderOracleIds: commanders,
      candidateOracleIds: candidates,
      knownNames: new Map([...list.map((c) => [c.oracle_id, c.name] as const), ...commanders.map((id, i) => [id, d.commander_names[i]] as const)]),
    });
    combos.set(d.id, new Map([...partners].map(([id, p]) => [id, { id: p.partnerOracleId, name: p.partnerName, image: null }])));
  }));

  // The other piece's picture, for its name's hover preview: the printing its details open, the reader's own copy, else the
  // catalog's. Without it the name still opens the card.
  const partners = [...combos.values()].flatMap((m) => [...m.values()]);
  if (partners.length > 0) {
    const partnerIds = [...new Set(partners.map((p) => p.id))];
    const [owned, catalog] = await Promise.all([
      resolveOwnedPrintings(userId, partnerIds),
      db.execute<{ oracle_id: string; image_uri: string | null }>(sql`
        select oracle_id, image_uri from cards where oracle_id = any(${sql.param(partnerIds)}::uuid[])`)
        .then(({ rows }) => new Map(rows.map((r) => [r.oracle_id, r.image_uri])))
        .catch((error) => {
          reportSurvived("new-cards.partner-art", error);
          return new Map<string, string | null>();
        }),
    ]);
    for (const p of partners) p.image = owned.get(p.id)?.imageUri ?? catalog.get(p.id) ?? null;
  }

  const synergy = new Map<string, Map<string, number>>();
  for (const r of synergyRows) synergy.set(r.deck_id, (synergy.get(r.deck_id) ?? new Map<string, number>()).set(r.oracle_id, Number(r.synergy)));

  const isType = (w: string) => creatureTypes.has(w);
  const facts = new Map(cards.map((c) => [c.oracle_id, c]));
  const typesOf = new Map(open.map((d) => [d.id, d.commander_types]));
  const themes = new Map<string, DeckThemes>();
  const themeOf = (cardId: string, deckId: string) => {
    const c = facts.get(cardId)!;
    let deck = themes.get(deckId);
    if (!deck) themes.set(deckId, deck = deckThemes(byDeck.get(deckId) ?? [], typesOf.get(deckId) ?? [], isType));
    return joinedTheme({ themes: cardThemes({ typeLine: c.type_line, oracleText: c.oracle_text }, isType), subtypes: creatureSubtypes(c.type_line) }, deck);
  };

  return shapeNewCards({
    cards: cards.map((c) => ({
      id: c.oracle_id,
      name: art.get(c.oracle_id)?.printedName ?? c.name,
      image: art.get(c.oracle_id)?.imageUri ?? c.image_uri,
      colors: c.color_identity ?? [],
    })),
    decks: decks.map((d) => ({ id: d.id, name: d.name, commanders: d.commander_names, identity: d.identity })),
    synergy,
    combos,
    themeOf,
    parked: new Set(parkedRows.map((p) => `${p.deck_id}:${p.oracle_id}`)),
    leads: leads.map((l) => ({ ...l, name: art.get(l.id)?.printedName ?? l.name, art: art.get(l.id)?.artCropUri ?? l.art })),
  });
}

/**
 * The new cards that could lead a deck (C5), with the Fit and the page For you gives them. The list is For you's own, so a
 * commander the reader hid, or already leads a deck with, is not here. Asked only when a new card could be one at all: right
 * after a save the scores may still be recomputing, and this read waits for them.
 */
async function loadLeads(userId: string, cards: readonly CardRow[], env: NodeJS.ProcessEnv): Promise<NewCardLead[]> {
  const maybe = new Set(cards.filter((c) => /\blegendary\b/i.test(c.type_line) || /can be your commander/i.test(c.oracle_text ?? "")).map((c) => c.oracle_id));
  if (maybe.size === 0) return [];
  const [{ items }, hidden] = await Promise.all([getRankedList(userId, env), loadHiddenIds(userId)]);
  const hiddenIds = new Set(hidden);
  return items
    .filter((i) => maybe.has(i.oracleId) && !hiddenIds.has(i.oracleId))
    .map((i) => ({ id: i.oracleId, slug: i.slug, name: i.name, art: i.artCropUri, fit: i.score }));
}
