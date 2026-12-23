"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { useMemo, useOptimistic, useRef, useState, useTransition, type MouseEvent } from "react";
import { setTokenHeld, setTokenJoined } from "../../app/decks/token-actions";
import { PendingReporter } from "../shell/pending-reporter";
import { tokensCopy } from "../../lib/copy/tokens";
import { formatPriceFigure, priceState } from "../../lib/decks/price";
import { tokenManapoolLine } from "../../lib/tokens/price-line";
import type { DeckToken } from "../../lib/tokens/read";
import { spokenFullManaCost } from "../../lib/copy/card-surfaces";
import { CostPips } from "../ui/cost-pips";
import { TokenMakers } from "./token-makers";
import { Chevron } from "../ui/chevron";
import { RulesLine } from "../cards/oracle-text";
import { useCardDetailActionsIfAny, useCardIntentIfAny, type SiblingCard } from "../cards/card-detail-provider";
import { usePreviewRow } from "./hover-preview";
import { ArtLayer } from "../ui/art-layer";
import { useDeckTokens } from "./deck-tokens-context";
import { TokenHeldToast } from "./token-held-toast";
import { TokenRefusalToast } from "./token-refusal-toast";
import { tokenPT } from "./tokens-shopping-view";
import { useStoreInfo } from "../stores/store-provider";
import { captureEngagement } from "../../lib/analytics/posthog";

/** `{W}{U}` for a token's colors, `{C}` for none: the row's pip is the same pip a card's cost draws. */
export function tokenPips(colors: string[]): string {
  return colors.length === 0 ? "{C}" : colors.map((c) => `{${c}}`).join("");
}


/**
 * What tells this token from another of its name, said in words: its colors, type line, P/T and rules text.
 * Both controls are described by it, so two Goblins that differ only by their pips and stats are two
 * different controls to a screen reader as well as to the eye.
 */
export function tokenFaceDescription(token: DeckToken): string {
  return [spokenFullManaCost(tokenPips(token.colors)), tokensCopy.row.type(token.typeLine, tokenPT(token)), token.oracleText]
    .filter(Boolean)
    .join(". ");
}

/**
 * The "pictured and sent" line, only for a token that has a figure to name (an unpriced one sends nothing), and only on
 * a store with a cart link: on any other store nothing is sent, so there is no sent printing to name (store choice).
 */
export function printingLine(token: DeckToken, newestAsOf: Date | null, cart = true): string | null {
  if (!cart || !token.price || !token.picture) return null;
  const figure = formatPriceFigure(token.price, priceState(token.price, newestAsOf));
  if (!figure) return null;
  const { setCode, collectorNumber, printings } = token.picture;
  const pictured = `${setCode.toUpperCase()} ${collectorNumber}`;
  // What a link SENDS is Mana Pool's own product (set and number differ from Scryfall's on 42% of priced
  // token printings), or the name alone where Mana Pool cannot place a number exactly. The picture is
  // Scryfall's, so the line names both only where they are the same printing.
  const line = tokenManapoolLine(token.name, 1, token.price);
  const sent = line.printing ? `${line.printing.setCode.toUpperCase()} ${line.printing.collectorNumber}` : null;
  if (sent === pictured) return tokensCopy.makers.printing(pictured, figure, printings);
  return sent ? tokensCopy.makers.sent(sent, figure, printings) : tokensCopy.makers.sentByName(figure, printings);
}

// Shared by both controls: the rest is each control's own (padding, height and weight differ).
const CONTROL = "rounded-[6px] text-[12px]";
/** Where a count of two or more sends the player: the collection filtered to its tokens. */
const TOKENS_IN_COLLECTION = "/collection?quick=token";

/**
 * A token press: the press shows the state it asks for at once (`optimistic`, drawn inside the transition so it holds
 * until the write and the page refresh have landed, then gives way to the page's own state) and the write runs behind it.
 * A refusal and a throw (the session lapsed, the database threw) roll the press back by the transition ending without
 * the page changing, and say so as a deck toast (`TokenRefusalToast`). The deck's `DeckTokensProvider` hosts the one
 * toast every press of the deck shares (a newer refusal replaces the older); outside a provider the hook keeps its
 * own, which the caller draws with `toast` (null inside a provider).
 */
