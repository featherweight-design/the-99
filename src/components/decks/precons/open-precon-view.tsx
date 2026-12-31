"use client";

// `/decks/precons/[fileName]` (design table: Route /decks/precons/[fileName]). The precon's list,
// drawn with the deck view's own `DecklistGroup` in its read-only form: the owned dot, card details
// on press and the hover preview stay; nothing edits. Ownership is a count, never a verdict, and the
// bar is neutral at every share. R4 §6: List (the default) or Card view, through the deck page's own
// well, stored per browser apart from the deck page's choice.

import Link from "next/link";
import { BuyPrecon } from "../../stores/buy-precon";
import { preconsCopy, preconDate } from "../../../lib/copy/precons";
import { cardTypeGroup, groupByCardType, type DeckDetailCard } from "../../../lib/decks/grouping";
import { notLegalFlag } from "../../../lib/cards/not-legal";
import { NotLegalKeySample } from "../../cards/not-legal-mark";
import { deckNoticesCopy } from "../../../lib/copy/notices";
import type { OpenPrecon, OpenPreconCard } from "../../../lib/precons/open-read";
import { WUBRG_COLOR } from "../../../lib/collection/browse";
import { toSibling, type Sibling } from "../../cards/card-detail-context";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { PendingReporter } from "../../shell/pending-reporter";
import { EmptyCollectionBand } from "./empty-collection-band";
import { CommanderThumb } from "../../ui/commander-thumb";
import { DecklistGroup } from "../decklist-group";
import { HoverPreviewProvider } from "../hover-preview";
import { StartPrecon } from "./start-precon";
import { LinkDeckButton, UnlinkPrecon } from "./precon-link-dialogs";
import { DECK_VIEWS, isDeckView } from "../group-toggle";
import { ReadOnlyCardTile } from "../read-only-card-tile";
import { BasicsLine, commanderNote, groupOwned } from "../read-only-list";
import { FoilMark } from "../../cards/foil-mark";
import { KEY_BOX, MarkKey } from "../mark-key";
import { OwnershipDot } from "../../ui/ownership-dot";
import { socialCopy } from "../../../lib/copy/social";
import { cardMarkCopy } from "../../../lib/copy/card-mark";
import { foilMarkCopy } from "../../../lib/copy/foil-mark";
import { useStoredView } from "../../ui/use-stored-view";
import { ViewToggle } from "../../ui/view-toggle";
import { useState } from "react";
import { CopyLines } from "../../copy-lines";
import { mirrorUrl } from "../../../lib/url/mirror";
import { EditionSwitch } from "./edition-switch";
import { PreconPriceBlock } from "./precon-price";
import { PreconAlertDialog } from "./precon-alert";
import { deckPriceKey } from "../../../lib/precons/price-key";
import type { EditionPrices } from "../../../lib/precons/price-view";
import { PreconOverview } from "./precon-overview";
import type { PreconOverview as PreconOverviewData } from "../../../lib/precons/overview-read";
import { parseEdition, type PreconEdition } from "../../../lib/precons/edition";
import { useLiveQuery } from "../../../lib/commanders/live-query";
import type { UnmatchedLine } from "../../../lib/announcements/early-list";
import { EarlyBand, UnmatchedGroup, type EarlyBandContent } from "./early-list-parts";
import type { UpgradePanel } from "../../../lib/precons/upgrade/run";
import { UpgradeEntry } from "./upgrade/upgrade-entry";

/** The open precon's view, kept apart from the deck page's (`the99:deck-view`): one is a reading
 *  choice, the other a building one. List is the default and what the server draws, so no cookie. */
export const PRECON_OPEN_VIEW_KEY = "the99:precons:openView";

const copy = preconsCopy;
type Loaded = Extract<OpenPrecon, { kind: "precon" }>;
/** A card as the page draws it: its copies summed across the printings the feed lists, and how many
 *  of those printings there are (a basic's arts, G-R4-2). */
type ByCard = OpenPreconCard & { arts: number };

