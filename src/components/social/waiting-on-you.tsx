"use client";
// `/friends`' Waiting on you (menu and Home PR 7; board `Friends`, 2a to 2c): the first section under the head, the
// rows that wait on the reader. A spare request (spare requests PR 3d; board `Friend-Side`, call 8) with Yes, No and
// the days left, first; then a trade match ("Colin has a spare Ghalta") with a link to that friend's Spares tab. Empty,
// the section is absent (the board's caption). The head counts every row still waiting; the bar's Friends badge counts
// only the unseen ones (product call 2), so the two differ once a /friends visit has seen a trade match. The time and a
// seen row's kind are in `--fg-faint` where the board draws `--fg-locked`, which reads about 3.1:1 on
// `--surface-inset` (PR 7b review): the diamond alone marks what is new.
//
// An answer turns its row into a receipt FOR THE VISIT: the action revalidates `/friends`, so the answered ask leaves
// the server's rows at once, and the receipt is held here (`receipts`) in the place the row had, never stored.
import { HoverPreviewProvider, usePreviewRow } from "../decks/hover-preview";
import { captureClientError } from "../../lib/sentry/capture-client";
import { mayHaveEarned } from "../../lib/rewards/signal";
import Link from "next/link";
import { useRef, useState } from "react";
import type { FriendRequestRow, SpareRequestRow, TradeMatchRow, WaitingRow } from "../../lib/social/waiting";
import { friendLinkCopy } from "../../lib/copy/friend-links";
import { answerFriendRequestAction, undoDeclineAction } from "../../app/friends/friend-request-actions";
import { SocialToast, type SocialToastState } from "./social-toast";
import { Face } from "./face";
import { feedAge } from "../../lib/feed/age";
import { feedCopy } from "../../lib/copy/feed";
import { socialCopy, spareCopy } from "../../lib/copy/social";
import { refreshCopy } from "../../lib/copy/refresh";
import { shortName } from "../../lib/cards/short-name";
import { PersonInitials, PersonText, personAttrs, type ThirdPartyName } from "../../lib/person-name";
import { FadingImg } from "../ui/hydrated-art";
import { held } from "../ui/pending-mark";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { PendingReporter } from "../shell/pending-reporter";
import { FEED_SHOWN, ShowAllFooter, useShowAll } from "../feed/show-all";
import { DismissButton, useFeedDismiss } from "../feed/dismiss";
import { KICKER_AGE } from "../feed/kicker-age";
import { ROLLED_FAN } from "../feed/rolled-fan";
import { BAND, PANEL } from "./section-panel";
import { BandText } from "../decks/deck-box";
import { TradeAskLabel, tradeAskAria, useTradeAsk } from "./trade-ask";
import { AskBackPress } from "./trade-sheet-host";
import { useReportWaitingLeft } from "./waiting-left";
import { AnswerPresses, receiptText, useLandFocus, useSpareAnswer, type Answer } from "./spare-answer";
import { captureEngagement } from "../../lib/analytics/posthog";

const w = socialCopy.waiting;
const r = spareCopy.request;

const ago = (at: Date, now: Date): string => feedAge(at.toISOString(), now.toISOString());

/** An answered ask, held for the visit where its row stood (`index`, in the list as it was drawn at the press). */
export type Receipt =
  | { row: SpareRequestRow; answer: Answer; index: number }
  /** A friend request answered for the visit (F4): Accept or Decline, Decline with its Put back. */
  | { row: FriendRequestRow; answer: FriendAnswer; index: number };

type FriendAnswer = "accept" | "decline";

/** The rows still waiting, with each receipt put back at its place. Pure, so a test can hold the order. */
export function placeReceipts(
  waiting: readonly WaitingRow[], receipts: ReadonlyMap<string, Receipt>,
): ({ kind: "row"; row: WaitingRow } | { kind: "receipt"; receipt: Receipt })[] {
  const out: ({ kind: "row"; row: WaitingRow } | { kind: "receipt"; receipt: Receipt })[] = waiting.map((row) => ({ kind: "row", row }));
  for (const receipt of [...receipts.values()].sort((a, b) => a.index - b.index)) {
    out.splice(Math.min(receipt.index, out.length), 0, { kind: "receipt", receipt });
  }
  return out;
}

