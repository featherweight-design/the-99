"use client";
// An answer to the reader's own spare request, opened over Home (small items item 3, board `Spare-Answer-Sheet`):
// the press on Home's "Your request" item opens THIS sheet rather than going to /friends. The body is the shipped
// Your requests row for that one request (`RequestPicture`, `RequestText`), with Clear in place of its ✕; the foot goes
// to the whole list. Opening marks that one answer seen (`openAnswerAction`, `markAnswerSeen`). Clear removes the
// request for good, closes the sheet and takes the Home item with it through the row's own dismiss, so focus lands on
// the next item's ✕ as the shipped ✕ sends it; a failed Clear keeps the sheet and shows the shared toast.
//
// The sheet opens at the press on the row's shapes (Hugh, 2026-12-24), and an answer opened before this session draws at
// once and is read again behind it (`session-reads.ts`).
//
// What's new owns it (`AnswerSheetProvider`): the item key, the dismiss, and the visit's seen set. Off the provider (or
// when the open is refused) the press goes to /friends, as it shipped.
import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { closeSpareAction, openAnswerAction, openOfferAnswerAction } from "../../app/friends/spare-actions";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { dropReads, keptRead, readAgain } from "../../lib/session/session-reads";
import { dropAsks } from "../../lib/social/trade-session";
import { announceAnswerSeen } from "../shell/answer-seen";
import { spareCopy } from "../../lib/copy/social";
import type { FeedView } from "../../lib/feed/home";
import type { HistoryEntry } from "../../lib/social/request-history";
import type { YourRequest } from "../../lib/social/your-requests";
import { ModalChrome } from "../decks/receipt-modal";
import { personAttrs } from "../../lib/person-name";
import { PendingReporter } from "../shell/pending-reporter";
import { waiting } from "../ui/pending-mark";
import { useSpareToast } from "../social/spare-answer";
import { AnswerRowLoading, OfferAnswerSheet } from "./offer-answer-sheet";
import { RequestPicture, RequestText, requestText } from "../social/your-requests";

const m = spareCopy.request.mine;

type Ctx = {
  /**
   * Opens the item's request over Home, at the press. `from` is the press: a close hands focus back to it explicitly
   * (Safari never focuses a pressed button, so the dialog's own restore can find only the body), and Clear finds the
   * row's ✕ from it. `closed` runs when the reader is done with it (the Show all sheet comes back).
   */
  open: (item: FeedView, from: HTMLElement, closed?: () => void) => void;
};
const AnswerSheetContext = createContext<Ctx | null>(null);
export const useAnswerSheet = (): Ctx | null => useContext(AnswerSheetContext);

/** `request` or `entry` once read, by what the item answers; neither while it is on its way. */
type Open = { n: number; item: FeedView; from: HTMLElement; closed?: () => void; request?: YourRequest; entry?: HistoryEntry };
type Answered = Awaited<ReturnType<typeof openAnswerAction>> | Awaited<ReturnType<typeof openOfferAnswerAction>>;

/** One read of an answer. The Friends badge is told here, once a read: two openings can share one read (`readAgain`). */
async function readAnswer(key: string, offered: boolean): Promise<Answered> {
  if (offered) return openOfferAnswerAction(key);
  const out = await openAnswerAction(key);
  if (out.ok && out.counted) announceAnswerSeen(new Date(out.request.answeredAt ?? 0).toISOString());
  return out;
}

/**
 * What's new's answer sheet. `onSeen` takes the item's diamond off for the visit; `onCleared` hides the item through
 * the row's own dismiss (`useFeedDismiss`), given the row's ✕ so focus moves as a ✕ press would.
 */
