"use client";
// The table's play surface with the setter's guests seated after the table's own seats (D10 addendum, E3). A guest is
// not on The 99, so the server page cannot know one: they are read from this device after mount, numbered on from the
// table's highest seat (`seatsFrom`'s rule), and play with no deck. Over six seats in all, Start is unavailable as it
// is for an over-full table (G6): the surface gets no seats. Rendered once the read lands, so setup never opens on a
// table that is about to gain seats.
//
// Start a new game (the result's) asks for tonight's decks here, over the result: the table is read at the press, and Next
// hands the surface the seats and roster as they are then. A table whose seats cannot be read keeps the last game's.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { loadNewGameAction, type NewGameSetup, type TableNow } from "../../app/friends/table/setup-actions";
import { afterDialogsReleased, leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { trackerCopy } from "../../lib/copy/tracker";
import { captureClientError } from "../../lib/sentry/capture-client";
import { MAX_SEATS } from "../../lib/tracker/engine";
import type { PlaySeat } from "../../lib/tracker/seat";
import { readTableGuests, writeTableGuests, type TableGuest } from "../../lib/tracker/table-guests";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { PlaySurface } from "./play-surface";
import { TableNewGame, type NewGameReady } from "./table-new-game";

export function withGuests(seats: readonly PlaySeat[], guests: readonly { name: string }[]): PlaySeat[] | null {
  let next = Math.max(0, ...seats.map((s) => s.seat));
  const all = [
    ...seats,
    ...guests.map((g): PlaySeat => ({ seat: ++next, you: false, name: g.name, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true })),
  ];
  return all.length <= MAX_SEATS ? all : null;
}

type Asking = { press: number; go: () => void; setup: NewGameSetup | null };

/** `yours`: the viewer set the table, so its players and decks are theirs to change. */
export function TablePlay({ yours = false, ...props }: ComponentProps<typeof PlaySurface> & { yours?: boolean }) {
  const { tableId, roster, expiresAt, backHref } = props;
  const router = useRouter();
  const [guests, setGuests] = useState<TableGuest[] | null>(null);
  // The table as Start a new game last read it, until the page itself draws a newer one.
  const [read, setRead] = useState<{ over: string; now: TableNow } | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  // Only the newest press lands: a sheet closed while it reads or saves is not acted on by the late answer.
  const asked = useRef(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the guests exist only in the browser, so they are read after mount
    setGuests(readTableGuests(tableId));
  }, [tableId]);
  // Another page to open once the sheet has given its history entry back, so Back never lands on this table's old game.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!leaveTo || asking) return;
    return afterDialogsReleased(() => router.replace(leaveTo));
  }, [leaveTo, asking, router]);
  if (guests === null) return null;
  const now = read?.over === roster ? read.now : { roster, seats: props.seats };
  const seats = now.seats && guests.length > 0 ? withGuests(now.seats, guests) : now.seats;

  async function ask(go: () => void) {
    const mine = ++asked.current;
    setAsking({ press: mine, go, setup: null });
    try {
      const setup = await loadNewGameAction(tableId);
      if (mine !== asked.current) return;
      if (setup) return setAsking({ press: mine, go, setup });
      // The table closed, so no seat or deck can change: setup opens on the seats this device holds.
    } catch (e) {
      captureClientError("tracker.new-game-load", e);
      if (mine !== asked.current) return;
      // No connection is no reason to stop playing: the same seats and decks, and a line that says so.
      setToast({ id: Date.now(), text: trackerCopy.result.newGameOffline });
    }
    setAsking(null);
    go();
  }
  function close() {
    asked.current += 1;
    setAsking(null);
  }
  function ready({ press, go }: Asking, next: NewGameReady) {
    if (press !== asked.current) return;
    if (!next || next.tableId !== tableId) {
      writeTableGuests(tableId, [], expiresAt);
      if (next) writeTableGuests(next.tableId, next.guests, expiresAt);
      setLeaveTo(next ? `/friends/table/${next.tableId}/play` : "/play?from=table");
      close();
      return;
    }
    writeTableGuests(tableId, next.guests, expiresAt);
    // Too many seated for the tracker: the table's page says so beside its Start (S1).
    if (next.now.seats.length + next.guests.length > MAX_SEATS) {
      leaveDialogsForNavigation();
      close();
      router.push(backHref);
      return;
    }
    setGuests(next.guests);
    setRead({ over: roster, now: next.now });
    close();
    go();
  }

  return (
    <>
      <PlaySurface {...props} roster={now.roster} seats={seats} onNewGame={props.seats ? (go) => void ask(go) : undefined} />
      {asking ? <TableNewGame tableId={tableId} setup={asking.setup} pod={props.podName !== null} yours={yours} rows={Math.min(MAX_SEATS, seats?.length ?? MAX_SEATS)} guests={guests} onClose={close} onReady={(next) => ready(asking, next)} /> : null}
      <SocialToast toast={toast} onDone={() => setToast(null)} role="status" />
    </>
  );
}