function toDetail(c: OpenPreconCard): DeckDetailCard {
  return {
    oracleId: c.oracleId,
    name: c.name,
    typeLine: c.typeLine,
    cardTypeGroup: cardTypeGroup(c.typeLine),
    role: "other",
    cmc: 0,
    owned: c.owned,
    quantity: c.quantity,
    auto: false,
    printedName: null,
    printedSetCode: c.printing ? c.printing.label.split(" ")[0] : null,
    printedCollectorNumber: c.printing ? c.printing.label.split(" ").slice(1).join(" ") : null,
    // Every copy foil: the label says so, since a Collector's Edition can share its plain edition's printing.
    printedFoil: c.foil > 0 && c.foil === c.quantity,
    manaCost: c.manaCost ?? undefined,
    layout: c.layout,
    // `preconArt`: the precon's printing where the catalog has it, as the thumbs and card details.
    imageUri: c.imageUri,
    // A card banned since the box shipped draws the `!` (banned mark handoff, C1), by the one rule.
    ...notLegalFlag({ commanderLegal: c.legal, unreleased: c.unreleased, layout: c.layout, typeLine: c.typeLine }),
  };
}

/**
 * One entry per card. The feed lists a card once per printing (in practice, a precon's basics in
 * several arts), so two rows share an oracle id: they are one card here, with their copies summed
 * and the first printing named, and so one row, one React key and one card-details pick.
 */
export function byCard(cards: OpenPreconCard[]): ByCard[] {
  const merged = new Map<string, ByCard>();
  for (const c of cards) {
    const seen = merged.get(c.oracleId);
    merged.set(c.oracleId, seen ? { ...seen, quantity: seen.quantity + c.quantity, foil: seen.foil + c.foil, arts: seen.arts + 1 } : { ...c, arts: 1 });
  }
  return [...merged.values()];
}