export function AnswerSheetProvider({ now, onSeen, onCleared, children }: {
  now: string;
  onSeen: (key: string) => void;
  onCleared: (key: string, from: HTMLElement, move?: boolean) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  // The opening on screen now, by its number: a reply that lands after its sheet closed, or after this left the page, finds
  // another number or none. The number holds while a fresh answer replaces the kept one.
  const current = useRef<number | null>(null);
  const openings = useRef(0);
  const up = open?.n ?? null;
  useLayoutEffect(() => {
    current.current = up;
    return () => {
      current.current = null;
    };
  }, [up]);
  async function openItem(item: FeedView, from: HTMLElement, closed?: () => void) {
    const key = `answer:${item.key}`;
    // Two presses in one frame: the second is not another open.
    if (current.current !== null) return;
    const n = ++openings.current;
    const fill = (out: Answered | null | undefined): Open => ({ n, item, from, closed, ...(out?.ok ? ("entry" in out ? { entry: out.entry } : { request: out.request }) : {}) });
    const kept = keptRead<Answered>(key);
    current.current = n;
    setOpen(fill(kept));
    // An answer to the reader's OFFER (You have it R2) opens the request-history row; an answer to their ask, their Your
    // requests row. Neither is a sheet the other can open: the server resolves the key to the one kind it names.
    const offered = item.offer === true;
    let failed = false;
    const out = await readAgain<Answered>(key, () => readAnswer(item.key, offered)).catch((e) => {
      captureClientError(offered ? "home.offer-answer-open" : "home.answer-open", e);
      failed = true;
      return null;
    });
    // The server marked an ask's answer seen whatever happens next (an offer's answer has no stamp: its diamond goes for
    // the visit), so the diamond and the count follow it.
    if (out?.ok) {
      onSeen(item.key);
    }
    // The reader closed the sheet while the open was out: they moved on, so the late reply opens nothing and goes nowhere.
    if (current.current !== n) return;
    // The read failed over an answer from earlier in the session: that answer stays, as it was.
    if (failed && kept?.ok) return;
    // Refused (cleared since, or the switch off) or failed: where the press went as it shipped (an offer's answer is
    // read on Request history).
    if (!out?.ok) {
      // The sheet's history entry stays under the new route: released by a close, its Back would cancel the push.
      leaveDialogsForNavigation();
      dropReads(key);
      setOpen(null);
      return router.push(offered ? "/friends/requests" : "/friends");
    }
    setOpen(fill(out));
  }
  return (
    <AnswerSheetContext.Provider value={{ open: (item, from, closed) => void openItem(item, from, closed) }}>
      {children}
      {open && open.item.offer === true && (
        <OfferAnswerSheet
          entry={open.entry ?? null}
          now={now}
          onClose={() => {
            const { from: back, closed } = open;
            setOpen(null);
            closed?.();
            requestAnimationFrame(() => {
              if (back.isConnected) back.focus();
            });
          }}
        />
      )}
      {open && open.item.offer !== true && (
        <AnswerSheet
          request={open.request ?? null}
          now={now}
          onClose={() => {
            const { from: back, closed } = open;
            setOpen(null);
            closed?.();
            // After the dialog's own restore, which runs as it unmounts.
            requestAnimationFrame(() => {
              if (back.isConnected) back.focus();
            });
          }}
          onCleared={() => {
            const row = open.from.closest("li")?.querySelector<HTMLElement>("[data-feed-dismiss]") ?? open.from;
            // Closed while the Clear was out: the request is gone, so its item goes too, but the reader is elsewhere
            // now (perhaps in another sheet), so focus stays where they put it.
            const still = current.current === open.n;
            dropAsks();
            if (still) setOpen(null);
            // From Show all, that sheet comes back and takes the focus itself.
            onCleared(open.item.key, row, still && !open.closed);
            if (still) open.closed?.();
          }}
        />
      )}
    </AnswerSheetContext.Provider>
  );
}

function AnswerSheet({ request, now, onClose, onCleared }: { request: YourRequest | null; now: string; onClose: () => void; onCleared: () => void }) {
  const toast = useSpareToast();
  const [busy, setBusy] = useState(false);
  const text = request ? requestText(request, new Date(now)) : null;
  async function clear() {
    if (busy || !request) return;
    setBusy(true);
    const ok = await closeSpareAction(request.id).then((o) => o.ok, () => false);
    setBusy(false);
    if (!ok) return toast.fail();
    onCleared();
  }
  return (
    <>
      <ModalChrome
        title={m.sheet.title}
        closeLabel={m.sheet.close}
        onClose={onClose}
        width={560}
        fit
        foot={
          // The way to the whole list: left on a phone, right from desktop (the board's pinned foot).
          <div className="flex min-h-[52px] items-center px-[16px] pb-[8px] [border-top:1px_solid_var(--border)] md:min-h-[46px] md:justify-end md:px-[18px] md:pb-0">
            <Link href="/friends#your-requests" className="flex min-h-[44px] items-center font-sans text-[13.5px] font-medium text-[color:var(--accent-text)] no-underline">
              {m.sheet.all}
              <PendingReporter href="/friends#your-requests" />
            </Link>
          </div>
        }
      >
        {request && text ? <div
          data-testid="answer-sheet-row"
          data-state={request.state}
          // The body stretches an only child, and at the minimum height that would stretch this row.
          className="mx-[16px] mb-[16px] mt-[14px] grid grow-0! grid-cols-[46px_minmax(0,1fr)] items-center gap-x-[12px] rounded-[14px] bg-[color:var(--surface-inset)] px-[14px] pb-[6px] pt-[12px] [border:1px_solid_var(--border)] md:mx-[18px] md:mb-[18px] md:mt-[16px] md:gap-x-[14px] md:px-[16px]"
        >
          {/* The picture spans the words and Clear, centred on both (R1b). */}
          <RequestPicture a={request} className="row-span-2 self-center" />
          <RequestText a={request} text={text} now={new Date(now)} />
          <button
            type="button"
            data-testid="answer-sheet-clear"
            {...personAttrs(
              { "aria-label": m.clearAria(request.holder.displayName, request.card.name) },
              "col-start-2 -ml-[2px] flex min-h-[44px] cursor-pointer items-center justify-self-start border-0 bg-transparent px-[2px] font-sans text-[13px] font-medium text-[color:var(--fg-muted)] aria-disabled:cursor-default md:mt-[4px] md:min-h-[32px]",
            )}
            {...waiting(busy)}
            onClick={() => void clear()}
          >
            {m.sheet.clear}
          </button>
        </div> : <AnswerRowLoading press />}
      </ModalChrome>
      {toast.node}
    </>
  );
}