const ROW = "[&+&]:[border-top:1px_solid_var(--border)]";
/** Every Waiting on you row: the picture spans the text and the action line on a phone; from desktop the action line
 *  is the row's third column. */
const ASK_ROW = `relative grid grid-cols-[46px_minmax(0,1fr)] gap-x-[12px] px-[14px] py-[12px] md:grid-cols-[46px_minmax(0,1fr)_auto] md:items-center md:gap-x-[14px] md:px-[16px] ${ROW}`;
/** A row's action line (`.d4n .ac`): under the text on a phone (the text column's 3px gap plus 2px), the row's third
 *  column from desktop, ending in the ✕. */
const ACTIONS = "col-start-2 mt-[5px] flex min-w-0 flex-nowrap items-center gap-[8px] md:col-start-3 md:row-start-1 md:mt-0 md:justify-end md:gap-[12px]";
const KIND = "truncate font-mono text-[9.5px] font-medium uppercase tracking-[.12em]";
const TITLE = "m-0 text-[14px] font-semibold leading-[1.35] text-[color:var(--fg)] [overflow-wrap:anywhere]";
const DETAIL = "m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [overflow-wrap:anywhere]";

export function WaitingOnYou({ rows, now, bare = false }: { rows: readonly WaitingRow[]; now: Date; bare?: boolean }) {
  const [receipts, setReceipts] = useState<ReadonlyMap<string, Receipt>>(() => new Map());
  const { expanded, root, expand } = useShowAll();
  const listRef = useRef<HTMLUListElement | null>(null);
  const land = useLandFocus(listRef);
  const { busy, answer, toast } = useSpareAnswer();
  const [friendToast, setFriendToast] = useState<SocialToastState | null>(null);
  const toastSeq = useRef(0);
  const puttingBack = useRef(false);
  // The decline's request while it is out: a Put back pressed meanwhile waits for it, so the undo never beats the write.
  const declining = useRef(new Map<string, Promise<boolean>>());
  const say = (text: SocialToastState["text"], retry?: SocialToastState["retry"]) => setFriendToast({ id: ++toastSeq.current, text, retry });
  // The section's heading, or the page's when the last row's leave takes the section with it.
  const dismissed = useFeedDismiss(() => document.getElementById("waiting-on-you") ?? document.getElementById("friends-title"));
  // An answered ask stays out even before the action's redraw drops it from the server's rows; so does one hidden (✕).
  const waiting = rows.filter((row) => !receipts.has(row.key) && !dismissed.hidden.has(dismissKey(row)));
  useReportWaitingLeft(waiting.length);
  // The last row can leave while its answer is out (the friend's spare went): the failure toast still shows.
  const friendToastEl = <SocialToast toast={friendToast} onDone={() => setFriendToast(null)} />;
  if (waiting.length === 0 && receipts.size === 0) return <>{toast}{dismissed.toast}{friendToastEl}</>;
  const placed = placeReceipts(waiting, receipts);
  // Five shown, then Home's "Show all N" (Hugh, 2026-10-27): the cut keeps the list's order, so a receipt keeps its place.
  const shown = expanded ? placed : placed.slice(0, FEED_SHOWN);
  // One spare answer at a time across the section (they move rows and focus). A friend request's receipt stands in for its
  // lock: rows answer independently, and one row's decline, Put back and next answer run in order (`declining`).
  const anyBusy = busy !== null;
  const dropReceipt = (key: string) => setReceipts((prev) => {
    const next = new Map(prev);
    next.delete(key);
    return next;
  });
  // The receipt is drawn at the press and the write runs behind it; a refusal takes the receipt back and says so.
  async function pressFriend(row: FriendRequestRow, a: FriendAnswer, index: number, from: Element) {
    if (anyBusy) return;
    const mine = { row, answer: a, index };
    setReceipts((prev) => new Map(prev).set(row.key, mine));
    land(`[data-receipt="${row.key}"] [data-testid="spare-receipt-status"]`, from);
    // A decline can be put back for a moment (H2): the shared toast's action, as an undo.
    if (a === "decline") say(friendLinkCopy.request.declinedTitle(row.request.requester.displayName), {
      label: friendLinkCopy.request.putBack,
      run: () => void putBack(row, { row, answer: a, index }),
    });
    // An answer pressed while this row's earlier write is still out (Decline, Put back, Accept) goes after it.
    const earlier = declining.current.get(row.key);
    const write = (async () => {
      if (earlier) await earlier;
      return answerFriendRequestAction(row.request.requester.publicId, a).catch((e) => {
        captureClientError("waiting.friend-answer", e);
        return false;
      });
    })();
    declining.current.set(row.key, write);
    const done = await write;
    if (done && a === "accept") {
      captureEngagement("feature_used", { feature: "friend_accept" });
      mayHaveEarned();
    }
    if (declining.current.get(row.key) === write) declining.current.delete(row.key);
    if (!done) {
      // Only this press's own receipt: a later answer on the row (Decline, Put back, Accept) keeps its own.
      setReceipts((prev) => {
        if (prev.get(row.key) !== mine) return prev;
        const next = new Map(prev);
        next.delete(row.key);
        return next;
      });
      say(friendLinkCopy.request.failed);
    }
  }
  async function putBack(row: FriendRequestRow, held: { row: FriendRequestRow; answer: FriendAnswer; index: number }) {
    if (puttingBack.current) return;
    puttingBack.current = true;
    // The row returns at the press; a refusal draws the decline receipt again.
    dropReceipt(row.key);
    // The section's heading takes focus, so the reader is not dropped to the page.
    requestAnimationFrame(() => document.getElementById("waiting-on-you")?.focus());
    const inFlight = declining.current.get(row.key);
    // The undo joins the row's chain, so an Accept pressed right after waits for it instead of racing it.
    const undo = (async () => {
      if (inFlight && !(await inFlight)) return null;
      return undoDeclineAction(row.request.requester.publicId).catch((e) => {
        captureClientError("waiting.put-back", e);
        return false;
      });
    })();
    declining.current.set(row.key, undo.then((r) => r === true));
    const chained = declining.current.get(row.key);
    const done = await undo;
    if (declining.current.get(row.key) === chained) declining.current.delete(row.key);
    puttingBack.current = false;
    if (done === null) return;
    if (!done) {
      setReceipts((prev) => new Map(prev).set(row.key, held));
      say(friendLinkCopy.request.putBackFailed);
    }
  }
  async function press(row: SpareRequestRow, a: Answer, index: number, from: Element) {
    land(`[data-receipt="${row.key}"] [data-testid="spare-receipt-status"]`, from);
    await answer(row.ask.id, a, row.offer !== undefined, {
      apply: () => setReceipts((prev) => new Map(prev).set(row.key, { row, answer: a, index })),
      revert: () => setReceipts((prev) => {
        const next = new Map(prev);
        next.delete(row.key);
        return next;
      }),
    });
  }
  return (
    <section aria-labelledby="waiting-on-you" data-dismiss-scope data-testid="waiting-on-you" className={bare ? "" : PANEL}>
      <h2
        id="waiting-on-you"
        tabIndex={-1}
        className={bare ? "sr-only" : BAND}
      >
        <BandText text={w.head(waiting.length)} />
      </h2>
      <div ref={root} className="flex flex-col">
      <HoverPreviewProvider>
      <ul ref={listRef} className="m-0 flex list-none flex-col p-0">
        {shown.map((item, index) =>
          item.kind === "receipt" ? (
            item.receipt.row.kind === "friend-request"
              ? <FriendReceiptRow key={item.receipt.row.key} row={item.receipt.row} accepted={item.receipt.answer === "accept"} />
              : <ReceiptRow key={item.receipt.row.key} receipt={item.receipt as { row: SpareRequestRow; answer: Answer; index: number }} />
          ) : item.row.kind === "friend-request" ? (
            <FriendRow key={item.row.key} row={item.row} now={now}
              locked={anyBusy}
              onAnswer={(a, from) => void pressFriend(item.row as FriendRequestRow, a, index, from)} />
          ) : item.row.kind === "spare-request" ? (
            <AskRow key={item.row.key} row={item.row} now={now}
              busy={busy?.id === item.row.ask.id ? busy.answer : null} locked={anyBusy}
              onAnswer={(a, from) => void press(item.row as SpareRequestRow, a, index, from)}
              onDismiss={(from) => dismissed.dismiss(dismissKey(item.row as SpareRequestRow), from)} />
          ) : (
            <TradeRow key={item.row.key} row={item.row} now={now}
              onDismiss={(from) => dismissed.dismiss(item.row.key, from, true, (item.row as TradeMatchRow).rollup?.keys)} />
          ),
        )}
      </ul>
      </HoverPreviewProvider>
      {/* "Show all N" names what the head counts: the rows still waiting, never the visit's receipts. Every hidden row is
          one (a receipt holds a place its row had among the shown five). */}
      <ShowAllFooter hidden={placed.length - shown.length} total={waiting.length} onExpand={expand} />
      </div>
      {toast}
      {dismissed.toast}
      {friendToastEl}
    </section>
  );
}

