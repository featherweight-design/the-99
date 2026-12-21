// /collection/proxies — the list.
//
// READ-ONLY by ruling. A row belongs to several decks and the sheet's control is
// per deck, so unmarking happens in the deck, reached by the deck names on each
// row. The alternative — a trailing cluster of N unmark controls per row — puts
// state-changing targets in a list whose job is to be read, where a mis-tap
// silently puts a deck back on the shopping list.

"use client";

import { faceCosts } from "../../lib/cards/faces";
import Link from "next/link";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { CardDetailTrigger, CardSet } from "../cards/card-detail-provider";
import { CostPips } from "../ui/cost-pips";
import { ACTION_SIZE, GhostButton, PrimaryButton } from "../ui/button";
import { formatCents, priceOf, priceState, provenanceForm } from "../../lib/decks/price";
import { proxyCopy } from "../../lib/copy/proxies";
import { NotLegalMark } from "../cards/not-legal-mark";
import { notLegalSpoken } from "../../lib/cards/not-legal";
import type { ProxyRow } from "../../lib/decks/proxy-list";
import { HoverPreviewProvider } from "./hover-preview";
import { STORE_INFO, type StoreInfo } from "../../lib/stores/info";
import { ArtLayer } from "../ui/art-layer";
import { ViewToggle } from "../ui/view-toggle";
import { useStoredView } from "../ui/use-stored-view";
import { DECK_VIEWS, isDeckView, type DeckView } from "./group-toggle";
import { PROXY_VIEW_COOKIE } from "../ui/view-cookie";
import { NinetyNineFan } from "./ninety-nine-fan";

/** The two states that carry a real amount. `soldOut` does not: its figure is a
 *  last-known price for something nobody is selling. */
const costableState = (state: ReturnType<typeof priceState> | undefined) =>
  state === "priced" || state === "foilOnly";

function Empty({ hasDecks }: { hasDecks: boolean }) {
  // Two branches naming two different preconditions. An empty state that names
  // the wrong one sends the reader somewhere that cannot help them.
  const c = proxyCopy.empty;
  return (
    <div className="px-[14px] pt-[24px] pb-[28px] text-center">
      <div className="mb-[14px] flex justify-center"><NinetyNineFan /></div>
      <p className="font-display font-semibold text-[18px] m-0" style={{ color: "var(--fg)" }}>
        {hasDecks ? c.heading : c.noDecksHeading}
      </p>
      <p
        className="text-[13.5px] leading-[1.6] mt-[8px] mx-auto mb-[16px] max-w-[320px]"
        style={{ color: "var(--fg-body)" }}
      >
        {hasDecks ? c.body : c.noDecksBody}
      </p>
      {/* Ghost where the act lives elsewhere, filled where there genuinely IS
          one next act — a player with no decks has exactly one. */}
      {hasDecks ? (
        <GhostButton href="/decks" className={ACTION_SIZE}>{c.action}</GhostButton>
      ) : (
        <PrimaryButton href="/decks" className={ACTION_SIZE}>{c.noDecksAction}</PrimaryButton>
      )}
    </div>
  );
}

