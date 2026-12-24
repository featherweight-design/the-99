"use client";
// The setter's `Seats` in the table's head (README §3: "reopens setup with the seats kept"; boards `R1 - Read-Phone`,
// `R2 - Read-Desktop`, `.btn.gho.sm`). The press reads setup for this table through the setter's grant, opens the
// sheet, and saves through `reseatTableAction`; the page then redraws from the server. A pod-less (friends) table has
// no pod setup (D10 addendum, G3/E4): Seats reopens Who's playing with the picks and the guests kept on this device,
// and reseats through the same Done a Home start uses (`seatTable`); dropping every friend closes the table.

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loadFriendsTableSeatsAction, loadTableSetupAction, reseatTableAction, type FriendsTableSeatsSetup } from "../../app/friends/table/setup-actions";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { tableClosesAt } from "../../lib/rule-zero/rules";
import { readTableGuests, writeTableGuests } from "../../lib/tracker/table-guests";
import { seatTable } from "../tracker/quick-play";
import { WhoSheet, type DoneOutcome, type SeatPick } from "../tracker/who-sheet";
import { GhostButton } from "../ui/button";
import { captureClientError } from "../../lib/sentry/capture-client";
import { TOUCH_HIT } from "../ui/touch-hit";
import { SetupSheet, type SetupData } from "./setup-sheet";

type Who = FriendsTableSeatsSetup & { guests: SeatPick[] };

export function SeatsButton({ tableId, className, friendsTable = false, closesAt }: { tableId: string; className?: string; friendsTable?: boolean; closesAt?: number }) {
  const router = useRouter();
  // Never kept for the session: these are the table's own seats, which the save writes over.
  const [open, setOpen] = useState<{ setup: SetupData; invites: boolean } | "reading" | null>(null);
  const [who, setWho] = useState<Who | "reading" | null>(null);
  const [failed, setFailed] = useState(false);
  // Only the newest press lands: a sheet closed while it reads is not opened again by the late answer.
  const asked = useRef(0);
  async function press() {
    const mine = ++asked.current;
    setFailed(false);
    if (friendsTable) setWho("reading");
    else setOpen("reading");
    try {
      if (friendsTable) {
        const out = await loadFriendsTableSeatsAction(tableId);
        if (mine !== asked.current) return;
        setWho(out ? { ...out, guests: readTableGuests(tableId).map((g): SeatPick => ({ kind: "guest", key: g.key, name: g.name })) } : null);
        if (!out) router.refresh();
        return;
      }
      const out = await loadTableSetupAction(tableId);
      if (mine !== asked.current) return;
      // Null when the table closed or the reader is no longer its setter: the page's own next draw says which.
      setOpen(out);
      if (!out) router.refresh();
    } catch (e) {
      captureClientError("rule-zero.seats-load", e);
      if (mine === asked.current) setFailed(true);
    }
  }
  function close() {
    asked.current += 1;
    setWho(null);
    setOpen(null);
  }
  const seats = who === "reading" ? null : who;
  const read = open === "reading" ? null : open;
  const retry = failed ? () => void press() : undefined;
  return (
    <>
      <GhostButton
        type="button"
        aria-haspopup="dialog"
        onClick={() => void press()}
        className={`${TOUCH_HIT} inline-flex min-h-[36px] flex-none items-center justify-center whitespace-nowrap rounded-[8px] px-[13px] text-[13px] ${className ?? ""}`}
      >
        {ruleZeroCopy.page.seats}
      </GhostButton>
      {who ? (
        <WhoSheet
          loading={!seats}
          onRetry={retry}
          decks={(seats?.decks ?? []).map((d) => ({ deckId: d.deckId, name: d.name, commanderName: d.commander.name, artCropUri: d.commander.artCropUri }))}
          start={null}
          ownArt={seats?.ownArt ?? null}
          friends={seats?.friends ?? []}
          initial={seats ? [...seats.picks, ...seats.guests] : undefined}
          onClose={close}
          onDone={async (next): Promise<DoneOutcome> => {
            const seated = await seatTable(next, { table: tableId, roster: "" });
            if (seated.kind !== "done") return seated.kind;
            const guests = next.flatMap((p) => (p.kind === "guest" ? [{ key: p.key, name: p.name }] : []));
            // No friend left closed the table (the shipped rule), so its guests go with it. They are kept until the table's
            // own close, under the id the reseat answered.
            const until = closesAt ?? tableClosesAt(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC").getTime();
            writeTableGuests(tableId, [], until);
            if (seated.table) writeTableGuests(seated.table.id, guests, until);
            close();
            router.refresh();
            return "done";
          }}
        />
      ) : null}
      {open ? (
        <SetupSheet
          setup={read?.setup ?? null}
          onRetry={retry}
          onClose={close}
          onSave={(seats) => reseatTableAction(tableId, seats)}
          onDone={() => {
            close();
            router.refresh();
          }}
          onInvite={
            read?.invites
              ? () => {
                  // The sheet's history entry stays under /friends: released by a close, its Back would cancel the push.
                  leaveDialogsForNavigation();
                  close();
                  router.push("/friends?invite=new");
                }
              : undefined
          }
        />
      ) : null}
    </>
  );
}