/** What the ✕ names: an ask by its request id (its Home item goes with it), a trade match by its feed key. */
const dismissKey = (row: WaitingRow): string => (row.kind === "spare-request" ? `ask:${row.ask.id}` : row.key);

/**
 * The card at card shape, 46x64, with the friend's face on its corner. A rolled trade match fans up to two more of its
 * cards behind the first, as Home's rolled row does (`ROLLED_FAN`, board N1); a card with no image is passed over.
 */
function Picture({ imageUri, friend, fan = [], className = "" }: {
  imageUri: string | null; friend: { displayName: ThirdPartyName; commander: { artCropUri: string | null } | null };
  fan?: readonly { oracleId: string; imageUri: string | null }[]; className?: string;
}) {
  const hover = usePreviewRow(imageUri);
  return (
    <span aria-hidden className={`relative h-[64px] w-[46px] ${className}`}>
      {fan.filter((b) => b.imageUri).slice(0, 2).map((b, i) => (
        <FadingImg key={b.oracleId} src={b.imageUri!} alt="" data-waiting-rolled-card
          className={`absolute block h-[60px] w-[43px] rounded-[3px] object-cover shadow-[0_2px_6px_rgba(0,0,0,.45)] bg-[color:var(--surface-raised)] ${ROLLED_FAN[i]}`} />
      )).reverse()}
      {/* Positioned, so the first card sits over the fan drawn before it. */}
      {imageUri ? (
        <FadingImg src={imageUri} alt="" {...hover} className="relative block h-[64px] w-[46px] rounded-[3px] object-cover shadow-[0_2px_6px_rgba(0,0,0,.45)]" />
      ) : (
        <span className="relative block h-[64px] w-[46px] rounded-[3px] bg-[color:var(--surface-sunken)]" />
      )}
      {/* The holder's face is an art_crop and takes the top trim (`ART_CROP_TRIM`); the card beside it is a card face and keeps its frame. */}
      <span className={`absolute -bottom-[5px] -right-[6px] flex h-[24px] w-[24px] items-center justify-center overflow-hidden rounded-[7px] bg-[color:var(--elevated)] font-mono text-[9px] font-semibold text-[color:var(--fg-muted)] [border:1.5px_solid_var(--surface-inset)] ${friend.commander?.artCropUri ? ART_CROP_TRIM.box : ""}`}>
        {friend.commander?.artCropUri
          ? <FadingImg src={friend.commander.artCropUri} alt="" className="block h-full w-full object-cover" style={ART_CROP_TRIM.img} />
          : <PersonInitials n={friend.displayName} />}
      </span>
    </span>
  );
}

