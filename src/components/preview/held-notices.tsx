"use client";
// Lists of one-line answers, and the dialogs and toasts that open over a page, on the admin's preview screens.
import { useState } from "react";
import { accountCopy } from "../../lib/copy/account";
import { creditsCopy } from "../../lib/copy/credits";
import { creditsPageCopy } from "../../lib/copy/credits-page";
import { joinCopy } from "../../lib/copy/join";
import { momentsCopy, type MomentCopy } from "../../lib/copy/moments";
import { previewScreensCopy } from "../../lib/copy/preview-screens";
import { reportCopy } from "../../lib/copy/report";
import { WEEKLY_FREE_CREDITS, type RunFunding } from "../../lib/model/allowance-rule";
import { creditAgain, creditFirst, creditShortStanding, creditTwo, type LineAllowance } from "../../lib/model/credit-line";
import type { Discovery } from "../../lib/rewards/rule";
import type { StateOf } from "../../lib/preview/screens";
import { ReportBody, type ReportDraft } from "../feedback/report-body";
import { RewardToast } from "../rewards/reward-toast";
import { DeleteAccount, type DeletePreview } from "../settings/delete-account";
import { PushHowSheet } from "../settings/push-how-sheet";
import { SocialToast } from "../social/social-toast";
import { CreditsText } from "../ui/credits-text";
import { GhostButton } from "../ui/button";
import { useHydrated } from "../ui/hydrated-art";
import { MutationError } from "../ui/mutation-error";

const nothing = () => {};
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const EMAIL = "you@example.com";
const where = previewScreensCopy.where;

export function Dialog({ children }: { children: (close: () => void) => React.ReactNode }) {
  const [up, setUp] = useState(true);
  // Every dialog is portalled into `document.body`, which the server's render does not have.
  const hydrated = useHydrated();
  return (
    <div className="flex flex-1 items-center justify-center p-[40px]">
      <GhostButton onClick={() => setUp(true)}>{previewScreensCopy.openAgain}</GhostButton>
      {hydrated && up && children(() => setUp(false))}
    </div>
  );
}

/** Lines the app shows one at a time, each under what brings it up. */
function LineList({ rows }: { rows: readonly { at?: string; line: React.ReactNode }[] }) {
  return (
    <ul className="mx-auto my-0 flex w-full max-w-[720px] list-none flex-col gap-[14px] px-[16px] py-[20px] md:px-[34px]">
      {rows.map(({ at, line }, i) => (
        <li key={i} className="flex flex-col gap-[4px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] p-[12px_14px]">
          {at && <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{at}</span>}
          {line}
        </li>
      ))}
    </ul>
  );
}

const TIPS: readonly MomentCopy[] = [
  momentsCopy.topOff(3), momentsCopy.suggestedChanges, momentsCopy.proposedCuts(4), momentsCopy.sampleHand, momentsCopy.manaBalance, momentsCopy.standIns("$12"),
  momentsCopy.friendSpares, momentsCopy.cardAssignments, momentsCopy.findADeck, momentsCopy.wishlist, momentsCopy.matchups, momentsCopy.friendsAfterGameBar,
  momentsCopy.helpMeChoose, momentsCopy.lineup, momentsCopy.precons, momentsCopy.collectionSync,
];
/** The bubble's own two pieces of text; its place beside a control is the one thing not drawn. */
export const HeldTips = () => (
  <LineList rows={TIPS.map(({ tool, line }) => ({ line: <p className="m-0 max-w-[300px] text-[13px] leading-[1.5] text-[color:var(--fg-body)]"><b className="font-semibold text-[color:var(--fg)]">{tool}</b> <span>{line}</span></p> }))} />
);

