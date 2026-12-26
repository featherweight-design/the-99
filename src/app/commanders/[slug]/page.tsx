import { notFound, redirect } from "next/navigation";
import { requireUserId } from "../../../lib/auth";
import { scoreOneCommander } from "../../../lib/recs/recommend";
import { loadFreePool, rankFree } from "../../../lib/recs/free-ranking";
import type { PoolCard } from "../../../lib/recs/score";
import { rankAmongShown, shownRows } from "../../../lib/commanders/shown-rows";
import { resolveCommanderSlug } from "../../../lib/discovery/resolve-slug";
import { loadHiddenIds } from "../../../lib/commanders/hidden";
import { resolveOwnedPrintings, withOwnedCardArt } from "../../../lib/collection/owned-printings";
import { getRankedList } from "../../../lib/recs/ranked-list";
import { isSchemaLagError } from "../../../lib/recs/store";
import { CommanderDetail } from "../../../components/commanders/detail";
import { readCommanderProse } from "../../../lib/prose/read";
import { strategyIdeasEnabled } from "../../../lib/commander-strategies/flag";
import { readDecksRunning } from "../../../lib/commander-strategies/deck";
import { readCommanderStrategies, strategiesView, strategyCardIds } from "../../../lib/commander-strategies/read";
import { readSynergyCards } from "./synergy-read";
import { loadAvailability } from "../../../lib/decks/availability-query";
import { withAvailability, type Availability } from "../../../lib/decks/availability";
import { loadPrices } from "../../../lib/decks/price-query";
import type { RoleName, RoleCard } from "../../../lib/recs/score";
import { withChainArt } from "../../../lib/cards/chain-art";
import { loadOpeningArt } from "../../../lib/cards/opening-printing";
import { requestFlags } from "../../../lib/flags/request";
import { readerStoreForPage } from "../../../lib/stores/preference";
import { reportSurvived } from "../../../lib/sentry/survived";