function Unseen() {
  return (
    <>
      <span aria-hidden className="h-[6px] w-[6px] flex-none rotate-45 bg-[color:var(--accent)]" />
      <span className="sr-only">{w.unseen}</span>
    </>
  );
}

/** A spare request: "Peter asks for your spare Lathliss", the spare count and the copies, Yes, No and the days left. */
function AskRow({ row, now, busy, locked, onAnswer, onDismiss }: {
  row: SpareRequestRow; now: Date; busy: Answer | null; locked: boolean; onAnswer: (a: Answer, from: Element) => void;
  onDismiss: (from: HTMLElement) => void;
}) {
  const { ask } = row;
  const friend = ask.asker.displayName;
  const offer = row.offer !== undefined;
  return (
    <li data-testid="waiting-row" data-kind="spare-request" data-offer={offer ? "" : undefined} data-unseen="" className={ASK_ROW}>
      <Picture imageUri={ask.card.imageUri} friend={ask.asker} className="row-span-2 self-start md:row-span-1 md:self-center" />
      <div className="flex min-w-0 flex-col gap-[3px]">
        <p className="m-0 flex min-w-0 items-center gap-[7px]">
          <Unseen />
          <span className={`${KIND} text-[color:var(--accent-text)]`}>{offer ? r.offer.kind : w.kind["spare-request"]}</span>
          <small className={`${KICKER_AGE} text-[color:var(--fg-faint)]`}>{ago(row.createdAt, now)}</small>
        </p>
        <p className={TITLE}><PersonText text={(offer ? feedCopy.home.title.spareOffer : feedCopy.home.title.spareRequest)(friend, ask.card.name)} /></p>
        <p className={DETAIL}>
          <PersonText text={row.offer ? r.offer.detail(friend, ask.spare, row.offer.want) : r.incomingDetail(ask.spare, friend, ask.copies, ask.deckName)} />
        </p>
      </div>
      {/* The action line (board `Dismiss-X`, `.d4n .ac`): Yes, No and the days left, then the ✕ at its end. */}
      <div className={ACTIONS}>
        <AnswerPresses friend={friend} card={ask.card.name} daysLeft={ask.daysLeft} busy={busy} locked={locked} onAnswer={onAnswer} size="row" offer={offer} />
        <DismissButton title={(offer ? feedCopy.home.title.spareOffer : feedCopy.home.title.spareRequest)(friend, ask.card.name)} onPress={onDismiss} disabled={locked} />
      </div>
    </li>
  );
}

