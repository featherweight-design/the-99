/**
 * The top-off list's two server-side additions (top-off refresh, 2026-12-19, handoff
 * `design_handoff_the99_top_off_refresh`, READINESS clarifications 1 and 3).
 *
 * 1. Each candidate's ROLE, which group the list draws it in (T2). Read here, in one batched statement over the
 *    candidate ids, rather than by widening `readSynergyCards`: that read is cached and shared with `/commanders`, which
 *    has no use for oracle text. The role is the plain classifier off the card's cast face (`primaryRole` on
 *    `castFaceText`), the way Consider shelves an EDHREC pick (`shelfRoleOf` falls back to `role`), so the two lists
 *    agree about a card.
 * 2. The deck's MAYBEBOARD cards that the commander's EDHREC pool does not carry (T1). The Maybeboard group shows every
 *    legal card on the box that is not in the deck, and a card the player shortlisted by hand is often not one EDHREC
 *    ranks. They join the pool as candidates with no synergy or inclusion figure, so `orderBySynergy`'s null-last rule
 *    puts them after the pool's own Maybeboard cards. They are NOT in `topOffAllowList`: the bulk controls plan only the
 *    ranked pool, and a shortlist is picked by hand.
 */
import { inArray } from "drizzle-orm";
import { db } from "../../db";
import { cards } from "../../db/schema";
import { cardFacet, castFaceText } from "../cards/facet";
import { primaryRole } from "../recs/roles";
import type { TopOffCandidate } from "./last-slots";
import type { MaybeCard } from "./maybe-read";
import type { TopOffRole } from "./top-off-groups";

export type TopOffCardRow = {
  oracleId: string;
  typeLine: string;
  oracleText: string | null;
  keywords: string[];
  layout: string | null;
  colorIdentity: string[];
  commanderLegal: boolean;
};

/** The rows both additions need, for every id in one statement. A failed read is the caller's to catch. */
export async function readTopOffCardRows(oracleIds: readonly string[]): Promise<TopOffCardRow[]> {
  if (oracleIds.length === 0) return [];
  return db.select({
    oracleId: cards.oracleId,
    typeLine: cards.typeLine,
    oracleText: cards.oracleText,
    keywords: cards.keywords,
    layout: cards.layout,
    colorIdentity: cards.colorIdentity,
    commanderLegal: cards.commanderLegal,
  }).from(cards).where(inArray(cards.oracleId, [...new Set(oracleIds)]));
}

/** A card's one role, off its cast face: a land-backed modal spell is not ramp. */
export function topOffRoleOf(row: Pick<TopOffCardRow, "typeLine" | "oracleText" | "keywords" | "layout">): TopOffRole {
  return primaryRole({ typeLine: row.typeLine, oracleText: castFaceText(row.oracleText, row.layout ?? "normal"), keywords: row.keywords });
}

export function topOffRoles(rows: readonly TopOffCardRow[] | null): ReadonlyMap<string, TopOffRole> | null {
  return rows ? new Map(rows.map((r) => [r.oracleId, topOffRoleOf(r)])) : null;
}

/**
 * The Maybeboard cards the pool lacks, as candidates. Left out: a card already in the deck or already in the pool, a card
 * not legal in Commander (the box draws its `!`; the list has nothing to offer it for), and a card outside the deck's
 * colour identity, which the commit would refuse (`validateCardForDeck`). A card the rows read did not return is left
 * out too: with no identity there is no way to know the commit would take it. So is a card the catalog does not mark
 * legal in Commander (a preview not yet released among them).
 */
export function maybeExtras(args: {
  maybe: readonly MaybeCard[];
  poolIds: ReadonlySet<string>;
  inDeckOracleIds: ReadonlySet<string>;
  rows: readonly TopOffCardRow[] | null;
  deckIdentity: readonly string[];
}): TopOffCandidate[] {
  if (!args.rows) return [];
  const byId = new Map(args.rows.map((r) => [r.oracleId, r]));
  const identity = new Set(args.deckIdentity);
  return args.maybe.flatMap((m) => {
    if (m.notLegal || args.poolIds.has(m.oracleId) || args.inDeckOracleIds.has(m.oracleId)) return [];
    const row = byId.get(m.oracleId);
    // `commander_legal` itself, not only the box's `notLegal` mark: that mark is left off a previewed card and other
    // cardboard on purpose, and the commit (`validateCardForDeck`) refuses them all, which would fail the whole pass.
    if (!row || !row.commanderLegal || !row.colorIdentity.every((c) => identity.has(c))) return [];
    const typeLine = m.typeLine ?? row.typeLine;
    return [{
      oracleId: m.oracleId,
      name: m.name,
      typeLine,
      facet: cardFacet(typeLine),
      inclusionPct: null,
      synergyPts: null,
      imageUri: m.imageUri,
      owned: m.owned,
      committedTo: null,
      availability: null,
      price: null,
      manaCost: m.manaCost,
    }];
  });
}
