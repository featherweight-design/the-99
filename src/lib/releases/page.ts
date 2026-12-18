// Set release: the release page's read (handoff R1–R8, readiness C9–C18). One read per reader and day, cached by the
// route under the reader's tag. `asOf` is the day the page is drawn for: today for a reader, the pinned stage for the
// admin preview (R17, C7), so every stage-dependent choice (release day vs day 14, the stage line, the story's next
// piece) reads it and never the clock.
//
// Every block reuses a shipped read: the set grid (`loadSetGrid`, cells and prices in the reader's store), the precon
// list, Lore's out weeks, friends' spares. Only the release-day fits and the new legends are new (`fits.ts`).

import { sql } from "drizzle-orm";
import { db } from "../../db";
import { releaseCopy as c } from "../copy/release";
import { canLeadADeck } from "../decks/commander-picker";
import { newSetFitsQuery, type NewSetFitRow } from "../feed/new-set-fits";
import { LORE_ARCS } from "../lore/arcs";
import { publishAt } from "../lore/schedule";
import { loadPreconList } from "../precons/list-read";
import type { PreconRow } from "../precons/list";
import { readOutWeeks } from "../public/lore";
import { loadSetGrid, type PrintingPriceRow, type SetGrid } from "../sets/read";
import { loadSetDeckFits } from "../sets/deck-fits";
import { indexFiguresOf, placeCells, type Cell } from "../sets/completion";
import { loadFriendSpares, type FriendSpare } from "../social/spares";
import type { Store } from "../stores/rows";
import type { ThirdPartyName } from "../person-name/brand";
import type { ReleaseThemeId } from "./themes";
import { compareNames } from "../person-name";
import { loadReleaseColourFits, releaseLegendsQuery, type ReleaseDeckFits, type ReleaseLegendRow } from "./fits";
import type { ReleaseRecord } from "./records";
import { captureServerError } from "../sentry/capture";

type Reader = Pick<typeof db, "execute">;

/** Cells a deck's box draws: six from md, three on a phone (the component hides past three), then "N more in the set". */
export const RELEASE_DECK_CELLS = 6;
export const RELEASE_DECK_CELLS_PHONE = 3;

export type HeroCard = { oracleId: string; name: string; image: string; art: string | null };
/** `more`: the main set's fits past the six cells drawn from md; `morePhone`: past the three a phone draws. */
export type ReleaseDeck = { id: string; name: string; commander: string; cells: Cell[]; more: number; morePhone: number };
export type ReleaseFriend = { publicId: string; name: ThirdPartyName; art: string | null; spares: number };
export type ReleaseStoryPiece = { n: number; of: number; href: string; title: string; arc: string };
export type ReleaseView = {
  code: string;
  name: string;
  decksName: string;
  /** The release's look (R12): the hero wears it. */
  theme: ReleaseThemeId;
  iconSvgUri: string | null;
  /** Release day ("colours") or from `edhrecOn` ("edhrec"): C13, by date. */
  fit: "colours" | "edhrec";
  stage: string;
  line: string;
  date: string;
  /** The day EDHREC picks arrive, formatted ("Feb 19"). */
  edhrecOn: string;
  /** Left side, headliner, right side; the hero is left out when any is missing from the catalog. */
  hero: [HeroCard, HeroCard, HeroCard] | null;
  decks: ReleaseDeck[];
  commanders: Cell[];
  precons: PreconRow[];
  story: { url: string; pieces: ReleaseStoryPiece[]; next: string | null };
  yourSet: { owned: number; of: number };
  /** Every card of the release, for the friends' spares read the route makes outside the cache (`loadReleaseFriends`). */
  oracleIds: string[];
  /** The release's prices in the reader's store, by printing, as the set page reads them. */
  prices: PrintingPriceRow[];
  newestAsOf: string | null;
};

