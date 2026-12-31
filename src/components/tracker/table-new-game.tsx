"use client";
// Start a new game at a Rule 0 table (approved 2026-12-31, addendum-new-game): tonight's decks open over the result, on
// the table as it stands now, and Next answers with the seats and roster the next game starts on. Who may change what is
// the table's own rule: its setter picks the players and any deck listed to them (Who's playing at a friends table, the
// pod's setup at a pod's), and anyone else changes only their own deck. A seat left as it was sends nothing, so a deck a
// friend swapped on their phone is never put back.

import { useRef } from "react";
import { closeTableAction, loadTableNowAction, reseatTableAction, setFriendsTableAction, type NewGameSetup, type TableNow } from "../../app/friends/table/setup-actions";
import { swapSeatDeckAction } from "../../app/friends/table/actions";
import type { PlayDeck } from "../../lib/tracker/play-setup";
import type { TableGuest } from "../../lib/tracker/table-guests";
import { SetupSheet } from "../rule-zero/setup-sheet";
import { WhoSheet, type DoneOutcome, type SeatPick, type SheetDeck, type SheetFriend } from "./who-sheet";

/** Next's answer: the table's seats now, with the guests kept on this device, or no table left (every friend was dropped). */
export type NewGameReady = { tableId: string; now: TableNow; guests: TableGuest[] } | null;

const sheetDecks = (decks: readonly PlayDeck[]): SheetDeck[] => decks.map((d) => ({ deckId: d.deckId, name: d.name, commanderName: d.commander.name, artCropUri: d.commander.artCropUri }));
const guestsOf = (picks: readonly SeatPick[]): TableGuest[] => picks.flatMap((p) => (p.kind === "guest" ? [{ key: p.key, name: p.name }] : []));
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

type Ask = { kind: "you"; deck: string | null } | { kind: "friend"; publicId: string; deck: string | null };

/** The friends table's seats as asked: a deck left alone is null, which a reseat reads as keep. */
export function friendsAsk(picks: readonly SeatPick[], was: readonly Ask[]): { seats: Ask[]; same: boolean } {
  const before = (p: Ask) => was.find((w) => (p.kind === "you" ? w.kind === "you" : w.kind === "friend" && w.publicId === p.publicId));
  const seats = picks.flatMap((p): Ask[] => (p.kind === "guest" ? [] : [{ ...p, deck: before(p) && before(p)!.deck === p.deck ? null : p.deck }]));
  return { seats, same: seats.length === was.length && seats.every((s) => before(s) !== undefined && s.deck === null) };
}

export function TableNewGame({
  tableId,
  setup,
  pod,
  yours,
  rows,
  guests,
  onClose,
  onReady,
}: {
  tableId: string;
  /** Null while the table is read: the sheet stands open on its seats' shapes. */
  setup: NewGameSetup | null;
  /** The table is a pod's, and the viewer set it: which sheet stands open before the read lands. */
  pod: boolean;
  yours: boolean;
  /** The seats the last game had, for those shapes. */
  rows: number;
  guests: readonly TableGuest[];
  onClose: () => void;
  onReady: (ready: NewGameReady) => void;
}) {
  // The pod's save reads the table back before the sheet lets go, so a table that cannot be read says so in the sheet.
  const saved = useRef<TableNow | null>(null);
  if (setup ? setup.kind === "pod" : pod && yours) {
    const seated = setup?.kind === "pod" ? setup.setup : null;
    return (
      <SetupSheet
        newGame
        rows={rows}
        setup={seated}
        onClose={onClose}
        onSave={async (seats) => {
          const was = (seated?.seated ?? []).map((s) => s.publicId);
          const same = seats.length === was.length && seats.every((s) => s.deck === null && was.includes(s.member));
          const out = same ? { ok: true as const, tableId } : await reseatTableAction(tableId, seats);
          if (!out.ok) return out;
          saved.current = await loadTableNowAction(tableId);
          return saved.current ? out : { ok: false, reason: "refused" };
        }}
        onDone={() => (saved.current ? onReady({ tableId, now: saved.current, guests: [] }) : undefined)}
      />
    );
  }

  // The pod's setup returned above; what is left opens Who's playing.
  const table = setup?.kind === "pod" ? null : setup;
  const locked = table ? table.kind === "seated" : !yours;
  const friends: SheetFriend[] =
    table?.kind === "friends"
      ? table.friends.map((f) => {
          const deck = table.held.find((h) => h.publicId === f.publicId)?.deck;
          return deck ? { ...f, held: { deckId: "", ...deck } } : f;
        })
      : table?.kind === "seated"
        ? table.others.map((s) => ({ publicId: seatKey(s.seat), displayName: s.name, art: null, decks: [], start: null, held: s.deck ? { deckId: "", ...s.deck } : null }))
        : [];
  const initial: SeatPick[] | undefined =
    table?.kind === "friends"
      ? [...table.picks, ...guests.map((g): SeatPick => ({ kind: "guest", key: g.key, name: g.name }))]
      : table?.kind === "seated"
        ? [{ kind: "you", deck: table.yours }, ...table.others.map((s): SeatPick => ({ kind: "friend", publicId: seatKey(s.seat), deck: null })), ...guests.map((g): SeatPick => ({ kind: "guest", key: g.key, name: g.name }))]
        : undefined;

  const next = async (picks: SeatPick[]): Promise<DoneOutcome> => {
    if (!table) return "failed";
    let id = tableId;
    if (table.kind === "seated") {
      const yours = picks.find((p) => p.kind === "you")?.deck ?? null;
      if (yours !== null && yours !== table.yours && !(await swapSeatDeckAction(tableId, yours)).ok) return "failed";
    } else {
      const { seats, same } = friendsAsk(picks, table.picks);
      if (!seats.some((s) => s.kind === "friend")) {
        // No friend left: the table closes, as Seats closes it, and a game of guests alone starts from Who's playing.
        if (!(await closeTableAction(tableId)).ok) return "failed";
        onReady(null);
        return "done";
      }
      if (!same) {
        const out = await setFriendsTableAction(seats, zone());
        if (!out.ok) return "failed";
        id = out.tableId;
      }
    }
    const now = await loadTableNowAction(id);
    if (!now) return "failed";
    onReady({ tableId: id, now, guests: guestsOf(picks) });
    return "done";
  };

  return (
    <WhoSheet
      newGame
      loading={!table}
      rows={rows}
      locked={locked}
      decks={table ? sheetDecks(table.decks) : []}
      start={null}
      ownArt={table?.kind === "friends" ? table.ownArt : null}
      friends={friends}
      initial={initial}
      onClose={onClose}
      onDone={next}
    />
  );
}

const seatKey = (seat: number) => `seat-${seat}`;
