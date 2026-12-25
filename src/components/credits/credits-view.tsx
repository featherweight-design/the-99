"use client";
// /credits (buying credits, U1, U4): the head, the Checkout return band, the balance, the pack offers (or, while a
// dispute pauses buying, the pause band in their place), the purchase history and the refund line. The server reads
// and decides (`buildCreditsModel`); this draws, and holds the state a press changes: the toast, and whether the
// offers are still on sale. A Buy press the server answers as `off` takes the section away, and one answered as
// `blocked` (a pause set after the page was read) puts the pause band in its place, so no dead press is left behind.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CreditsHead, PAGE } from "./credits-head";
import { creditsPageCopy } from "../../lib/copy/credits-page";
import type { CreditsModel } from "../../lib/payments/page-model";
import type { ReturnRead } from "../../lib/payments/return-rule";
import { Balance, type BalanceWelcome } from "./balance";
import { CreditsToast, type CreditsToastState } from "./credits-toast";
import { History } from "./history";
import { PackOffers, type BuyFailure } from "./pack-offers";
import { PauseBand } from "./pause-band";
import { rewardsCopy } from "../../lib/copy/rewards";
import { DeckBox, DeckBoxBand } from "../decks/deck-box";
import type { RewardsState } from "../../lib/rewards/rule";
import { RewardRows } from "../rewards/rewards-list";
import { PlanCard, type PlanTiming } from "./plan-card";
import { CancelledBand, ReturnBand, type BandTiming } from "./return-band";

const c = creditsPageCopy;

/** How the reader came back from Checkout: closed on Stripe's page, or finished (with the Session to follow). */
export type ReturnProp = { kind: "cancelled" } | { kind: "done"; sessionId: string; initial: ReturnRead | null };

export function CreditsView({ model, ret, timing, planTiming, welcome = null, rewards = null }: {
  model: CreditsModel;
  ret: ReturnProp | null;
  timing?: BandTiming;
  planTiming?: PlanTiming;
  /** The Welcome cell's `Where they work` and its sheet (welcome credits R2), or null: no lot, or every row off. */
  welcome?: BalanceWelcome | null;
  /** Reward credits: what is earned so far, or null with the switch off. It stays once all six are done, for the weekly one. */
  rewards?: RewardsState | null;
}) {
  const router = useRouter();
  const [toast, setToast] = useState<CreditsToastState | null>(null);
  // What a Buy press was answered (`off` or `blocked`), and the model it was answered against: it stands only until the
  // server's next read, so a refresh that finds the switch back on or the pause cleared draws what the server says.
  const [answered, setAnswered] = useState<{ reason: "off" | "blocked"; model: CreditsModel } | null>(null);
  const local = answered?.model === model ? answered.reason : null;
  const onSale = local === null;
  const paused = model.paused || local === "blocked";
  const [added, setAdded] = useState<number | null>(ret?.kind === "done" && ret.initial?.kind === "added" ? ret.initial.units : null);
  const plan = model.plan;
  // Payments are off for this reader when no offers are drawn: the plan card keeps Cancel and Update card only (O2, O3).
  const reduced = model.offers === null || !onSale;
  const hasCards = (plan !== null && plan !== undefined && plan.state !== "offer") || Boolean(model.offers && onSale);
  const say = (text: string, detail?: string) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text, detail }));

  function buyFailed(reason: BuyFailure) {
    say(c.buy[reason]);
    // Payments went off for this reader, or their buying was paused: the offer is gone rather than left as a press that
    // cannot work, and a pause raises the band in its place.
    if (reason === "off" || reason === "blocked") setAnswered({ reason, model });
  }

  return (
    <div className={PAGE}>
      <CreditsHead />
      {ret?.kind === "cancelled" ? <CancelledBand /> : null}
      {ret?.kind === "done" ? (
        <ReturnBand
          sessionId={ret.sessionId}
          planRenews={model.plan?.state === "active" ? model.plan.on : null}
          initial={ret.initial}
          timing={timing}
          onAdded={(units) => {
            setAdded(units);
            // The cells are the server's: re-read them, so the total and the Packs cell carry what landed.
            router.refresh();
          }}
          onReadFailed={() => say(c.ret.toast, c.ret.toastDetail)}
          onReceiptFailed={() => say(c.hist.receiptFailed)}
        />
      ) : null}
      <Balance total={model.total} cells={model.cells} freeLimit={model.freeLimit} nextAtMs={model.nextAtMs} weekly={model.weekly} added={added} paidToday={model.paidToday} welcome={welcome} />
      {/* `contents` below `md`, so the sections stack in the page's own column as ever; two columns from `md` (K2 to K5). */}
      {hasCards ? (
      <div className="contents md:grid md:grid-cols-2 md:items-stretch md:gap-[18px]">
        {plan && plan.state !== "offer" ? <PlanCard plan={plan} reduced={reduced} timing={planTiming} onToast={say} onFailure={buyFailed} /> : null}
        {model.offers && onSale ? (
          <PackOffers offers={model.offers} onFailure={buyFailed} lead={plan?.state === "offer" ? <PlanCard plan={plan} reduced={reduced} timing={planTiming} onToast={say} onFailure={buyFailed} /> : undefined} />
        ) : null}
      </div>
      ) : null}
      {/* B1: a dispute paused buying, so the band stands where the offers would. */}
      {paused ? <PauseBand /> : null}
      {rewards ? (
        <DeckBox aria-labelledby="credits-earn" className="mt-0! md:mt-0!">
          <DeckBoxBand id="credits-earn" title={rewardsCopy.head} />
          <p className="m-0 px-[14px] py-[11px] text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)] border-b border-solid border-b-[color:var(--border)]">{rewardsCopy.sub}</p>
          <RewardRows state={rewards} columns />
        </DeckBox>
      ) : null}
      <History items={model.history} onReceiptFailed={() => say(c.hist.receiptFailed)} />
      <CreditsToast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}
