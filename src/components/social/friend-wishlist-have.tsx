"use client";
// You have it, PR 3b (handoff `design_handoff_the99_you_have_it`): the parts a friend's Wishlist tab draws over the cards
// the reader can spare. The tile's press (a sibling of the tile's own press, as the Wishlist tab's friend-spare press is),
// the call-out and its filter, the key, and the `You have this` sheet with Offer. Nothing here reads: the page's one read
// (`loadHaveIt`) arrives with the tab, and a write's reply moves one card's mark for the visit.

import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { useRef, useState } from "react";
import { BUSY_HOST, BusyEdge, held, waiting } from "../ui/pending-mark";
import { MutationError } from "../ui/mutation-error";
import { offerSpareAction } from "../../app/friends/spare-actions";
import { haveItCopy as h, spareCopy } from "../../lib/copy/social";
import { PersonText, personAttrs, type ThirdPartyName } from "../../lib/person-name";
import { SPARE_REQUEST_DAYS } from "../../lib/social/spare-request-rules";
import type { HaveItCard } from "../../lib/social/spare-offers";
import { PendingReporter } from "../shell/pending-reporter";
import { CardDetailTrigger } from "../cards/card-detail-provider";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { ModalChrome } from "../decks/receipt-modal";
import { ReplacingLine, Thumb } from "../decks/stand-ins-sheet";
import { TodoRow } from "../decks/todo-card";
import { DeckBoxFoot } from "../decks/deck-box";
import { ACTION_SIZE, GhostButton } from "../ui/button";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { TOUCH_HIT } from "../ui/touch-hit";
import { WishlistTileFace, type WishlistTileCard } from "../wishlist/wishlist-tile";
import { SPARE_PRESS_FADE } from "../wishlist/wishlist-spare-press";
import { AnswerPresses, useSpareAnswer, useSpareToast } from "./spare-answer";
import { MarkedSpareGlyph, SpareGlyph, type SpareMark } from "./spare-key-item";
import { KEY_BOX, MarkKey } from "../decks/mark-key";
import { ASK_ALT_INK, ASK_INK, ASK_PRESS, ASK_SIZE, OpenTradeLink, STATUS } from "./friend-spares";
import { tradeCopy } from "../../lib/copy/trades";
import type { TradeMarkLine } from "../../lib/social/trade-reads";
import { captureEngagement } from "../../lib/analytics/posthog";

export type HaveFilter = "all" | "spare";
export type HaveLine = { oracleId: string; name: string; imageUri: string | null; quantity: number };

/** The Spares section of Settings: its heading carries this id (`SparesSection`). */
const SETTINGS_SPARES = "/settings#settings-spares";

/**
 * What a friend's Wishlist tab can do about a trade (handoff `addendum-wishlist-trade`, W1 and W2). `held` is the reader's
 * own open offer cap, `open` the live trades with this friend (the call-out's press then reads Propose another trade); `live` is the reader's live trade carrying a card on the reader's side. `pending` is the press whose
 * sheet is being read (none, once the visit's prime has landed).
 */
export type HaveTrade = {
  held: boolean;
  open: number;
  live: (oracleId: string) => TradeMarkLine | null;
  onPropose: () => void;
  onTrade: (oracleId: string) => void;
  pending: string | null;
};

const glyphMark = (c: HaveItCard): SpareMark => (c.mark === "accepted" ? "accepted" : c.mark ? "requested" : null);

/** The tile's press: the 26px outlined box with the spare glyph and its mark, over the caption's lower right. */
export function HavePress({ line, have, open, onOpen }: { line: HaveLine; have: HaveItCard; open: boolean; onOpen: () => void }) {
  const base = have.under ? h.under.aria(line.name, have.under) : h.aria(line.name);
  return (
    <span className="absolute bottom-[8px] right-[6px] z-[1] flex md:bottom-[9px] md:right-[8px]">
      <button
        type="button"
        data-testid="have-press"
        aria-label={have.mark ? h.markAria(base, have.mark) : base}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onOpen}
        className={`${SPARE_PRESS_FADE} ${TOUCH_HIT} flex h-[26px] min-w-[26px] cursor-pointer items-center justify-center rounded-[6px] bg-transparent px-[5px] ${have.under ? "[border:1px_dashed_var(--border-dashed)]" : "[border:1px_solid_var(--border-strong)]"} ${open ? "ring-2 ring-[color:var(--accent)] ring-offset-2" : ""}`}
      >
        {have.under ? <UnderGlyph size={16} /> : <MarkedSpareGlyph mark={glyphMark(have)} size={16} testId="have-glyph" />}
      </button>
    </span>
  );
}