export function ProxyListView({
  rows,
  newestAsOf,
  hasDecks,
  hasCollection,
  store = STORE_INFO.manapool,
  storedView: cookieView = null,
}: {
  rows: ProxyRow[];
  /** The store the figures are from (store preference). */
  store?: StoreInfo;
  /** The newest run in the price table — what `priceState` compares each row's
   *  own `asOf` against to tell live stock from a frozen last-known figure. */
  newestAsOf: Date | null;
  hasDecks: boolean;
  hasCollection: boolean;
  /** The view this browser stored, as the page read it from `PROXY_VIEW_COOKIE`: the server draws it, so no first-paint flash. */
  storedView?: DeckView | null;
}) {
  const deckCount = new Set(rows.flatMap((r) => r.decks.map((d) => d.id))).size;
  // 3.7: lines or tiles, the deck page's own two answers and toggle, remembered under this page's own key.
  const [storedView, chooseView] = useStoredView(PROXY_VIEW_KEY, isDeckView, { cookie: PROXY_VIEW_COOKIE, serverValue: cookieView });
  const view = storedView ?? "list";
  // Each row's STATE, via the app's own rule rather than a null check: a card
  // can be priced, foil-only at a different figure, sold out with a frozen
  // price, or never stocked at all, and only the first belongs in a total.
  const states = new Map(rows.map((r) => [r.oracleId, priceState(r.price, newestAsOf)]));
  // COSTABLE, not `priced`. `costToComplete` states the shared rule: a foil-only
  // card is genuinely for sale and contributes at its foil price, while a
  // sold-out one contributes nothing — its row is a last-known figure for
  // something nobody is selling, and quoting it puts a number in a total the
  // reader cannot spend.
  const costable = rows.filter((r) => r.price && costableState(states.get(r.oracleId)));
  const total = costable.reduce(
    (n, r) => n + (r.price ? priceOf(r.price, states.get(r.oracleId)!) ?? 0 : 0),
    0,
  );
  // The non-costable states are DIFFERENT facts and the copy says so. `absent`
  // covers TWO of them — no price row at all, and a live row whose three price
  // columns are all null — so the presence of the fact is what tells them apart.
  // Folded together, an existing ManaPool row was made to claim it had never
  // been stocked.
  const soldOut = rows.filter((r) => states.get(r.oracleId) === "soldOut").length;
  // Only Mana Pool's feed keeps a history, so only there is a card with no row "never stocked". At another store
  // (store preference) every card it does not price has simply no price from it, and says so.
  const history = store.id === "manapool";
  const neverStocked = history
    ? rows.filter((r) => states.get(r.oracleId) === "absent" && !r.price).length
    : 0;
  const noFigure = history ? 0 : rows.filter((r) => states.get(r.oracleId) === "absent").length;
  // TABLE-level staleness, which row-to-row comparison cannot see: when the
  // newest run itself is old, every figure here is current relative to the
  // others and out of date against the shop. Disclosed once, beside the total,
  // exactly as the price strip does it.
  const provenance = newestAsOf ? provenanceForm(newestAsOf, new Date()) : null;

  return (
    // A SECTION, not a `main`: the shell already renders one around every route,
    // and a nested main landmark is invalid — it exposes two ambiguous main
    // regions to a screen reader.
    //
    // Centred from `md` at its existing max width (Hugh's ruling, #1222 follow-up —
    // reverses R2's left anchor, which started "What you're printing" under the Proxies
    // tab). The way back is the place head's Cards tab above it, which is why the
    // breadcrumb is gone.
    <section className="mx-auto w-full max-w-[900px] px-[16px] py-[20px] md:px-[34px] md:py-[28px]">
      <div className="flex items-center gap-[12px]">
        <h1 className="font-display text-[24px] md:text-[28px]" style={{ color: "var(--fg)" }}>
          {proxyCopy.page.title}
        </h1>
        {rows.length > 0 ? <ViewToggle options={DECK_VIEWS} value={view} onChange={chooseView} className="ml-auto flex-none" /> : null}
      </div>

      {rows.length === 0 ? (
        <Empty hasDecks={hasDecks} />
      ) : (
        <>
          <p className="mt-[4px] mb-[14px] text-[13px]" style={{ color: "var(--fg-muted)" }}>
            {hasCollection
              ? proxyCopy.page.subtitleWithCollection(rows.length, deckCount)
              : proxyCopy.page.subtitle(rows.length, deckCount)}
          </p>

          {/* The money, and it ALWAYS states its own gap: a bare total would
              quietly cover fewer cards than the list above it. */}
          <div
            className="rounded-[10px] px-[12px] py-[10px] mb-[14px]"
            style={{ background: "var(--surface-rail)" }}
          >
            <span className="font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
              {proxyCopy.cost.label}
            </span>{" "}
            <span className="font-mono text-[13px]" style={{ color: "var(--fg)" }}>
              {costable.length > 0 ? formatCents(total) : proxyCopy.cost.noneCostable}
            </span>{" "}
            {costable.length > 0 && rows.length > 1 && (
              <span className="font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
                {proxyCopy.cost.line(costable.length, rows.length)}
              </span>
            )}
            {/* The caveat, which is what makes the gap above it legible: a
                figure that covers 7 of 9 has to say WHY the other two are out,
                and "never stocked" is not the same fact as "sold out". This list
                can only tell the first — a card with no price row at all — so it
                says that one and nothing it cannot stand behind. */}
            {neverStocked > 0 && (
              <span className="ml-[6px] font-mono text-[11px]" style={{ color: "var(--fg-locked)" }}>
                {proxyCopy.cost.unpriced(neverStocked)}
              </span>
            )}
            {noFigure > 0 && (
              <span className="ml-[6px] font-mono text-[11px]" style={{ color: "var(--fg-locked)" }}>
                {proxyCopy.cost.noFigure(noFigure, store.name)}
              </span>
            )}
            {soldOut > 0 && (
              <span className="ml-[6px] font-mono text-[11px]" style={{ color: "var(--fg-locked)" }}>
                {proxyCopy.cost.soldOut(soldOut)}
              </span>
            )}
            {provenance?.behind && (
              // Whole or not at all: "Prices as of" stranded at a line end reads as a broken sentence.
              <span className="ml-[6px] whitespace-nowrap font-mono text-[11px]" style={{ color: "var(--fg-locked)" }}>
                {proxyCopy.cost.stale(provenance.when)}
              </span>
            )}
          </div>

          <CardDetailProvider>
            <CardSet cards={rows}>
            <HoverPreviewProvider>
            {view === "card" ? (
              // 3.7 tiles: the card at card shape, its name, its decks and the figure, in the deck page's tile grid.
              <ul className="m-0 grid list-none grid-cols-2 gap-[12px] p-0 md:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] md:gap-[18px]">
                {rows.map((row) => (
                  <li key={row.oracleId} className="relative flex min-w-0 flex-col gap-[7px]">
                    <CardDetailTrigger oracleId={row.oracleId} name={row.name} imageUri={row.imageUri} preview ariaLabel={proxyCopy.row.cardAria(`${row.name}${notLegalSpoken(row.notLegal)}`)}
                      className="relative block aspect-[63/88] w-full overflow-hidden rounded-[7px] shadow-[0_8px_18px_-8px_rgba(0,0,0,.6)] [border:1px_solid_var(--border-strong)] transition-transform hover:-translate-y-[2px]">
                      {row.imageUri ? <ArtLayer src={row.imageUri} /> : null}
                    </CardDetailTrigger>
                    <span className="flex min-w-0 items-baseline justify-between gap-[8px]">
                      <span className="flex min-w-0 items-center gap-[6px]">
                        <span className="truncate text-[12.5px] font-medium" style={{ color: "var(--fg)" }}>{row.name}</span>
                        {row.notLegal ? <NotLegalMark /> : null}
                      </span>
                      <Figure row={row} state={states.get(row.oracleId)} />
                    </span>
                    <Decks row={row} />
                  </li>
                ))}
              </ul>
            ) : (
            // 3.7 lines: one box of hairline rows, each led by its card at card shape (the cut rows' thumb, larger).
            <ul className="m-0 list-none overflow-hidden rounded-[12px] p-0" style={{ border: "1px solid var(--border)", background: "var(--surface)" }}>
              {rows.map((row) => (
                <li
                  key={row.oracleId}
                  className="relative flex items-center gap-[12px] px-[12px] py-[10px] min-h-[44px] [&+li]:border-t [&+li]:border-solid [&+li]:border-t-[color:var(--border)] hover:bg-[color:var(--elevated)] transition-colors md:gap-[14px] md:px-[16px]"
                >
                  <span aria-hidden className="relative h-[47px] w-[34px] flex-none overflow-hidden rounded-[4px] [border:1px_solid_var(--border-strong)]" style={{ background: "var(--surface-raised)" }}>
                    {row.imageUri ? <ArtLayer src={row.imageUri} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-baseline gap-[8px]">
                      <CardDetailTrigger
                        oracleId={row.oracleId}
                        name={row.name}
                        imageUri={row.imageUri}
                        preview
                        ariaLabel={proxyCopy.row.cardAria(`${row.name}${notLegalSpoken(row.notLegal)}`)}
                        className="min-w-0 truncate text-left text-[13.5px] font-medium after:absolute after:inset-0 after:content-['']"
                      >
                        {row.name}
                      </CardDetailTrigger>
                      {/* Above the name's stretched press, so the mark's own tooltip takes the hover (as the deck chips do). */}
                      {row.notLegal ? <span className="relative z-[1] self-center"><NotLegalMark ground="--surface" /></span> : null}
                      {(row.setCode || row.rarity) && (
                        <span className="hidden flex-none font-mono text-[10px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)] md:inline">
                          {[row.setCode, row.rarity].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                    <Decks row={row} />
                  </span>
                  {faceCosts(row.manaCost).length > 0 && <CostPips cost={row.manaCost} allFaces spoken />}
                  <Figure row={row} state={states.get(row.oracleId)} />
                </li>
              ))}
            </ul>
            )}
            </HoverPreviewProvider>
            </CardSet>
          </CardDetailProvider>
        </>
      )}
    </section>
  );
}

/** 3.7: the Proxies page's own view key (lines or tiles), apart from the deck page's. */
const PROXY_VIEW_KEY = "the99:proxy-view";

/**
 * 3.7 R2: the row's decks as chips, one per deck, so a card proxied in several reads as several (Hugh, 2026-12-02: names
 * run together as plain text). The commander plate (ruling 3) leads them. Past `DECK_CHIPS` the rest fold into `+N`,
 * which names them on hover (a native title; nothing opens on touch).
 */
const DECK_CHIPS = 2;
function Decks({ row }: { row: ProxyRow }) {
  const shown = row.decks.slice(0, DECK_CHIPS);
  const rest = row.decks.slice(DECK_CHIPS);
  const chip = "relative z-[1] inline-flex h-[22px] max-w-full items-center rounded-full px-[9px] font-mono text-[10.5px] border border-solid";
  return (
    <span className="mt-[5px] flex min-w-0 flex-wrap items-center gap-[5px]">
      {row.commander && (
        <span title={proxyCopy.row.commanderAria} className={`${chip} flex-none border-[color:var(--accent)] text-[color:var(--accent-text)]`}>
          {proxyCopy.row.commander}
        </span>
      )}
      {shown.map((deck) => (
        <Link
          key={deck.id}
          href={`/decks/${deck.id}`}
          aria-label={proxyCopy.row.deckAria(deck.name)}
          className={`${chip} border-[color:var(--border-strong)] text-[color:var(--fg-muted)] no-underline hover:text-[color:var(--fg)] hover:border-[color:var(--fg-faint)] transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-y-[11px] pointer-coarse:after:inset-x-0 pointer-coarse:after:content-['']`}
        >
          <span className="truncate">{deck.name}</span>
        </Link>
      ))}
      {rest.length > 0 && (
        <span role="img" aria-label={rest.length === 1 ? proxyCopy.row.moreDeckAria(rest[0].name) : proxyCopy.row.moreDecksAria(rest.length, rest.map((d) => d.name).join(", "))} title={rest.map((d) => d.name).join(", ")} className={`${chip} border-dashed border-[color:var(--border-strong)] text-[color:var(--fg-faint)]`}>
          +{rest.length}
        </span>
      )}
    </span>
  );
}

/** A bare figure, never a buy tag (see the line above it in git history: `isShoppingCard` took these off Shopping). */
function Figure({ row, state }: { row: ProxyRow; state: ReturnType<typeof priceState> | undefined }) {
  const ok = state !== undefined && costableState(state);
  return (
    <span className={`flex-none font-mono text-[11.5px] ${ok ? "text-[color:var(--fg-body)]" : "text-[color:var(--fg-locked)]"}`}>
      {row.price && ok ? formatCents(priceOf(row.price, state!) ?? 0) : proxyCopy.row.noStock}
    </span>
  );
}