export function useTokenPress() {
  const ctx = useDeckTokens();
  const [own, setOwn] = useState<{ name: string; key: number } | null>(null);
  const [ownHeld, setOwnHeld] = useState<{ name: string; undo: () => Promise<{ ok: boolean }>; key: number } | null>(null);
  const [pending, start] = useTransition();
  const latest = useRef(0);
  const refuse = (token: { oracleId: string; name: string }) => (ctx ? ctx.refuse(token) : setOwn({ name: token.name, key: Date.now() }));
  /**
   * `undo`, when the press is one worth taking back (the hand mark going on): its receipt shows with the press and goes
   * again if the write is refused. `optimistic` draws the state the press asks for.
   */
  const press = (
    write: () => Promise<{ ok: boolean }>,
    token: { oracleId: string; name: string },
    undo?: () => Promise<{ ok: boolean }>,
    optimistic?: () => void,
  ) => {
    setOwn(null);
    setOwnHeld(null);
    ctx?.clear(token.oracleId);
    const mine = ++latest.current;
    // The receipt's Undo goes after this press's own write: a tap on it while the write is out must not overtake it.
    let landed!: () => void;
    const written = new Promise<void>((resolve) => { landed = resolve; });
    // Outside the transition: a state change inside an async transition commits only when it ends, and the receipt is
    // meant to be up with the press.
    if (undo) {
      const after = async () => { await written; return undo(); };
      if (ctx) ctx.receive(token, after);
      else setOwnHeld({ name: token.name, undo: after, key: Date.now() });
    }
    start(async () => {
      optimistic?.();
      const fail = () => {
        // The receipt promised a write that did not land: it goes, unless a newer press has put up its own, and the
        // refusal takes its place.
        if (latest.current === mine) {
          setOwnHeld(null);
          ctx?.clear(token.oracleId);
        }
        refuse(token);
      };
      try {
        const r = await write();
        if (!r.ok) fail();
        else captureEngagement("feature_used", { feature: "tokens" });
      } catch (e) {
        captureClientError("token.press", e);
        fail();
      } finally {
        landed();
      }
    });
  };
  const toast = own ? (
    <TokenRefusalToast key={own.key} name={own.name} onDone={() => setOwn(null)} />
  ) : ownHeld ? (
    <TokenHeldToast key={ownHeld.key} name={ownHeld.name} undo={ownHeld.undo} onDone={() => setOwnHeld(null)} />
  ) : null;
  return { press, pending, toast };
}

/** How many copies the player holds of a token: the loader's effective total, else one when it reads as owned. */
export function heldCount(token: DeckToken): number {
  return token.count ?? (token.state === "owned" ? 1 : 0);
}

/** What a token's two presses draw: the copies held (0, 1 or many, whatever holds them), and joined to Shopping. */
type TokenPressView = { count: number; owned: boolean; joined: boolean };

/**
 * A token's press state with the presses applied at once. `hold` is the hand mark going on or off (a held token
 * leaves Shopping, an unheld one comes back unjoined, and an unmark zeroes every source); `join` is the Shopping
 * join. Both are called from `press`'s `optimistic` slot, inside its transition.
 */
export function useOptimisticToken(token: DeckToken) {
  const count = heldCount(token);
  const joined = token.joined;
  const base = useMemo<TokenPressView>(() => ({ count, owned: count > 0, joined }), [count, joined]);
  const [view, set] = useOptimistic(base, (_: TokenPressView, next: TokenPressView) => next);
  return {
    view,
    hold: (held: boolean) => set({ count: held ? 1 : 0, owned: held, joined: false }),
    join: (next: boolean) => set({ ...view, joined: next }),
  };
}

/**
 * The two presses a token carries, in the row and in the tile alike: the hand mark and the Shopping join. The
 * mark reads the player's count (T9): `I have one` at 0, `✓ I have one` at 1 (any source, and its press unmarks),
 * and at 2 or more a link to the collection's tokens, never an unmark. `press` is the host's own (`useTokenPress`),
 * so its refusal toast is whatever drew these's to draw. Both presses draw their answer at once and are never disabled.
 */