/** The spare glyph, unmarked, in the faint ink: a spare the reader's Offer threshold holds back. */
export function UnderGlyph({ size }: { size: number }) {
  return <span data-mark="under" data-testid="have-under-glyph" className="inline-flex text-[color:var(--fg-faint)]"><SpareGlyph size={size} /></span>;
}

/** A tile's face for the friend's list: its wants line takes the press's height once any tile draws a press. */
export function HaveTileFace({ tile, eager, press }: { tile: WishlistTileCard; eager: boolean; press: boolean }) {
  return <WishlistTileFace tile={tile} eager={eager} pressRoom={press ? 1 : 0} tall={press} />;
}

/** The Spares tab's Trades box foot (`TradesHead`), on this call-out while a trade with the friend is live: one more trade, or why not yet. */
function ProposeAnother({ held: cap, busy, locked, onPropose }: { held: boolean; busy: boolean; locked: boolean; onPropose: () => void }) {
  return (
    <DeckBoxFoot>
      <div className="flex flex-col gap-[8px] md:flex-row md:items-center md:justify-end md:gap-[14px]">
        {cap ? <span data-testid="have-cap" className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)] md:mr-auto">{tradeCopy.capLine}</span> : null}
        <GhostButton
          data-testid="have-propose"
          disabled={cap}
          aria-haspopup="dialog"
          {...held(locked)}
          {...waiting(busy)}
          onClick={() => { if (!locked) onPropose(); }}
          className={`${ACTION_SIZE} ${BUSY_HOST} flex-none self-start font-medium aria-disabled:cursor-default md:self-auto`}
        >
          {tradeCopy.proposeAnother}
          <BusyEdge busy={busy} />
        </GhostButton>
      </div>
    </DeckBoxFoot>
  );
}