const fr = friendLinkCopy.request;

/** The requester's face, the shipped `Face` at 40 drawn at the row's 46px (board F1): their card's art, or initials. */
function RequestFace({ request }: { request: FriendRequestRow["request"] }) {
  return (
    <span aria-hidden className="row-span-2 self-start md:row-span-1 md:self-center">
      <Face name={request.requester.displayName} commander={request.requester.commander} size={40} className="!h-[46px] !w-[46px] !rounded-[11px]" />
    </span>
  );
}

const PRESS = "inline-flex h-[36px] min-w-[44px] flex-none cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] px-[16px] font-sans text-[13px] font-medium";

/** A friend request (F1 to F3): "Colin wants to be friends", how they came, Accept and Decline. No ✕: Decline clears it. */
function FriendRow({ row, now, locked, onAnswer }: {
  row: FriendRequestRow; now: Date; locked: boolean; onAnswer: (a: FriendAnswer, from: Element) => void;
}) {
  const { request } = row;
  const name = request.requester.displayName;
  return (
    <li data-testid="waiting-row" data-kind="friend-request" data-unseen={row.unseen ? "" : undefined} className={ASK_ROW}>
      <RequestFace request={request} />
      <div className="flex min-w-0 flex-col gap-[3px]">
        <p className="m-0 flex min-w-0 items-center gap-[7px]">
          {row.unseen ? <Unseen /> : null}
          <span className={`${KIND} text-[color:var(--accent-text)]`}>{fr.kind}</span>
          <small className={`${KICKER_AGE} text-[color:var(--fg-faint)]`}>{ago(row.createdAt, now)}</small>
        </p>
        <p className={TITLE}><PersonText text={socialCopy.landing.openTitle(name)} /></p>
        <p className={DETAIL}>{request.via === "code" ? fr.viaCode : fr.viaLink} {fr.nothingShared}</p>
      </div>
      <div className={ACTIONS}>
        <span className="flex min-w-0 flex-wrap items-center gap-[8px] md:justify-end">
          <button type="button" {...held(locked)} onClick={(e) => { if (!locked) onAnswer("accept", e.currentTarget); }}
            className={`${PRESS} bg-[color:var(--fg)] text-[color:var(--bg)] [border:1px_solid_var(--fg)] aria-disabled:cursor-default`}>
            {fr.accept}
          </button>
          <button type="button" {...held(locked)} onClick={(e) => { if (!locked) onAnswer("decline", e.currentTarget); }}
            className={`${PRESS} bg-transparent text-[color:var(--fg)] [border:1px_solid_var(--border-strong)] aria-disabled:cursor-default`}>
            {fr.decline}
          </button>
        </span>
      </div>
    </li>
  );
}