export function OpenPreconView({ precon, fromNew, edition: initialEdition = "regular", overview = null, upgrade = null, early = null, buy = false, prices = null, pushOn = false }: {
  /** The box's price at the reader's store by edition; null (not listed there, or the switch is off) keeps the store search line. */
  prices?: EditionPrices | null;
  /** Whether an alert's news also reaches this reader as a push. */
  pushOn?: boolean;
  precon: Loaded;
  /**
   * An early decklist (announcements STATES 3.3): view-only, so no Start, no Link a deck and no Overview; its dashed
   * band, and its unmatched lines as a last group (G3). Its cards carry no printing, so no row shows a SET number.
   */
  /** Draw the store's "Buy the deck" line (Set release R14), on with RELEASE_ENABLED. Never on an early list. */
  buy?: boolean;
  early?: (EarlyBandContent & {
    unmatched: readonly UnmatchedLine[];
    /** Head commanders the catalog cannot match yet: named, drawn with no art, and no color identity claimed. */
    unknownCommanders?: readonly string[];
  }) | null;
  /** The precon's pre-written Overview (`loadPreconOverview`); null draws no block (small items 5). */
  overview?: PreconOverviewData | null;
  /** Upgrade this precon's panel (`readUpgrade`), present only while the reader's switch is on and something can be upgraded toward (E3, E4); null draws no row. */
  upgrade?: UpgradePanel | null;
  fromNew: boolean;
  /** The edition the URL named (`?edition=collector`); Regular when the precon has no Collector's Edition. */
  edition?: PreconEdition;
}) {
  const { row } = precon;
  const [storedView, storeView] = useStoredView(PRECON_OPEN_VIEW_KEY, isDeckView);
  const view = storedView ?? "list";
  const card = view === "card";
  const [chosen, setChosen] = useState<PreconEdition>(initialEdition);
  // The URL names the edition, and a navigation to another edition of this precon keeps this view
  // mounted with its first props, so the live address is read on every render and a change of
  // edition re-seeds the choice during render, before the stale edition can paint.
  const liveEditions = new URLSearchParams(useLiveQuery(initialEdition === "collector" ? "edition=collector" : "")).getAll("edition");
  // All values, as the server hands them over: a repeated `edition` is Regular on both sides.
  const liveEdition = parseEdition(liveEditions.length > 1 ? liveEditions : liveEditions[0]);
  const [seenEdition, setSeenEdition] = useState(liveEdition);
  if (liveEdition !== seenEdition) {
    setSeenEdition(liveEdition);
    setChosen(liveEdition);
  }
  const edition: PreconEdition = precon.collector ? chosen : "regular";
  const price = prices?.[edition] ?? null;
  const [alerting, setAlerting] = useState(false);
  const pickEdition = (next: PreconEdition) => {
    // Only `edition` is this page's to write; Regular, the default, is its absence.
    const live = new URLSearchParams(window.location.search);
    live.delete("edition");
    if (next === "collector") live.set("edition", "collector");
    const qs = live.toString();
    mirrorUrl(qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    setChosen(next);
  };
  // The Collector's Edition is the same list in its own printings and finish: only the art, the
  // SET number and the foil move, and the counts, ownership and groups stay as they are.
  const cards = byCard(edition === "collector" && precon.collector ? precon.collector.cards : precon.cards);
  const commanders = cards.filter((c) => c.isCommander);
  // The head's thumbs follow the edition too: a commander's art is its chosen edition's printing.
  const editionArt = new Map(commanders.map((c) => [c.oracleId, c.imageUri]));
  const headCommanders = row.commanders.map((c) => ({ ...c, imageUri: editionArt.get(c.oracleId) ?? c.imageUri }));
  // D5: the Overview modal's band is the first head commander with a crop, in the shown edition's printing.
  const headBand = row.commanders.map((c) => commanders.find((k) => k.oracleId === c.oracleId)?.artCropUri ?? null).find((u) => u !== null) ?? null;
  const body = cards.filter((c) => !c.isCommander);
  const basics = body.filter((c) => c.basic);
  const listed = body.filter((c) => !c.basic);
  const total = cards.reduce((n, c) => n + c.quantity, 0);
  const bodyCount = body.reduce((n, c) => n + c.quantity, 0);
  // An early list's unmatched lines are copies it lists too (its last group), so the pair line counts them: a commander
  // the catalog cannot match yet among them is a commander, not the body.
  const unknown = new Set(early?.unknownCommanders ?? []);
  const unknownNames = new Set(headCommanders.filter((c) => unknown.has(c.oracleId)).map((c) => c.name));
  const unmatchedCopies = (early?.unmatched ?? []).reduce((n, l) => n + l.count, 0);
  const unmatchedBody = (early?.unmatched ?? []).reduce((n, l) => n + (unknownNames.has(l.name) ? 0 : l.count), 0);
  const headPair = (early ? headCommanders.length : commanders.length) === 2;
  // An identity is known only when every commander's is: never "C" for a commander the catalog has not got.
  const identityKnown = unknown.size === 0;
  const basicCopies = basics.reduce((n, c) => n + c.quantity, 0);
  const share = row.of === 0 ? 0 : row.owned / row.of;
  const groups = groupByCardType(listed.map((c) => ({ ...c, cardTypeGroup: cardTypeGroup(c.typeLine) })));
  // Card details page through the cards in display order. In Card view the basics are tiles too, at
  // the foot of Lands (or last, with no Lands), so they join the run there; a tile missing from it
  // would open with no Prev/Next.
  const hasLands = groups.some(([label]) => label === "Lands");
  const basicCards = card ? basics.map(toSibling) : [];
  const siblings: Sibling[] = [
    ...commanders.map(toSibling),
    ...groups.flatMap(([label, g]) => [...g.map(toSibling), ...(label === "Lands" ? basicCards : [])]),
    ...(hasLands ? [] : basicCards),
  ];
  // The foil key follows the cards in view, exactly as the deck's marks do: a precon is a closed set, so the entry says what
  // the tiles or rows below draw (every copy of a card the box holds is foil). Card view draws it over art only (the film's own
  // rule) and counts the basics, which are tiles there; List view draws it on every such row (it replaced the printed `· foil`,
  // which needed no art) and its basics are one line of text, so they are left out. A touch reader has no tooltip, so the key is
  // what says what the glint means.
  const allFoil = (c: { foil: number; quantity: number }) => c.foil > 0 && c.foil === c.quantity;
  const foilInView = card
    ? [...commanders, ...groups.flatMap(([, g]) => g), ...basics].some((c) => c.imageUri && allFoil(c))
    : [...commanders, ...groups.flatMap(([, g]) => g)].some(allFoil);
  // A card banned since the box shipped draws the `!` on its row and tile, so the key glosses it while one is listed.
  const notLegalInView = [...commanders, ...groups.flatMap(([, g]) => g)].some(
    (c) => notLegalFlag({ commanderLegal: c.legal, unreleased: c.unreleased, layout: c.layout, typeLine: c.typeLine }).notLegal,
  );
  const ident = !identityKnown ? "" : row.identity.length > 0 ? row.identity.join("") : "C";
  const linked = row.built.filter((b) => b.linked);
  const linkDeck = (className: string) => (
    <LinkDeckButton fileName={row.fileName} preconName={row.name} of={row.of} decks={precon.decks} className={className} />
  );
  // Card details view the precon's own printing on every open, paging included, owned or not
  // (`viewPrintings`), and offer no pick (O6): the provider's deck printings with no deck.
  const printingPicks = Object.fromEntries(
    cards.flatMap((c) => (c.printing ? [[c.oracleId, { setCode: c.printing.setCode, collectorNumber: c.printing.collectorNumber }]] : [])),
  );
  const viewPrintings = Object.fromEntries(
    cards.flatMap((c) => (c.printing ? [[c.oracleId, {
      setCode: c.printing.setCode, collectorNumber: c.printing.collectorNumber,
      scryfallId: c.printing.scryfallId, imageUri: c.printing.imageUri, backImageUri: c.printing.backImageUri,
      // The box's finish, the tile's rule: its foil animates in card details, and a plain box card stays plain over
      // the reader's own foil copy (Hugh, 2026-10-28).
      finish: allFoil(c) ? ("foil" as const) : ("nonfoil" as const),
    }]] : [])),
  );

  return (
    <CardDetailProvider deckPrintingPicks={printingPicks} viewPrintings={viewPrintings}>
      <div className="pb-[96px]">
        <header className="flex flex-col gap-[12px] border-x-0 border-t-0 border-b-[1px] border-solid border-b-[color:var(--border)] p-[12px_16px_14px] md:p-[16px_22px_18px]">
          {/* An early list's back link is the board's 24px press (`.z-bk`); the precon page's is unchanged. */}
          <Link href={fromNew ? "/decks/precons?from=new" : "/decks/precons"} className={`font-mono text-[11px] text-[color:var(--fg-faint)] no-underline${early ? " flex min-h-[24px] items-center self-start" : ""}`}>
            {fromNew ? copy.open.backNew : copy.open.back}
            <PendingReporter href="/decks/precons" />
          </Link>
          <div className="flex items-start gap-[12px]">
            <div className="flex flex-none gap-[6px]">
              {headCommanders.map((c) => (
                <span key={c.oracleId}>
                  <CommanderThumb imageUri={c.imageUri} colorIdentity={unknown.has(c.oracleId) ? null : c.colorIdentity} size="early" className="md:hidden" />
                  <CommanderThumb imageUri={c.imageUri} colorIdentity={unknown.has(c.oracleId) ? null : c.colorIdentity} size="earlyWide" className="hidden md:block" />
                </span>
              ))}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{early ? copy.early.eyebrow : copy.open.eyebrow}</span>
              <h1 className="m-0 font-display text-[22px] font-normal leading-[1.15] text-[color:var(--fg)] md:text-[26px]">{row.name}</h1>
              <span className="text-[13.5px] text-[color:var(--fg-body)]">{row.commanders.map((c) => c.name).join(" + ")}</span>
              <span className="flex items-center gap-[6px] font-mono text-[11px] text-[color:var(--fg-faint)]">
                {identityKnown && (
                  <span aria-hidden className="flex gap-[3px]">
                    {(row.identity.length > 0 ? row.identity : ["C"]).map((c) => (
                      <span key={c} className="h-[10px] w-[10px] rounded-full" style={{ background: c === "C" ? "var(--fg-faint)" : WUBRG_COLOR[c] }} />
                    ))}
                  </span>
                )}
                {copy.open.meta(ident, row.setCode, precon.setName, row.releaseDate ? preconDate(row.releaseDate) : "")}
              </span>
              {/* Set release R14: the store's sealed search for this deck. Not on an early list (not on sale yet). */}
              {buy && !early && !price && <span className="pt-[2px]"><BuyPrecon query={row.name} /></span>}
            </div>
            {/* R3 K7: a ghost beside Start at 900; docked beside it at 390, inside Start's dock. An early list has neither. */}
            {!early && linkDeck("hidden h-[40px] flex-none rounded-[8px] px-[16px] text-[13px] md:inline-flex md:items-center")}
            {!early && <StartPrecon
              row={row}
              cards={total}
              body={bodyCount}
              illegal={[...new Set(cards.filter((c) => !c.legal && !c.unreleased && !c.isCommander).map((c) => c.name))]}
              dockSummary={linked[0] ? copy.link.linked.dock(row.name, linked[0].deckName) : undefined}
              dockBeside={linkDeck("h-[48px] min-w-0 flex-1 rounded-[10px] px-[12px] text-[13px]")}
              // The chosen edition's own box and its own added date (a Collector's Edition add is its own entry).
              addedOn={edition === "collector" && precon.collector ? precon.collector.addedOn : precon.addedOn}
              addFileName={edition === "collector" && precon.collector ? precon.collector.fileName : row.fileName}
            />}
          </div>

          {precon.collector && (
            <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[6px]">
              <EditionSwitch edition={edition} onEdition={pickEdition} />
              {edition === "collector" && (
                <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{copy.open.edition.collectorNote}</p>
              )}
            </div>
          )}
          {price && !early && <PreconPriceBlock deck={row.name} price={price} onAlert={() => setAlerting(true)} />}
          {/* Where the edition switch would sit: an early list has no Collector's Edition. */}
          {early && <EarlyBand lead={early.lead} tail={early.tail} postUrl={early.postUrl} />}
          {!precon.hasCollection && <EmptyCollectionBand />}
          <section aria-label={`${copy.open.ownLead} ${copy.open.own(row.owned, row.of)} ${copy.open.ownTail}`} className="flex flex-col gap-[8px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[11px_13px] md:p-[12px_16px]">
            <p className="m-0 flex flex-wrap items-baseline gap-x-[6px] text-[14px] text-[color:var(--fg-body)]">
              {copy.open.ownLead}
              <span className="font-mono text-[15px] font-semibold text-[color:var(--fg)]">{copy.open.own(row.owned, row.of)}</span>
              {copy.open.ownTail}
            </p>
            <div aria-hidden className="h-[3px] rounded-[2px] bg-[color:var(--border-strong)]">
              <div className="anim-grow-x origin-left h-full rounded-[2px] bg-[color:var(--fg-muted)]" style={{ width: `${Math.round(share * 100)}%` }} />
            </div>
            {/* R3 K8, K16: a linked deck first, with Unlink beside it, whatever the collection; then
                the decks that only share, in R2's words, which need a collection to be read (L2). */}
            {linked.map((b) => (
              <div key={b.deckId} className="flex items-center justify-between gap-[10px]">
                <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.link.linked.preconSentence(b.deckName, b.shared, row.of)}</p>
                <UnlinkPrecon deckId={b.deckId} deckName={b.deckName} fileName={row.fileName} preconName={row.name} />
              </div>
            ))}
            {precon.hasCollection && row.built.filter((b) => !b.linked).map((b) => (
              <p key={b.deckId} className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">
                {b.sameCommanders ? copy.open.builtSame(b.deckName, b.shared, row.commanders.length === 2) : copy.open.builtAny(b.deckName, b.shared)}
              </p>
            ))}
            {/* The edition switch already names the twin; the line stays only where no switch is drawn. */}
            {row.twinName && !precon.collector && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.open.twin(row.twinName)}</p>}
            {row.unmapped > 0 && (
              <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{early ? copy.early.unmapped(row.unmapped) : copy.open.unmapped(row.unmapped, total)}</p>
            )}
            {headPair && (
              <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{copy.open.pair(bodyCount + unmatchedBody, total + unmatchedCopies)}</p>
            )}
          </section>
          {overview ? (
            <PreconOverview
              overview={overview}
              preconName={row.name}
              commanderId={row.commanders[0]?.oracleId ?? null}
              commanderArt={headBand}
              listArt={new Map(cards.map((c) => [c.oracleId, { name: c.name, imageUri: c.imageUri }]))}
            />
          ) : null}
          {upgrade && !early && (
            <UpgradeEntry
              start={{
                row,
                cards: total,
                body: bodyCount,
                illegal: [...new Set(cards.filter((c) => !c.legal && !c.unreleased && !c.isCommander).map((c) => c.name))],
                addedOn: edition === "collector" && precon.collector ? precon.collector.addedOn : precon.addedOn,
                addFileName: edition === "collector" && precon.collector ? precon.collector.fileName : row.fileName,
              }}
              fileName={row.fileName}
              precon={row.name}
              panel={upgrade}
              art={new Map(cards.map((c) => [c.oracleId, c.imageUri ?? null]))}
            />
          )}
          {/* The switch sits at the right end of the list-note line, under everything that must not
              move between views (STATES must-not). */}
          <div className="flex items-center justify-between gap-[12px]">
            <p className="m-0 min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:hidden">{copy.open.listNotePhone}</p>
            <p className="m-0 hidden min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:block">
              {early ? (card ? copy.early.listNoteCard : copy.early.listNote) : card ? copy.open.listNoteCard : copy.open.listNote}
            </p>
            <ViewToggle options={DECK_VIEWS} value={view} onChange={storeView} />
          </div>
        </header>

        {alerting && prices && price && (
          <PreconAlertDialog deck={{ key: deckPriceKey(row.setCode, row.name), name: row.name }} prices={prices} initial={edition} pushOn={pushOn} onClose={() => setAlerting(false)} />
        )}
        {/* The key: the owned dot every row and tile draws, foil while one is in view, and the `!` while a listed card
            is not legal, in the house key box on Collection's grid. A friend's deck draws the same entries, foil aside. */}
        <div className="px-[16px] pt-[10px] md:px-[26px]">
          <div className={KEY_BOX}>
            <MarkKey
              phoneColumns={2}
              marks={[
                { id: "owned", sample: <OwnershipDot owned committed={false} size={9} />, word: socialCopy.friendDeck.keyOwned },
                { id: "not-owned", sample: <OwnershipDot owned={false} committed={false} size={9} />, word: socialCopy.friendDeck.keyNotOwned },
                ...(foilInView ? [{ id: "foil", sample: <FoilMark finish="foil" silent />, word: foilMarkCopy.key }] : []),
                ...(notLegalInView ? [{ id: "notLegal", sample: <NotLegalKeySample />, word: deckNoticesCopy.card.key }] : []),
              ]}
              regionAria={cardMarkCopy.keyRegionAria}
            />
          </div>
        </div>
        {/* No gap: each group carries its own bottom margin. */}
        <HoverPreviewProvider className="flex flex-col px-[16px] py-[12px] md:px-[26px] md:py-[14px]">
          {/* `deckId` is empty: a read-only row calls no deck action, which is all it is read for. */}
          {/* An early list whose commander the catalog cannot match yet has none here: it is in the last group. */}
          {commanders.length > 0 && <DecklistGroup
            readOnly
            deckId=""
            view={view}
            label={commanders.length === 1 ? copy.group.commander : copy.group.commanders}
            cards={commanders.map(toDetail)}
            siblings={siblings}
            note={commanderNote(commanders)}
            noteColor="var(--fg-muted)"
            newestAsOf={null}
          />}
          {groups.map(([label, group]) => {
            const o = groupOwned(group);
            const lands = label === "Lands";
            const note = <CopyLines lines={[copy.group.own(o.owned, o.of), lands && basicCopies > 0 ? copy.group.basics(basicCopies) : null]} sep=" · " />;
            return (
              <DecklistGroup
                key={label}
                readOnly
                deckId=""
                view={view}
                label={label}
                cards={group.map(toDetail)}
                siblings={siblings}
                note={note}
                noteColor="var(--fg-muted)"
                newestAsOf={null}
                // The basics are listed under Lands and counted in its figure (O2), never as rows.
                footer={lands && basics.length > 0 && !card ? <BasicsLine basics={basics} /> : null}
                footerCount={lands ? basicCopies : 0}
                cardTail={lands && card ? <BasicTiles basics={basics} siblings={siblings} /> : null}
              />
            );
          })}
          {!hasLands && basics.length > 0 && (card ? (
            <ul className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 md:grid-cols-[repeat(auto-fill,minmax(178px,1fr))] md:gap-[20px]">
              <BasicTiles basics={basics} siblings={siblings} />
            </ul>
          ) : <BasicsLine basics={basics} />)}
          {early && <UnmatchedGroup lines={early.unmatched} />}
        </HoverPreviewProvider>
      </div>
    </CardDetailProvider>
  );
}

/** Card view's basics: one dashed tile per name, after the other lands (R4 §6). */
function BasicTiles({ basics, siblings }: { basics: ByCard[]; siblings: readonly Sibling[] }) {
  return (
    <>
      {basics.map((b) => <ReadOnlyCardTile key={b.oracleId} card={toDetail(b)} siblings={siblings} basic={{ arts: b.arts }} />)}
    </>
  );
}