export function HeldCreditLines({ nowMs }: { nowMs: number }) {
  const now = new Date(nowMs);
  const later = new Date(nowMs + 5 * HOUR);
  const base: LineAllowance = { used: 0, limit: 1, nextAt: null, reopensAt: null, payments: true };
  const out = { ...base, used: 1, nextAt: later, reopensAt: later };
  const week = { ...base, weekly: true, limit: WEEKLY_FREE_CREDITS };
  const nextWeek = new Date(nowMs + 4 * DAY);
  const weekOut = { ...week, used: WEEKLY_FREE_CREDITS, nextAt: nextWeek, reopensAt: nextWeek };
  const twoOf = (a: LineAllowance, funding: RunFunding) => {
    const t = creditTwo(a, funding, now);
    return t ? [t.lead, t.why, t.count].filter(Boolean).join(" ") : "";
  };
  const rows: [string, string][] = [
    [where.free, creditFirst(base, now)],
    [where.again, creditAgain(base, now)],
    [where.withPaid, creditFirst({ ...base, pack: 24 }, now)],
    [where.paidNext, creditFirst({ ...out, pack: 24 }, now)],
    [where.welcomeNext, creditFirst({ ...out, welcome: 8, welcomeExpiresAt: new Date(nowMs + 2 * DAY) }, now)],
    [where.planExpiring, creditFirst({ ...base, plan: 12, planExpiring: 12, planExpiresAt: new Date(nowMs + 2 * DAY) }, now)],
    [where.none, creditFirst(out, now)],
    [where.dailyLimit, creditFirst({ ...out, pack: 30, paidUsedToday: 20, paidLimit: 20, paidBackAt: later }, now)],
    [where.two, twoOf({ ...base, limit: 2 }, { source: "free", units: 2, freeLeft: 2, freeAfter: 0 })],
    [where.twoPaid, twoOf({ ...base, pack: 24 }, { source: "paid", units: 2 })],
    [where.weekFree, creditFirst(week, now)],
    [where.weekLots, creditFirst({ ...week, earned: 3, gift: 9 }, now)],
    [where.weekWelcome, creditFirst({ ...week, limit: 0, welcome: 7, earned: 2, welcomeExpiresAt: new Date(nowMs + 9 * DAY) }, now)],
    [where.weekEarned, creditFirst({ ...weekOut, earned: 3 }, now)],
    [where.weekNone, creditFirst(weekOut, now)],
    [where.weekTwoFree, twoOf(week, { source: "free", units: 2, freeLeft: WEEKLY_FREE_CREDITS, freeAfter: WEEKLY_FREE_CREDITS - 2 })],
    [where.weekNoMix, twoOf({ ...week, used: 2, earned: 3 }, { source: "paid", units: 2 })],
    [where.weekShort, creditShortStanding({ ...week, used: 2, nextAt: nextWeek }, now)],
    [where.weekTwo, twoOf({ ...weekOut, earned: 3 }, { source: "paid", units: 2 })],
    [where.paused, creditsCopy.paused],
    [where.ownerShare, creditsCopy.ownerShare(now)],
  ];
  return <LineList rows={rows.map(([at, text]) => ({ at, line: <div className="text-[13px] leading-[1.55] text-[color:var(--fg-body)]"><CreditsText text={text} /></div> }))} />;
}

const LANDED: Record<StateOf<"rewardToast">, { keys: readonly (Discovery | "week")[]; earned: number }> = {
  scan: { keys: ["scan"], earned: 1 }, tools: { keys: ["tools"], earned: 2 }, friend: { keys: ["friend"], earned: 3 }, tracker: { keys: ["tracker"], earned: 4 },
  trade: { keys: ["trade"], earned: 5 }, feedback: { keys: ["feedback"], earned: 3 }, week: { keys: ["week"], earned: 3 },
  many: { keys: ["friend", "feedback", "week"], earned: 2 }, all: { keys: ["trade"], earned: 6 },
};
export const HeldRewardToast = ({ state }: { state: StateOf<"rewardToast"> }) => <Dialog>{(close) => <RewardToast {...LANDED[state]} onDone={close} />}</Dialog>;

const BUY = creditsPageCopy.buy;
const OUTCOME = creditsPageCopy.plan.outcome;
export const HeldCreditRefusals = () => <LineList rows={[...Object.values(BUY), ...Object.values(OUTCOME), creditsPageCopy.ret.toast].map((line) => ({ line: <MutationError message={line} /> }))} />;

export const HeldPushSteps = ({ state }: { state: StateOf<"pushSteps"> }) => <Dialog>{(close) => <PushHowSheet browser={state} onClose={close} />}</Dialog>;

const DELETE: Record<Exclude<StateOf<"deleteAccount">, "deleted">, DeletePreview> = {
  confirm: { screen: "d1" },
  failed: { screen: "d1", line: accountCopy.del.failed },
  password: { screen: "d2", kind: "password", email: EMAIL },
  wrongPassword: { screen: "d2", kind: "password", email: EMAIL, line: accountCopy.del.wrongPassword },
  code: { screen: "d2", kind: "code", email: EMAIL },
  wrongCode: { screen: "d2", kind: "code", email: EMAIL, line: joinCopy.codeWrong },
  google: { screen: "d2", kind: "google", email: EMAIL },
};
export function HeldDelete({ state }: { state: StateOf<"deleteAccount"> }) {
  if (state === "deleted") return <Dialog>{(close) => <SocialToast toast={{ id: 1, text: accountCopy.deleted }} onDone={close} role="status" />}</Dialog>;
  return <Dialog>{(close) => <DeleteAccount facts={{ held: { plan: 12, pack: 8 }, planLive: true, methods: ["password"] }} preview={DELETE[state]} onClose={close} />}</Dialog>;
}

export function HeldReport({ state }: { state: StateOf<"report"> }) {
  const draft: ReportDraft = {
    what: "", setWhat: nothing, doing: "", setDoing: nothing, phase: state === "sent" ? "sent" : "form", ready: false, dirty: false, send: async () => {}, clearToast: nothing, toast: null,
  };
  return (
    <div className="mx-auto w-full max-w-[520px] px-[16px] py-[20px]">
      {state === "failed" ? <LineList rows={[reportCopy.failed, reportCopy.failedLimited].map((line) => ({ line: <MutationError message={line} /> }))} /> : <ReportBody draft={draft} layout="page" onClose={nothing} />}
    </div>
  );
}