export function TokenControls({
  deckId, token, press,
}: {
  deckId: string; token: DeckToken; press: ReturnType<typeof useTokenPress>["press"];
}) {
  const { view, hold, join } = useOptimisticToken(token);
  const marked = view.count === 1;
  // An orphan (no card makes it) is refused by the hand mark both ways, so it offers neither.
  const canOpen = token.makers.length > 0;
  return (
    <>
    {view.count >= 2 ? (
      <Link
        href={TOKENS_IN_COLLECTION}
        aria-label={tokensCopy.row.haveManyAria(token.name, view.count)}
        className={`${CONTROL} inline-flex h-[44px] items-center px-[8px] font-medium text-[color:var(--accent-text)] md:h-[24px]`}
      >
        {tokensCopy.row.haveMany(view.count)}
        <PendingReporter href={TOKENS_IN_COLLECTION} />
      </Link>
    ) : !canOpen ? null : (
      <button
        type="button"
        aria-describedby={`token-${token.oracleId}-face`}
        aria-pressed={marked}
        aria-label={marked ? tokensCopy.row.haveOffAria(token.name) : tokensCopy.row.haveAria(token.name)}
        onClick={() => press(() => setTokenHeld(deckId, token.oracleId, !marked), token, marked ? undefined : () => setTokenHeld(deckId, token.oracleId, false), () => hold(!marked))}
        // 44 on a phone, 24 from md up; regular weight until it is held.
        className={`${CONTROL} h-[44px] bg-transparent px-[8px] md:h-[24px] ${
          marked
            ? "font-medium text-[color:var(--accent-text)]"
            : "font-normal text-[color:var(--fg-muted)] underline decoration-dashed decoration-[color:var(--border-dashed)] underline-offset-[3px]"
        }`}
      >
        {marked ? tokensCopy.row.haveOn : tokensCopy.row.have}
      </button>
    )}
    {view.owned ? null : (
      <button
        type="button"
        aria-describedby={`token-${token.oracleId}-face`}
        aria-pressed={view.joined}
        aria-label={view.joined ? tokensCopy.row.leaveAria(token.name) : tokensCopy.row.joinAria(token.name)}
        onClick={() => press(() => setTokenJoined(deckId, token.oracleId, !view.joined), token, undefined, () => join(!view.joined))}
        // 32 tall with a 44 hit area on a phone (the pseudo-element), 24 from md up.
        className={`${CONTROL} relative h-[32px] border px-[10px] font-medium max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[6px] max-md:after:content-[''] md:h-[24px] ${
          view.joined
            ? "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)] text-[color:var(--fg)]"
            : "border-[color:var(--border-strong)] text-[color:var(--fg-body)]"
        }`}
      >
        {view.joined ? tokensCopy.row.joined : tokensCopy.row.join}
      </button>
    )}
    </>
  );
}

/**
 * One token of the deck: ownership as the dot and one fact, the two controls, and the cards that
 * make it folded behind the row. Never a verdict word, never a warning color on ownership.
 */