/** A friend request answered for the visit (F4): FRIENDS on the success wash, or DECLINED, "Chris isn't told." */
function FriendReceiptRow({ row, accepted }: { row: FriendRequestRow; accepted: boolean }) {
  const name = row.request.requester.displayName;
  return (
    <li data-testid="waiting-receipt" data-kind="friend-request" data-receipt={row.key} data-answer={accepted ? "accept" : "decline"}
      className={`${ASK_ROW} bg-[color:color-mix(in_oklab,var(--success)_6%,var(--surface-inset))]`}>
      <RequestFace request={row.request} />
      <div data-testid="spare-receipt-status" tabIndex={-1} className="flex min-w-0 flex-col gap-[3px]">
        <p className="m-0 flex min-w-0 items-center gap-[7px]">
          <span className={`${KIND} ${accepted ? "text-[color:var(--success)]" : "text-[color:var(--fg-faint)]"}`}>{accepted ? fr.acceptedKind : fr.declinedKind}</span>
          <small className={`${KICKER_AGE} text-[color:var(--fg-faint)]`}>{refreshCopy.home.elapsed.justNow}</small>
        </p>
        <p className={TITLE}><PersonText text={accepted ? socialCopy.page.accepted(name) : fr.declinedTitle(name)} /></p>
        <p className={DETAIL}><PersonText text={accepted ? fr.acceptedDetail(name) : fr.declinedDetail(name)} /></p>
      </div>
    </li>
  );
}

