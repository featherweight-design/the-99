"use client";
// Friends, trades and game night on the admin's preview screens. The people come from `lib/social/preview-people.ts`, as props.
import { socialCopy } from "../../lib/copy/social";
import type { InviteCount } from "../../lib/invites/rules";
import type { ThirdPartyName } from "../../lib/person-name";
import type { StateOf } from "../../lib/preview/screens";
import type { LinkOwner } from "../../lib/social/link-landing";
import type { TradeListRow } from "../../lib/social/trade-reads";
import { startGame, type SeatState } from "../../lib/tracker/engine";
import { SetupSheet } from "../rule-zero/setup-sheet";
import { FriendSharesDown, FriendSharesOpen } from "../social/friend-share-empty";
import { InviteNew } from "../social/invite-new";
import { RequestHistory } from "../social/request-history";
import { RequestsBox } from "../social/requests-box";
import { TradeRows } from "../social/trade-rows";
import { Result } from "../tracker/result";

const nothing = () => {};
const DAY = 86_400_000;
const Column = ({ children }: { children: React.ReactNode }) => <div className="mx-auto w-full max-w-[720px] px-[16px] py-[20px] md:px-[34px]">{children}</div>;

export function HeldShares({ state, friend, nowMs }: { state: StateOf<"friendSpares">; friend: LinkOwner; nowMs: number }) {
  const who = { name: friend.displayName, commander: friend.commander };
  return (
    <Column>
      {state === "noSpares"
        ? <FriendSharesOpen {...who} title={socialCopy.friendPage.spares.emptyTitle(friend.displayName)} />
        : <FriendSharesDown publicId={friend.publicId} {...who} myAskAt={state === "asked" ? new Date(nowMs - DAY) : null} nowMs={nowMs} />}
    </Column>
  );
}

const NONE = { rows: [], rest: 0, restWaiting: 0 };
export function HeldTrades({ state, rows, nowMs }: { state: StateOf<"trades">; rows: TradeListRow[]; nowMs: number }) {
  const now = new Date(nowMs);
  switch (state) {
    case "everyState": return <Column><TradeRows rows={rows} now={now} onOpen={nothing} /></Column>;
    case "noRequests": return <Column><RequestsBox waiting={null} mine={null} waitingCount={0} mineCount={0} unseenAnswer={false} history={false} trades={{ ...NONE, now }} notices={[]} /></Column>;
    case "noHistory": return <Column><RequestHistory asked={{ entries: [], next: null }} ofYou={{ entries: [], next: null }} trades={{ rows: [], next: null }} hiddenCount={0} nowMs={nowMs} /></Column>;
  }
}

const COUNT: Record<StateOf<"inviteSomeone">, InviteCount> = {
  ready: { left: 4, waiting: 1, liveQr: false, qrUntil: null, out: false },
  noInvites: { left: 0, waiting: 3, liveQr: false, qrUntil: null, out: true },
};
export const HeldInvite = ({ state }: { state: StateOf<"inviteSomeone"> }) => (
  <Column><InviteNew count={COUNT[state]} onShowQr={nothing} qrPending={false} say={nothing} onRefresh={nothing} emailOnly /></Column>
);

/** Rule 0's setup before its players land, and when they don't: the two states no saved pod can hold. */
export const HeldSetup = ({ state, podName }: { state: StateOf<"ruleZeroSetup">; podName: ThirdPartyName }) => (
  <SetupSheet setup={null} podName={podName} onRetry={state === "failed" ? nothing : undefined} onClose={nothing} onSave={async () => ({ ok: false, reason: "refused" })} onDone={nothing} />
);

export function HeldResult({ state, friend, nowMs }: { state: StateOf<"gameOver">; friend: LinkOwner; nowMs: number }) {
  const seats = [0, 1, 2, 3].map((seat) => ({ seat, commanders: 1 as const }));
  const startedAt = nowMs - 74 * 60_000;
  const winners = state === "draw" ? [0, 1] : state === "youWon" ? [0] : [1];
  const start = startGame({ tableId: "preview", startingLife: 40, seats, first: 0, layout: "grid", startedAt });
  const outs: SeatState["out"][] = [{ reason: { kind: "poison" }, round: 6, entry: 1 }, { reason: { kind: "commander", from: winners[0], cmdr: 0 }, round: 8, entry: 2 }, { reason: { kind: "life" }, round: 9, entry: 3 }];
  const game = { ...start, winners, round: 9, entries: 4, seats: start.seats.map((s) => (winners.includes(s.seat) ? { ...s, life: 11 } : { ...s, life: 0, out: outs.pop() ?? null })) };
  const names = ["You", friend.displayName, "Guest 1", "Guest 2"];
  return (
    <div className="relative min-h-[720px] flex-1">
      <Result
        state={game}
        seats={seats.map(({ seat }) => ({ seat, you: seat === 0, name: names[seat], art: null, partnerArt: null, commander: "", partner: null, deck: null }))}
        podName={null} startedAt={startedAt} endedAt={nowMs} saved="saved" logHref="/decks" backHref="/" tablet={false} closed={null} closesAt={null} undo={null} logged={null}
        onRematch={nothing} onNewGame={nothing}
      />
    </div>
  );
}