export function TokenRow({
  deckId, token, newestAsOf, siblings,
}: {
  deckId: string; token: DeckToken; newestAsOf: Date | null;
  /** The deck's tokens in the order the group lists them: what card details' Prev/Next page through. */
  siblings?: readonly SiblingCard[];
}) {
  const [open, setOpen] = useState(false);
  const { press, toast } = useTokenPress();
  const store = useStoreInfo();

  const pt = tokenPT(token);
  const first = token.makers[0];
  // A joined token whose maker has left the deck has nothing to unfold: it says so and draws no chevron.
  const canOpen = token.makers.length > 0;
  // The token's image and name open its card details, as a card's do (bug batch 2026-10-12). Outside a
  // card provider (the About specimen) they stay plain.
  const detail = useCardDetailActionsIfAny();
  // Focus comes back to the NAME when the details close, whichever of the two opened them: the image
  // is out of the tab order and the accessibility tree, so it is never a place to land.
  const nameRef = useRef<HTMLButtonElement>(null);
  // A pointer resting on the name or the image, or keyboard focus on the name, reads the details ahead
  // of the press, as a card's trigger does.
  const intent = useCardIntentIfAny(token.oracleId);
  // The hover preview is on the image and the name only, never the row: the rules text and the makers line under
  // them are prose, and a preview over the row covers what is being read (Hugh, 2026-10-12).
  const preview = usePreviewRow(token.picture?.imageUri);
  // Read only in the press, never during render: the ref is the element the press hands focus back to.
  const openDetails = (e: MouseEvent<HTMLElement>) => {
    // The row's own press toggles the makers; this one is the card's.
    e.stopPropagation();
    detail?.open(token.oracleId, siblings, undefined, { opener: nameRef.current ?? e.currentTarget });
  };
  const toggleAria = tokensCopy.row.toggleAria(token.name, token.makers.length);

  return (
    <li
      className="list-none rounded-[7px] bg-[color:var(--surface-rail)] pb-[8px] pl-[8px] pr-[6px] pt-[10px] md:px-[9px] md:py-[8px]"
      data-token-state={token.state}
    >
      <span id={`token-${token.oracleId}-face`} className="sr-only">{tokenFaceDescription(token)}</span>
      <div className="flex flex-wrap items-start md:flex-nowrap md:gap-[10px]">
        {/* The summary is not one button any more: the image and the name inside it are the card's
            details, and a button cannot hold a button. A press anywhere else on it still unfolds the
            makers, for a pointer; the chevron is the disclosure's control for a keyboard and a reader. */}
        <div
          onClick={canOpen ? () => setOpen((v) => !v) : undefined}
          className={`flex min-w-0 items-start gap-[10px] text-left max-md:basis-full md:flex-1 ${canOpen ? "cursor-pointer" : ""}`}
        >
          <span
            aria-hidden
            data-token-dot={token.state}
            className="mt-[6px] h-[8px] w-[8px] flex-none rounded-full"
            style={
              token.state === "owned"
                ? { background: "var(--success)" }
                : token.state === "not"
                  ? { border: "1px dashed var(--fg-faint)" }
                  : undefined
            }
          />
          {(() => {
            const art = {
              className: "relative h-[42px] w-[30px] md:h-[36px] md:w-[26px] flex-none overflow-hidden rounded-[3px]",
              style: { boxShadow: "inset 0 0 0 1px var(--border-strong)" },
            };
            // The art fades in over the ground (`ArtLayer`); the inset ring rides on it too, since a host's inset
            // shadow paints under its children.
            const layer = token.picture?.imageUriSmall
              ? <ArtLayer src={token.picture.imageUriSmall} style={{ boxShadow: "inset 0 0 0 1px var(--border-strong)" }} />
              : null;
            // Out of the tab order, as the name beside it is the same press for a keyboard.
            return detail
              ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  // A pointer press must not focus it either: it is in no tree a reader can follow.
                  onMouseDown={(e) => e.preventDefault()}
                  {...intent}
                  {...preview}
                  onClick={openDetails}
                  {...art}
                  className={`${art.className} cursor-pointer`}
                >
                  {layer}
                </button>
              )
              : <span aria-hidden {...art}>{layer}</span>;
          })()}
          <span className="flex min-w-0 flex-col gap-[2px]">
            <span className="flex flex-wrap items-center gap-x-[8px] text-[13.5px] leading-[1.4] text-[color:var(--fg)]">
              {detail ? (
                <button
                  ref={nameRef}
                  type="button"
                  {...intent}
                  {...preview}
                  onClick={openDetails}
                  aria-describedby={`token-${token.oracleId}-face`}
                  className="cursor-pointer text-left"
                >
                  {token.name}
                </button>
              ) : (
                <span>{token.name}</span>
              )}
              {/* The row's own pip: 13 on a phone, 12 from md up, the decklist row's sizes. */}
              <span className="md:hidden"><CostPips cost={tokenPips(token.colors)} size={13} spoken /></span>
              <span className="hidden md:inline"><CostPips cost={tokenPips(token.colors)} size={12} spoken /></span>
            </span>
            <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">
              {tokensCopy.row.type(token.typeLine, pt)}
            </span>
            {token.oracleText ? (
              <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]"><RulesLine text={token.oracleText} /></span>
            ) : null}
            <span className="font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)]">
              {first ? tokensCopy.row.from(first.name, token.makers.length) : tokensCopy.row.noMaker}
            </span>
          </span>
          {canOpen ? (
            <button
              type="button"
              aria-expanded={open}
              aria-label={toggleAria}
              // What tells this token from another of its name and maker count, as the old summary's
              // visible pips and type line did.
              aria-describedby={`token-${token.oracleId}-face`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen((v) => !v);
              }}
              className="ml-auto flex h-[44px] w-[36px] flex-none items-center justify-center text-[color:var(--fg-muted)] md:hidden"
            >
              <Chevron kind="disclosure" open={open} />
            </button>
          ) : null}
        </div>

        <div className="order-3 flex basis-full items-center gap-[10px] pl-[56px] md:order-none md:basis-auto md:pl-0">
          <TokenControls deckId={deckId} token={token} press={press} />
        </div>

        {canOpen ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={toggleAria}
            aria-describedby={`token-${token.oracleId}-face`}
            onClick={() => setOpen((v) => !v)}
            className="hidden h-[26px] w-[22px] flex-none items-center justify-center text-[color:var(--fg-muted)] md:flex"
          >
            <Chevron kind="disclosure" open={open} />
          </button>
        ) : null}
      </div>

      {toast}

      {open && canOpen ? <TokenMakers makers={token.makers} printingLine={printingLine(token, newestAsOf, store.cart)} /> : null}
    </li>
  );
}