const DAY_MS = 86_400_000;
const utcDay = (d: Date) => d.toISOString().slice(0, 10);
const dayOf = (day: string) => new Date(`${day}T00:00:00Z`);
/** `2027-02-05` -> `Feb 5, 2027` (UTC: a street date is a calendar day, not an instant). */
export const longDate = (day: string) => dayOf(day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** `2027-02-19` -> `Feb 19`. */
export const shortDate = (day: string) => dayOf(day).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Release day vs day 14 (C13): by date, `asOf` on or after the record's `edhrecOn`. */
export const fitModeOn = (record: ReleaseRecord, asOf: Date): "colours" | "edhrec" => (utcDay(asOf) >= record.edhrecOn ? "edhrec" : "colours");

/** The hero's stage line: out today, since yesterday, or N days. */
export function stageLine(record: ReleaseRecord, asOf: Date): string {
  const days = Math.max(0, Math.round((dayOf(utcDay(asOf)).getTime() - dayOf(record.streetDate).getTime()) / DAY_MS));
  return days === 0 ? c.stage.outToday : c.stage.outSince(days);
}

export type DeckInfo = { id: string; name: string; commander: string };

/**
 * Each deck's box from its fit cards (oracle ids, best first) and the release's cells. A card with no cell (the grid
 * has no printing of it yet) is skipped. A deck with nothing to draw drops out (R4). Decks in `order` (Last played).
 * "More" counts what the link's page will show and the box does not: `linked` is the deck's fits as the main set's page
 * filters them (`?deck=`: colour fits before `edhrecOn`, C12; EDHREC's rule after), less the cells drawn.
 */
export function deckBoxes(
  order: readonly DeckInfo[], fits: ReadonlyMap<string, readonly string[]>, cellOf: (oracleId: string) => Cell | null,
  linked: ReadonlyMap<string, ReadonlySet<string>>,
): ReleaseDeck[] {
  return order.flatMap((d) => {
    const cells = (fits.get(d.id) ?? []).map(cellOf).filter((x): x is Cell => x !== null);
    if (cells.length === 0) return [];
    const shown = cells.slice(0, RELEASE_DECK_CELLS);
    const there = linked.get(d.id) ?? new Set<string>();
    const past = (n: number) => Math.max(0, there.size - cells.slice(0, n).filter((x) => there.has(x.oracleId)).length);
    return [{ id: d.id, name: d.name, commander: d.commander, cells: shown, more: past(RELEASE_DECK_CELLS), morePhone: past(RELEASE_DECK_CELLS_PHONE) }];
  });
}

export type ReleaseCells = { all: Cell[]; byOracle: Map<string, Cell>; byScryfall: Map<string, Cell>; codeOf: Map<string, string> };

/**
 * The release's grids (main code first) into cells, with a lookup by oracle id (the first grid's printing, its main
 * printing before a variant), by printing, and each printing's code.
 */
export function releaseCells(grids: readonly SetGrid[]): ReleaseCells {
  const out: ReleaseCells = { all: [], byOracle: new Map(), byScryfall: new Map(), codeOf: new Map() };
  for (const g of grids) {
    for (const cell of placeCells(g.printings, g.holdings, g.picks)) {
      out.all.push(cell);
      out.byScryfall.set(cell.scryfallId, cell);
      out.codeOf.set(cell.scryfallId, g.set.code);
      const held = out.byOracle.get(cell.oracleId);
      if (!held || (held.isVariant && !cell.isVariant && out.codeOf.get(held.scryfallId) === g.set.code)) out.byOracle.set(cell.oracleId, cell);
    }
  }
  return out;
}

/** EDHREC's `newcards` rows into each deck's oracle ids, by rank then name (R4: EDHREC's order). */
export function edhrecFits(rows: readonly NewSetFitRow[]): Map<string, string[]> {
  const byDeck = new Map<string, { id: string; rank: number; name: string }[]>();
  for (const r of rows) {
    const list = byDeck.get(r.deck_id) ?? [];
    if (!list.some((x) => x.id === r.oracle_id)) list.push({ id: r.oracle_id, rank: Number(r.rank), name: r.name });
    byDeck.set(r.deck_id, list);
  }
  return new Map([...byDeck].map(([deck, list]) => [deck, list.sort((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((x) => x.id)]));
}

/** Release-day fits into each deck's oracle ids, in `foldReleaseFits`' order. */
export const colourFits = (decks: readonly ReleaseDeckFits[]): Map<string, string[]> => new Map(decks.map((d) => [d.deckId, d.cards.map((x) => x.oracleId)]));

/** Friends' spares from the release, one row per friend, most spares first, then name. */
export function friendRows(spares: readonly FriendSpare[]): ReleaseFriend[] {
  const by = new Map<string, ReleaseFriend>();
  for (const s of spares) {
    const f = by.get(s.friend.publicId) ?? { publicId: s.friend.publicId, name: s.friend.displayName, art: s.friend.commander?.artCropUri ?? null, spares: 0 };
    f.spares += s.spare;
    by.set(s.friend.publicId, f);
  }
  return [...by.values()].sort((a, b) => b.spares - a.spares || compareNames(a.name, b.name));
}

/** The arc's out pieces and the next one's date (C16), only with Lore on. */
export function storyPieces(arcId: string | null, out: ReadonlyMap<string, ReadonlyMap<number, { slug: string | null }>>, asOf: Date): { pieces: ReleaseStoryPiece[]; next: string | null } {
  const arc = arcId ? LORE_ARCS.find((a) => a.id === arcId) : undefined;
  if (!arc) return { pieces: [], next: null };
  const weeks = out.get(arc.id) ?? new Map();
  const pieces = arc.weeks.flatMap((w, i): ReleaseStoryPiece[] => {
    const slug = weeks.get(i + 1)?.slug;
    return slug ? [{ n: i + 1, of: arc.weeks.length, href: `/lore/${slug}`, title: w.label, arc: arc.name }] : [];
  });
  const upcoming = arc.weeks.map((_, i) => publishAt(arc, i + 1)).find((at) => at > asOf);
  return { pieces, next: pieces.length > 0 && upcoming ? shortDate(utcDay(upcoming)) : null };
}

/**
 * Friends with spares from the release (R8). Read on every request, apart from the cached page: a friend's spares change
 * without touching this reader's cache tag. A failed read leaves the block out and is reported.
 */
export async function loadReleaseFriends(userId: string, oracleIds: readonly string[]): Promise<ReleaseFriend[]> {
  try {
    return friendRows(await loadFriendSpares(userId, oracleIds));
  } catch (error) {
    captureServerError("release-friends", error);
    return [];
  }
}

type DeckRow = { id: string; name: string; commander: string | null };
export type HeroRow = { set_code: string; collector_number: string; oracle_id: string; name: string; image: string | null; art: string | null };

/** The reader's decks with each commander's name, in Last played order (the Decks page's default sort), then name. */
function decksQuery(userId: string) {
  return sql`select d.id, d.name, c.name as commander
    from decks d left join cards c on c.oracle_id = d.commander_oracle_id
    where d.user_id = ${userId}
    order by (select max(dg.played_at) from deck_games dg where dg.deck_id = d.id) desc nulls last, lower(d.name), d.id`;
}

/** The hero's three printings (left side, headliner, right side), as the catalog has them. */
export function heroQuery(record: ReleaseRecord) {
  const picks = [record.hero.sides[0], record.hero.headliner, record.hero.sides[1]];
  const rows = sql.join(picks.map((p) => sql`(${p.set}::text, ${p.number}::text)`), sql`, `);
  return sql`select pr.set_code, pr.collector_number, c.oracle_id, c.name, coalesce(pr.image_uri, c.image_uri) as image,
      coalesce(pr.art_crop_uri, c.art_crop_uri) as art
    from (values ${rows}) as h(set_code, num)
    join printings pr on pr.set_code = h.set_code and pr.collector_number = h.num
    join cards c on c.oracle_id = pr.oracle_id`;
}

/** Left side, headliner, right side; null when any is missing from the catalog or has no picture. */
export function heroCards(record: ReleaseRecord, rows: readonly HeroRow[]): [HeroCard, HeroCard, HeroCard] | null {
  const hero = [record.hero.sides[0], record.hero.headliner, record.hero.sides[1]].map((pick) => {
    const row = rows.find((h) => h.set_code === pick.set && h.collector_number === pick.number);
    return row?.image ? { oracleId: row.oracle_id, name: row.name, image: row.image, art: row.art } : null;
  });
  return hero.every((h) => h !== null) ? (hero as [HeroCard, HeroCard, HeroCard]) : null;
}

const rowsOf = async <T,>(q: Reader, query: ReturnType<typeof sql>) => (await q.execute(query) as unknown as { rows: T[] }).rows;

/**
 * The page's data, or null when the main set is not in the catalog yet (the route 404s, C9). Reads the reader's own
 * decks, collection and friends; writes nothing.
 */
export async function loadReleasePage(
  userId: string, record: ReleaseRecord, asOf: Date, store: Store, env: NodeJS.ProcessEnv, q: Reader = db,
): Promise<ReleaseView | null> {
  const fit = fitModeOn(record, asOf);
  const [grids, deckRows, heroRows, legendRows, fitIds, setFits, precons, out] = await Promise.all([
    Promise.all(record.codes.map((code) => loadSetGrid(userId, code, store))),
    rowsOf<DeckRow>(q, decksQuery(userId)),
    rowsOf<HeroRow>(q, heroQuery(record)),
    rowsOf<ReleaseLegendRow>(q, releaseLegendsQuery(record.codes)),
    fit === "edhrec"
      ? rowsOf<NewSetFitRow>(q, newSetFitsQuery(userId, record.codes)).then(edhrecFits)
      : loadReleaseColourFits(userId, record.codes, q).then(colourFits),
    // What the main set's page shows under `?deck=` from day 14 (EDHREC's rule); before, the colour fits (C12).
    fit === "edhrec" ? loadSetDeckFits(userId, record.code, q) : Promise.resolve(null),
    loadPreconList(userId).then((l) => l.rows),
    env.LORE_ENABLED === "true" ? readOutWeeks(asOf) : Promise.resolve(new Map()),
  ]);
  const main = grids[0];
  if (!main) return null;
  const present = grids.filter((g): g is SetGrid => g !== null);
  const cells = releaseCells(present);
  const mainOracles = new Set(cells.all.filter((x) => cells.codeOf.get(x.scryfallId) === main.set.code).map((x) => x.oracleId));
  const linked = new Map(setFits
    ? setFits.map((f) => [f.id, new Set(f.fits)])
    : [...fitIds].map(([deck, ids]) => [deck, new Set(ids.filter((id) => mainOracles.has(id)))]));
  const decks = deckBoxes(
    deckRows.map((d) => ({ id: d.id, name: d.name, commander: d.commander ?? d.name })),
    fitIds, (id) => cells.byOracle.get(id) ?? null, linked,
  );
  const commanders = legendRows
    .filter((r) => canLeadADeck({ commanderLegal: r.commander_legal, typeLine: r.type_line, oracleText: r.oracle_text, manaCost: r.mana_cost, layout: r.layout }))
    .map((r) => cells.byScryfall.get(r.scryfall_id) ?? cells.byOracle.get(r.oracle_id) ?? null)
    .filter((x): x is Cell => x !== null);
  const codes = new Set(record.codes);
  const setPrecons = precons.filter((p) => codes.has(p.setCode.toLowerCase()));
  const mainCells = cells.all.filter((x) => cells.codeOf.get(x.scryfallId) === main.set.code);
  const figures = indexFiguresOf(mainCells, main.set.baseSetSize);
  const hero = heroCards(record, heroRows);
  const newest = present.map((g) => g.newestAsOf).filter((x): x is string => x !== null).sort().at(-1) ?? null;
  return {
    code: record.code,
    name: record.name,
    decksName: record.decksName,
    theme: record.theme,
    iconSvgUri: main.set.iconSvgUri,
    fit,
    stage: stageLine(record, asOf),
    line: c.heroLine(figures.baseSetSize ?? mainCells.length, decks.length),
    date: c.heroDate(longDate(record.streetDate)),
    edhrecOn: shortDate(record.edhrecOn),
    hero,
    decks,
    commanders,
    precons: setPrecons,
    story: { url: record.storyUrl, ...storyPieces(record.loreArc, out, asOf) },
    yourSet: { owned: figures.owned, of: figures.baseSetSize ?? mainCells.length },
    oracleIds: [...new Set(cells.all.map((x) => x.oracleId))],
    prices: present.flatMap((g) => g.prices),
    newestAsOf: newest,
  };
}