export default async function CommanderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ avail?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const userId = await requireUserId();
  // The list links here carrying the mode it ranked in. Without it a commander
  // ranked against the free pool opened a page scored against everything owned,
  // and the two screens disagreed about the same commander's fit by whatever
  // the player has sleeved.
  const requested = query.avail === "free" ? "free" : "all";
  // The reader's resolved switches, once for the whole render: the rank, the free ranking and the
  // score all count roles by its `LABEL_ROLE_COUNTS_ENABLED`, so the page agrees with the list.
  const env = await requestFlags(userId);
  // The reader's store (store choice) prices the synergy cards' buy tags and picks the printing an unowned one opens on.
  // Started here, read beside the scoring; it never rejects (Mana Pool when unreadable).
  const storeRead = readerStoreForPage(userId);

  // Only the requested commander is scored — the page used to rank the whole
  // candidate set to render one.
  let found = await resolveCommanderSlug(userId, slug, env);
  if (!found) notFound();
  // A HIDDEN COMMANDER HAS NO RANK, in either mode: no list draws it. Its page opens all the same,
  // canonical, with nothing below re-ranking it.
  const hidden = found.hidden;
  // The two re-ranks below index `getRankedList`, which still holds hidden rows (slug assignment shares
  // them); the lists the reader clicked from do not, so each counts only the shown rows. Read once, and
  // only when one of them runs, and not at all when the resolver's fallback already read them.
  let hiddenIds: Promise<ReadonlySet<string>> | undefined = found.hiddenIds && Promise.resolve(found.hiddenIds);
  // Guarded as the resolver's own read is: a deploy ahead of its migration has no hidden rows to read,
  // which is the same as none hidden. Anything else is a real failure and still throws.
  const readHiddenIds = () =>
    (hiddenIds ??= loadHiddenIds(userId).then(
      (ids) => new Set(ids),
      (err: unknown) => {
        if (!isSchemaLagError(err)) throw err;
        return new Set<string>();
      },
    ));
  if (found.anyDegraded && !hidden) {
    // The persisted ranks came from an outage-era compute, so the rank shown beside
    // a freshly-scored commander would disagree with the list. Refresh the rank
    // only — matched by oracleId, because a recompute can reassign this slug to a
    // different commander (duplicate names take rank-order suffixes) and the URL
    // belongs to whichever commander the persisted row named.
    const [{ items }, ids] = await Promise.all([getRankedList(userId, env), readHiddenIds()]);
    const idx = items.findIndex((i) => i.oracleId === found!.oracleId);
    if (idx !== -1) found = { ...found, ...rankAmongShown(items, idx, ids), anyDegraded: false };
  }

  // Both halves of the free mode or neither. The rank and the score have to come
  // off the same pool, so anything that stops the free ranking being computed —
  // an unreadable availability rollup, or a canonical list that no longer names
  // this commander — drops the whole page back to the canonical mode rather
  // than pairing a free score with a rank from the other list.
  let avail: "all" | "free" = "all";
  let pool: PoolCard[] | undefined;
  // A hidden commander draws the canonical mode, with no rank: there is no free rank to pair a free score
  // with while it is hidden. Rendered, NOT redirected: pressing Hide on a `?avail=free` page re-renders this
  // route inside the action's response, and a redirect there would refuse the action or navigate away.
  // A built commander draws the canonical mode too: no list ranks it, in either mode.
  if (requested === "free" && !hidden && !found.built) {
    const [{ items: ranked }, ids] = await Promise.all([getRankedList(userId, env), readHiddenIds()]);
    // Only what the list shows is re-ranked, as `loadCommanderRankings` does, so a hidden row ahead of this one
    // takes no free place either.
    const items = shownRows(ranked, ids);
    const free = await rankFree(userId, items, undefined, env);
    const idx = free.ok ? free.items.findIndex((i) => i.oracleId === found!.oracleId) : -1;

    // A commander the free ranking READ CLEANLY and does not hold is not a
    // failure of this page: it is the mode's own answer, now that free mode
    // lists from the free pool. Its own card is sleeved, so there is no free
    // rank to pair a free score with and there never will be until a deck gives
    // it back. The URL is sent to the mode the page is actually going to draw,
    // rather than left saying `free` over a canonical score — which is the state
    // the list can no longer link to, and which a bookmark otherwise reaches.
    //
    // `free.ok` is what keeps this off the outage path. There the free read
    // failed, the fallback is transient, and stripping the parameter would throw
    // away the reader's stated intent on a condition that clears by itself.
    if (free.ok && idx === -1) redirect(`/commanders/${slug}`);

    // Already loaded and memoised by the ranking above, so this is a map read.
    const freePool = idx === -1 ? null : await loadFreePool(userId);
    if (freePool) {
      avail = "free";
      pool = freePool;
      found = { ...found, rank: idx + 1 };
    }
  }

  const scored = await scoreOneCommander(userId, found.oracleId, slug, pool, env);
  if (!scored) notFound();
  // The head of this page is the row's own link target, so it draws what the row drew: a
  // row captioned with the copy the reader owns leading to a page headed with the oracle
  // name and another printing's art is the mismatch, arriving one click later. ONE oracle
  // id, so the lookup is a single-row read rather than the lane's whole list. The page's
  // card rows take their owned art further down, in one read beside the claims.
  const [commander] = await withOwnedCardArt(userId, [scored]);

  // Derive the oracle ids of owned cards that Role Coverage already covers.
  // Exclusion rule: an owned card drawn in any role list does not appear in the
  // synergy panel a second time. Unowned role staples are NOT excluded — they
  // have no presence elsewhere on the page and the player still needs to see them.
  const coveredOracleIds = Object.values(commander.roleCards)
    .flat()
    .map((rc) => rc.oracleId);

  // One explicit primary-key lookup: scoreOneCommander and readSynergyCards both go to
  // commander_support_cards. The strategies read the same header row for themselves, so the
  // paragraph still stands in Why this commander when their read fails.
  const [synergyRead, prose, stored] = await Promise.all([
    // With images: each synergy row previews its card, and card details is the other half of that row.
    readSynergyCards(userId, [commander.oracleId], coveredOracleIds, true),
    readCommanderProse(commander.oracleId),
    // Fail-soft: without it the page is what it is with the switch off, the sentence back in Why this commander.
    strategyIdeasEnabled(env)
      ? readCommanderStrategies(userId, commander.oracleId).catch((error) => {
        reportSurvived("commander.strategies", error);
        return null;
      })
      : null,
  ]);
  const strategyCards = strategyCardIds(stored);
  const unownedIds = [...new Set([...synergyRead, ...strategyCards].filter((c) => !c.owned).map((c) => c.oracleId))];
  // ONE claim read for the whole page, off-decklist vantage — there is no
  // current deck here to exclude, so every figure is the unexcluded one — and
  // narrowed to the cards the page draws. Every surface reads it: Role Coverage's
  // chips, the synergy panel's slot and the strategies' cards.
  //
  // Never cached, and not for want of a key: a claim is point-in-time by
  // contract. Another deck can commit between this read and the reader's next
  // click, which is why nothing on this page authorizes a write.
  //
  // TWO INDEPENDENT READS, TOGETHER. Neither needs the other's answer, and run
  // in sequence they added a database round trip to every commander response —
  // the deck page already pairs the same two.
  //
  // Both FAIL-SOFT, as every other availability-bearing route is: `/collection`
  // and the deck page both catch this claim read. Enrichment must not take a
  // commander's page down with it — an empty map means every card reads null,
  // which is already the no-marker path, and an absent price draws a bare `buy`,
  // which `BuyTag` already handles.
  //
  // The price read is narrowed to the UNOWNED synergy and strategy ids: Role Coverage is built
  // from the owned pool and has nothing to buy (ruling 6). `loadPrices` rather
  // than a hand-rolled join, because it already encodes foil-only, sold-out and
  // never-stocked, and a second expression of those rules would drift from it
  // one round at a time.
  //
  // ROLE COVERAGE DRAWS THE COPY THE READER OWNS (Hugh, 2026-10-05): its cards' neighbor plates drew
  // nothing while the card details drew the owned printing. One read over the role cards (all owned:
  // Role Coverage is built from the owned pool), beside the other two, carrying the art and the name
  // printed on it together. The same read also carries the owned synergy and strategy cards' art, which `withChainArt` overlays below.
  // Fail-soft through `resolveOwnedPrintings`: a failed read keeps what was there.
  const store = await storeRead;
  const [availability, { prices, newestAsOf }, ownedArt, openingArt, strategyDecks] = await Promise.all([
    loadAvailability(userId, {
      oracleIds: [...new Set([...coveredOracleIds, ...[...synergyRead, ...strategyCards].map((c) => c.oracleId)])],
    }).catch((error) => {
      reportSurvived("commander.availability", error);
      return new Map<string, Availability>();
    }),
    loadPrices(unownedIds, [], [], store).catch((error) => {
      reportSurvived("commander.prices", error);
      return {
      prices: new Map(),
      newestAsOf: null,
    };
    }),
    // ONE owned-printing read for the role cards and the owned synergy and strategy cards: the same heavy join, each id once.
    resolveOwnedPrintings(userId, [...new Set([...coveredOracleIds, ...[...synergyRead, ...strategyCards].filter((c) => c.owned).map((c) => c.oracleId)])]),
    // The cards they do not own open on the printing `loadOpeningArt` picks, the one card details opens.
    loadOpeningArt(unownedIds, store),
    // Which deck each strategy's Use it there names. Fail-soft: without it the cards draw no such line.
    readDecksRunning(userId, commander.oracleId, strategyCards.map((c) => c.oracleId)).catch((error) => {
      reportSurvived("commander.strategy-decks", error);
      return [];
    }),
  ]);
  // The printing the player owns for the cards they own, which is the one card details opens, else the opening one.
  const art = new Map([...openingArt, ...[...ownedArt].flatMap(([id, p]) => (p.imageUri ? [[id, p.imageUri] as const] : []))]);
  const synergyCards = withChainArt(synergyRead, art);

  const synergyWithClaims = withAvailability(synergyCards, availability).map((c) => ({
    ...c,
    price: prices.get(c.oracleId) ?? null,
  }));

  const withClaims = {
    ...commander,
    roleCards: Object.fromEntries(
      Object.entries(commander.roleCards).map(([role, cards]) => [
        role,
        withAvailability(cards, availability).map((c) => ({
          ...c,
          imageUri: ownedArt.get(c.oracleId)?.imageUri ?? null,
          printedName: ownedArt.get(c.oracleId)?.printedName ?? null,
        })),
      ]),
    ) as Record<RoleName, RoleCard[]>,
  };

  return (
    <CommanderDetail
      commander={withClaims}
      rank={found.rank}
      isBestFit={found.rank === 1}
      hidden={hidden}
      avail={avail}
      synergyCards={synergyWithClaims}
      newestAsOf={newestAsOf}
      prose={prose}
      strategies={stored && strategiesView(stored, { art, availability, prices })}
      strategyDecks={strategyDecks}
    />
  );
}