/** The answered ask, for the visit, on the receipt's success wash (`.fi.rc`): "You're giving Lathliss to Peter" or "You're keeping Lathliss". */
function ReceiptRow({ receipt }: { receipt: { row: SpareRequestRow; answer: Answer; index: number } }) {
  const { ask } = receipt.row;
  const yes = receipt.answer === "yes";
  const text = receiptText(receipt.answer, shortName(ask.card.name), ask.asker.displayName, receipt.row.offer !== undefined);
  return (
    <li
      data-testid="waiting-receipt"
      data-receipt={receipt.row.key}
      data-answer={receipt.answer}
      className={`${ASK_ROW} bg-[color:color-mix(in_oklab,var(--success)_6%,var(--surface-inset))]`}
    >
      <Picture imageUri={ask.card.imageUri} friend={ask.asker} className="row-span-2 self-start md:row-span-1 md:self-center" />
      {/* Focus lands here after the answer (the pressed Yes or No is gone), so the receipt is read whole. */}
      <div data-testid="spare-receipt-status" tabIndex={-1} className="flex min-w-0 flex-col gap-[3px]">
        <p className="m-0 flex min-w-0 items-center gap-[7px]">
          <span className={`${KIND} ${yes ? "text-[color:var(--success)]" : "text-[color:var(--fg-faint)]"}`}>
            {text.kind}
          </span>
          <small className={`${KICKER_AGE} text-[color:var(--fg-faint)]`}>{refreshCopy.home.elapsed.justNow}</small>
        </p>
        <p className={TITLE}><PersonText text={text.title} /></p>
        <p className={DETAIL}><PersonText text={text.detail} /></p>
      </div>
      {/* Make it a trade (A1): a Yes to an ask, not to an offer (an offer is already a give), on the row's end. */}
      {yes && receipt.row.offer === undefined ? (
        <div className={ACTIONS}>
          <AskBackPress friendPublicId={ask.asker.publicId} friend={ask.asker.displayName} requestId={ask.id} size="row"
            card={{ oracleId: ask.oracleId, name: ask.card.name, imageUri: ask.card.imageUri }} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * A trade match: "Colin has a spare Ghalta", the pods, and the link to Colin's Spares tab. Rolled (#3441), the friend's
 * day of matches as Home draws it (Cart on your wishlist Q1): "Colin has spares of 3 cards you want", the first cards
 * named, the fan, the link to the tab with no card named, and a ✕ that dismisses every member.
 */
function TradeRow({ row: r, now, onDismiss }: { row: TradeMatchRow; now: Date; onDismiss: (from: HTMLElement) => void }) {
  const n = r.rollup?.keys.length ?? 0;
  const title = r.rollup ? feedCopy.home.title.tradeMatchRolled(r.friend.displayName, n) : w.tradeTitle(r.friend.displayName, r.card.name);
  return (
    <li
      data-testid="waiting-row"
      data-kind="trade-match"
      data-unseen={r.unseen ? "" : undefined}
      data-rolled={r.rollup ? n : undefined}
      className={ASK_ROW}
    >
      <Picture imageUri={r.card.imageUri} friend={r.friend} fan={r.rollup?.cards.slice(1)} className="row-span-2 self-start md:row-span-1 md:self-center" />
      <div className="flex min-w-0 flex-col gap-[3px]">
        <p className="m-0 flex min-w-0 items-center gap-[7px]">
          {r.unseen && <Unseen />}
          <span className={`${KIND} text-[color:var(--fg-faint)]`}>{w.kind[r.kind]}</span>
          <small className={`${KICKER_AGE} text-[color:var(--fg-faint)]`}>{ago(r.createdAt, now)}</small>
        </p>
        <p className={TITLE}><PersonText text={title} /></p>
        <p className={DETAIL}>
          {r.rollup
            ? feedCopy.home.line.tradeMatchRolled(r.rollup.cards.map((x) => x.name), n)
            : <PersonText text={w.tradeDetail(r.friend.displayName, r.pods)} />}
        </p>
      </div>
      {/* The action line, as on What's new: the link, then the ✕ at its end. */}
      <div className={ACTIONS}>
        <WaitingLink row={r} className="flex min-w-0" />
        <DismissButton title={title} onPress={onDismiss} />
      </div>
    </li>
  );
}

/** The board's `.lnk`, on the row's action line before the ✕: under the text on a phone, where a long name wraps
 * rather than clip, and the row's third column from desktop, on one line. */
function WaitingLink({ row, className }: { row: TradeMatchRow; className: string }) {
  const trade = useTradeAsk();
  const press = "flex min-h-[32px] items-center gap-[4px] text-[13px] [overflow-wrap:anywhere] md:whitespace-nowrap font-medium text-[color:var(--accent-text)] no-underline";
  // Ask in place (product call 8): the card's sheet over this page, the friend first, and Requested or Accepted once
  // asked, as the friend's tab says it.
  const askClass = `${press} cursor-pointer border-0 bg-transparent p-0 text-left`;
  if (trade && row.askable && trade.has(row.card.oracleId)) {
    const state = trade.stateFor(row.card.oracleId, row.friend.publicId);
    return (
      <span className={className}>
        <button
          type="button"
          data-trade-ask-press
          aria-haspopup="dialog"
          {...(state
            ? personAttrs({ "aria-label": tradeAskAria(w.askFriend(row.friend.displayName), state) }, askClass)
            : { className: askClass })}
          onClick={(e) => trade.open(row.card.oracleId, row.friend.publicId, e.currentTarget)}
        >
          {state ? <TradeAskLabel state={state} /> : <><PersonText text={w.askFriend(row.friend.displayName)} /><span aria-hidden>›</span></>}
        </button>
      </span>
    );
  }
  // The card's modal opens on landing (signature card call 9), or the tab says the spare has gone.
  // A rolled row names no one card, so it opens the tab itself (Home's rolled press).
  const tab = `/friends/${encodeURIComponent(row.friend.publicId)}/spares`;
  const href = row.rollup ? tab : `${tab}?spare=${encodeURIComponent(row.card.oracleId)}`;
  return (
    <span className={className}>
      <Link
        href={href}
        className={press}
      >
        <PersonText text={(row.askable ? w.askFriend : w.seeSpares)(row.friend.displayName)} />
        <span aria-hidden>›</span>
        <PendingReporter href={href} />
      </Link>
    </span>
  );
}
