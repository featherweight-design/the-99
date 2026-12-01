"use client";
// /play (life tracker entry addendum): a game with no Rule 0 table. Who's playing seats it, the tracker's setup takes it
// from there, and Change on setup's Players row goes back to the sheet. A game this device already holds for the
// account opens straight onto the tracker, so a reload or the app waking never asks who's playing again.
//
// The game is kept under the account's own key (`playTableId`), so a shared device never shows one account another's
// game. A guest is a name typed here: it lives in this game's device copy and nothing else, never the server.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { TRACKER_START_FROM } from "../../lib/analytics/engagement-events";
import { socialCopy } from "../../lib/copy/social";
import { NO_CAPTURE } from "../../lib/person-name";
import type { PlayDeck } from "../../lib/tracker/play-setup";
import { tableClosesAt } from "../../lib/rule-zero/rules";
import type { PlaySeat } from "../../lib/tracker/seat";
import { playLogHref } from "../../lib/tracker/quick-log";
import { heldGame, playTableId } from "../../lib/tracker/storage";
import { PlaySurface } from "./play-surface";
import { local } from "./use-game";
import { WhoSheet, type SeatPick, type SheetDeck, type SheetFriend } from "./who-sheet";

/** Where the sheet's friends come from. /play has none to offer until a pod-less table can seat them (B2). */
export const NO_FRIENDS: readonly SheetFriend[] = [];

export function QuickPlay({
  marker,
  decks,
  start,
  friends = NO_FRIENDS,
  undoNow = false,
  from = "direct",
}: {
  /** The account's one-way marker (`playMarker`): the held game's key on this device. */
  marker: string;
  decks: readonly PlayDeck[];
  start: string | null;
  friends?: readonly SheetFriend[];
  undoNow?: boolean;
  /** Where the reader came from, from /play's `?from=`: only the engagement registry's closed values reach an event. */
  from?: (typeof TRACKER_START_FROM)[number];
}) {
  const router = useRouter();
  const tableId = playTableId(marker);
  // Read after mount: the held game and the table's 6 am exist only in this browser.
  const [opened, setOpened] = useState<{ expiresAt: number; seats: readonly PlaySeat[] | null } | null>(null);
  const [picks, setPicks] = useState<SeatPick[] | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const s = local();
    const held = s ? heldGame(s, marker, Date.now()) : null;
    const expiresAt = held?.expiresAt ?? tableClosesAt(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone).getTime();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the held game exists only in the browser, so it is read after mount
    setOpened({ expiresAt, seats: held?.game.config.snapshot?.players ?? null });
    if (!held) setAsking(true);
  }, [marker]);

  if (!opened) return null;

  const sheetDecks: SheetDeck[] = decks.map((d) => ({ deckId: d.deckId, name: d.name, commanderName: d.commander.name, artCropUri: d.commander.artCropUri }));
  const sheet = asking ? (
    <WhoSheet
      decks={sheetDecks}
      start={start}
      friends={friends}
      initial={picks ?? (opened.seats ? picksFrom(opened.seats, decks) : undefined)}
      onClose={() => (opened.seats ? setAsking(false) : router.push("/"))}
      onDone={(next) => {
        setPicks(next);
        setOpened({ ...opened, seats: seatsFrom(next, decks, friends) });
        setAsking(false);
      }}
    />
  ) : null;

  if (!opened.seats) return sheet;
  // A guest's name is a plain string, which PersonName draws unmarked, and the board draws it in many places (panels,
  // seat map, sheet, result). One opt-out around the whole board keeps every one off PostHog's autocapture; `contents`
  // leaves the layout as it was. The Who's playing sheet is portaled outside this box and marks its guests itself.
  const guests = opened.seats.some((s) => s.guest);
  return (
    <>
      <div className={guests ? `contents ${NO_CAPTURE}` : "contents"} data-testid="play-board">
      <PlaySurface
        tableId={tableId}
        roster=""
        expiresAt={opened.expiresAt}
        seats={opened.seats}
        backHref="/"
        logHref={null}
        podName=""
        undoNow={undoNow}
        quick={{ from, onPlayers: () => setAsking(true), logHref: playLogHref }}
      />
      </div>
      {sheet}
    </>
  );
}

/**
 * The sheet's picks back from a held game's seats, for Change after a reload (the picks themselves live only in memory).
 * The viewer keeps their deck, found by name. A friend's seat carries no public id yet, so it is not rebuilt: /play
 * has no friends until B2, which keeps the id on the seat.
 */
function picksFrom(seats: readonly PlaySeat[], decks: readonly PlayDeck[]): SeatPick[] {
  return seats.flatMap((s): SeatPick[] => {
    if (s.guest) return typeof s.name === "string" ? [{ kind: "guest", key: `guest-${s.seat}`, name: s.name }] : [];
    if (s.you) return [{ kind: "you", deck: decks.find((d) => (s.deckId ? d.deckId === s.deckId : d.name === s.deck && d.commander.name === s.commander))?.deckId ?? null }];
    return [];
  });
}

/** The seats the sheet left, as the tracker draws them: seat numbers in seating order, the viewer's first. */
function seatsFrom(picks: readonly SeatPick[], decks: readonly PlayDeck[], friends: readonly SheetFriend[]): PlaySeat[] {
  return picks.map((p, i): PlaySeat => {
    const seat = i + 1;
    if (p.kind === "guest") return { seat, you: false, name: p.name, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true };
    if (p.kind === "you") {
      const d = decks.find((x) => x.deckId === p.deck) ?? null;
      return {
        seat,
        you: true,
        name: socialCopy.pods.you,
        art: d?.commander.artCropUri ?? null,
        partnerArt: d?.partner?.artCropUri ?? null,
        commander: d?.commander.name ?? "",
        partner: d?.partner?.name ?? null,
        partnerIsBackground: d?.partner?.background ?? false,
        deck: d?.name ?? null,
        ...(d ? { deckId: d.deckId } : {}),
      };
    }
    const f = friends.find((x) => x.publicId === p.publicId);
    const d = f?.decks.find((x) => x.deckId === p.deck) ?? null;
    return { seat, you: false, name: f?.displayName ?? "", art: d?.artCropUri ?? f?.art ?? null, partnerArt: null, commander: d?.commanderName ?? "", partner: null, deck: d?.name ?? null };
  });
}