/** The statement (the deck page's to-do row, no press), then the filter under it and the key. Nothing when there is no spare. */
export function HaveCallout({ haves, total, filter, onFilter, trade }: {
  haves: readonly HaveItCard[]; total: number; filter: HaveFilter; onFilter: (f: HaveFilter) => void; trade?: HaveTrade;
}) {
  if (haves.length === 0) return null;
  // A spare under the reader's threshold draws and is keyed, but is not offerable: the title, filter and count speak of the offerable ones.
  const offerable = haves.filter((c) => !c.under);
  const under = haves.filter((c) => c.under);
  const min = under[0]?.under ?? 0;
  const marks = new Set(offerable.map((c) => c.mark));
  // The Spares tab's two forms: Trade on the row while no trade with this friend is live, else its box's foot.
  const canTrade = trade && offerable.length > 0 ? trade : undefined;
  const another = canTrade && (canTrade.held || canTrade.open > 0) ? canTrade : undefined;
  const press = canTrade && !another
    ? { label: tradeCopy.sheet.press, name: tradeCopy.sheet.press, onPress: canTrade.onPropose, disabled: canTrade.pending !== null }
    : undefined;
  const key: Array<{ label: string; mark: SpareMark | "under" }> = [
    ...(offerable.length ? [{ label: h.key.spare, mark: null }] : []),
    ...(marks.has("asked") ? [{ label: h.key.asked, mark: "requested" as const }] : []),
    ...(marks.has("offered") ? [{ label: h.key.offered, mark: "requested" as const }] : []),
    ...(marks.has("accepted") ? [{ label: h.key.accepted, mark: "accepted" as const }] : []),
    ...(under.length ? [{ label: h.key.under, mark: "under" as const }] : []),
  ];
  return (
    <div data-testid="have-callout" className={`${SPARE_PRESS_FADE} mt-[14px] flex flex-col gap-[10px]`}>
      <div className="overflow-hidden rounded-[10px] bg-[color:var(--surface-rail)] [border:1px_solid_var(--border)]">
        <p className="m-0 px-[14px] pb-[2px] pt-[9px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)] md:px-[16px]">
          {h.callout.eyebrow}
        </p>
        <TodoRow
          tone="action"
          markTone="fact"
          next={false}
          mark={<SpareGlyph size={16} />}
          title={offerable.length ? h.callout.title(offerable.length) : h.under.title(under.length)}
          body={offerable.length
            ? `${h.callout.body}${under.length ? ` ${h.under.more(under.length)}` : ""}`
            : h.under.body(min)}
          // None when every spare is under the reader's threshold (Q1).
          press={press}
        />
        {another ? <ProposeAnother held={another.held} busy={another.pending === "new"} locked={another.pending !== null} onPropose={another.onPropose} /> : null}
      </div>
      <div className="flex flex-col items-start gap-[10px]">
        {offerable.length > 0 && <SegmentedSwitch<HaveFilter>
          kind="radio"
          size="compact"
          ariaLabel={h.callout.filterAria}
          value={filter}
          onChange={onFilter}
          segments={[
            { value: "all", label: h.callout.filterAll, count: total },
            { value: "spare", label: h.callout.filterSpare, count: offerable.length },
          ]}
        />}
        {/* The house key box on Collection's grid (keys addendum, remaining surfaces A5): the same entries and show rules as
            MarkKey entries, full width under the filter so its columns line up with every other key. */}
        <div data-testid="have-key" className={`${KEY_BOX} self-stretch`}>
          <MarkKey
            phoneColumns={3}
            regionAria={spareCopy.keyRegionAria}
            marks={key.map((k) => ({
              id: k.label,
              sample: k.mark === "under" ? <UnderGlyph size={14} /> : <MarkedSpareGlyph mark={k.mark} size={14} />,
              word: k.label,
            }))}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * `You have this`: the card, your spares and one row. Offer is one press (the copies are the server's); an open offer reads
 * `Offered`, the friend's open ask carries Yes and No, a yes reads `Accepted`. A failed Offer says why under its row and
 * the row is unchanged; a failed answer is the shared toast. `onChange` moves this card's mark for the visit.
 */
export function HaveSheet({ line, have, friend, friendPublicId, onClose, onChange, trade }: {
  line: HaveLine; have: HaveItCard; friend: ThirdPartyName; friendPublicId: string; onClose: () => void;
  onChange: (patch: Partial<HaveItCard>) => void; trade?: HaveTrade;
}) {
  const live = trade?.live(line.oracleId) ?? null;
  const toast = useSpareToast();
  const { busy, answer } = useSpareAnswer(toast);
  const [offering, setOffering] = useState(false);
  // A refused Offer says why under its row (error placement W1: in a sheet, at the press, no toast).
  const [offerRefused, setOfferRefused] = useState(false);
  const cell = useRef<HTMLSpanElement>(null);
  const landed = () => requestAnimationFrame(() => cell.current?.focus());

  async function offer() {
    if (offering) return;
    setOfferRefused(false);
    setOffering(true);
    try {
      const r = await offerSpareAction({ friendPublicId, oracleId: line.oracleId });
      if (r.ok) {
        captureEngagement("feature_used", { feature: "spare_offer" });
        onChange({ mark: "offered", requestId: r.id, daysLeft: SPARE_REQUEST_DAYS });
        landed();
      } else setOfferRefused(true);
    } catch (e) {
      captureClientError("spares.offer", e);
      setOfferRefused(true);
    } finally {
      setOffering(false);
    }
  }
  async function reply(a: "yes" | "no") {
    if (!have.requestId) return;
    const before = { mark: have.mark, requestId: have.requestId, daysLeft: have.daysLeft };
    await answer(have.requestId, a, false, {
      apply: () => {
        onChange({ mark: a === "yes" ? "accepted" : null, requestId: null, daysLeft: null });
        landed();
      },
      revert: () => onChange(before),
    });
  }

  const foot = live ? h.foot.inTrade(friend) : have.under ? h.under.foot(have.under) : have.mark === "asked" ? h.foot.asked(friend) : have.mark === "offered" ? h.foot.offered(friend) : have.mark === "accepted" ? h.foot.accepted(friend) : h.foot.offer(friend);
  return (
    <HoverPreviewProvider waitForMove>
    <ModalChrome title={h.title} closeLabel={h.close} onClose={onClose} width={640} tallest>
      <div data-testid="have-sheet" className="flex flex-col gap-[12px] px-[16px] pb-[24px] pt-[14px] md:gap-[14px] md:px-[18px] md:pb-[18px] md:pt-[16px]">
        <section className="flex flex-col gap-[6px] rounded-[10px] bg-[color:var(--bg)] px-[13px] pb-[12px] pt-[11px] [border:1px_solid_var(--border)]">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">
            <PersonText text={h.kicker(friend, line.quantity)} />
          </span>
          <ReplacingLine imageUri={line.imageUri}>
            <Thumb imageUri={line.imageUri} side="head" />
            <CardDetailTrigger
              oracleId={line.oracleId}
              name={line.name}
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-[14px] font-semibold text-[color:var(--fg)] [border-bottom:1px_dotted_var(--accent)]"
            >
              {line.name}
            </CardDetailTrigger>
          </ReplacingLine>
        </section>
        <section className="flex flex-col gap-[8px]">
          <h3 className="m-0 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{h.section(1)}</h3>
          <div className="flex flex-col gap-[10px]">
            <div className="flex items-center gap-[12px]">
              <span className="inline-flex size-[30px] flex-none items-center justify-center rounded-[8px] bg-[color:var(--bg)] [border:1px_solid_var(--border)]">
                {have.under ? <UnderGlyph size={18} /> : <MarkedSpareGlyph mark={glyphMark(have)} size={18} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="text-[15px] font-semibold leading-[normal] text-[color:var(--fg)]">
                  {have.mark === "asked" ? <PersonText text={h.asked(friend, have.copies ?? 1)} /> : h.spare(have.spare)}
                </span>
                <span className="font-mono text-[11.5px] leading-[1.45] text-[color:var(--fg-faint)]">
                  {have.under ? h.under.sub(have.under) : have.mark === "offered" && have.daysLeft !== null ? h.daysLeft(have.daysLeft) : have.mark === "asked" ? `${h.spare(have.spare)} · ${h.spareSub}` : h.spareSub}
                </span>
              </span>
              <span ref={cell} tabIndex={-1} className="flex flex-none items-center gap-[8px] outline-none">
                {live ? (
                  <OpenTradeLink friend={friendPublicId} trade={live} from={{ kind: "wishlist", publicId: friendPublicId }} size="sheet" />
                ) : have.under ? null : have.mark === null ? (
                  <>
                  {trade ? (trade.held ? (
                    <span data-testid="have-trade-held" className={`${STATUS} text-[color:var(--fg-body)]`}>{tradeCopy.capShort}</span>
                  ) : (
                    <button
                      type="button"
                      data-testid="have-trade"
                      aria-haspopup="dialog"
                      {...held(trade.pending !== null)}
                      {...waiting(trade.pending === `have:${line.oracleId}`)}
                      onClick={() => {
                        if (trade.pending !== null) return;
                        trade.onTrade(line.oracleId);
                      }}
                      {...personAttrs(
                        { "aria-label": tradeCopy.sheet.pressAria(friend, line.name) },
                        `${ASK_PRESS} ${ASK_SIZE.sheet} ${ASK_ALT_INK}`,
                      )}
                    >
                      {tradeCopy.sheet.press}
                    </button>
                  )) : null}
                  {/* The Ask sheet's row end: Offer and Offered sit in one 100px column, on one centre line. */}
                  <span className="flex w-[100px] flex-none justify-center">
                    <button
                      type="button"
                      data-testid="have-offer"
                      {...waiting(offering)}
                      onClick={offer}
                      {...personAttrs(
                        { "aria-label": h.offerAria(friend, line.name) },
                        `${ASK_PRESS} ${BUSY_HOST} ${ASK_SIZE.sheet} ${ASK_INK}`,
                      )}
                    >
                      {h.offer}
                      <BusyEdge busy={offering} />
                    </button>
                  </span>
                  </>
                ) : have.mark === "offered" ? (
                  <span data-testid="have-offered" className={`${STATUS} w-[100px] justify-center text-[color:var(--accent-text)]`}>
                    <i aria-hidden="true" className="size-[7px] rounded-full bg-[color:var(--accent)]" />
                    {h.offered}
                  </span>
                ) : have.mark === "accepted" ? (
                  <span data-testid="have-accepted" className={`${STATUS} w-[100px] justify-center text-[color:var(--success)]`}>
                    <i aria-hidden="true" className="text-[12px] not-italic">✓</i>
                    {h.accepted}
                  </span>
                ) : null}
              </span>
            </div>
            {offerRefused && have.mark === null ? <div className="pl-[42px]"><MutationError message={spareCopy.request.failed} /></div> : null}
            {have.mark === "asked" ? (
              <div className="[&>span]:md:justify-start">
                <AnswerPresses
                  friend={friend}
                  card={line.name}
                  daysLeft={have.daysLeft ?? 0}
                  busy={busy?.answer ?? null}
                  locked={busy !== null}
                  onAnswer={(a) => void reply(a)}
                  size="row"
                />
              </div>
            ) : null}
          </div>
        </section>
        <p data-testid="have-foot" className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]"><PersonText text={foot} />
          {have.under ? (
            <>
              {" "}
              <Link href={SETTINGS_SPARES} data-testid="have-settings" className="font-medium text-[color:var(--accent-text)] no-underline">
                {h.under.settings}
                <PendingReporter href={SETTINGS_SPARES} />
              </Link>
            </>
          ) : null}
        </p>
      </div>
      {toast.node}
    </ModalChrome>
    </HoverPreviewProvider>
  );
}
