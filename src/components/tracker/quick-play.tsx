"use client";
// /play (life tracker entry addendum): a game with no Rule 0 table. Who's playing seats it, the tracker's setup takes it
// from there, and Change on setup's Players row goes back to the sheet. A game this device already holds for the
// account opens straight onto the tracker, so a reload or the app waking never asks who's playing again.
//
// The game is kept under the account's own key (`playTableId`), so a shared device never shows one account another's
// game. A guest is a name typed here: it lives in this game's device copy and nothing else, never the server.
//
// With a friend picked, Done sets the viewer's friends table (entry B2, C6; lane A3's pod-less table) from the picks
// less the guests, and the game takes the table's seat numbers and roster, so its result saves there and the friends get
// Game to log. Guests keep the seats after the table's. Change that drops every friend closes that table.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { closeTableAction, loadFriendsTableAction, setFriendsTableAction, setTableAction, type FriendsTableSeats } from "../../app/friends/table/setup-actions";
import { afterDialogsReleased, leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import type { PlayPod } from "../../lib/social/play-pods";
import type { TRACKER_START_FROM } from "../../lib/analytics/engagement-events";
import { socialCopy } from "../../lib/copy/social";
import { trackerCopy } from "../../lib/copy/tracker";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { captureClientError } from "../../lib/sentry/capture-client";
import { NO_CAPTURE } from "../../lib/person-name";
import type { PlayDeck } from "../../lib/tracker/play-setup";
import { tableClosesAt } from "../../lib/rule-zero/rules";
import type { PlaySeat } from "../../lib/tracker/seat";
import { playLogHref } from "../../lib/tracker/quick-log";
import { isOver, replay, type Game } from "../../lib/tracker/engine";
import { discardGame, heldGame, playTableId } from "../../lib/tracker/storage";
import { writeTableGuests } from "../../lib/tracker/table-guests";
import { mirrorUrl } from "../../lib/url/mirror";
import { PlaySurface } from "./play-surface";
import type { StackSearch } from "./stack-guide";
import { local } from "./use-game";
import { WhoSheet, type DoneOutcome, type SeatPick, type SheetDeck, type SheetFriend } from "./who-sheet";

/** No friends to offer: an account with none, or a caller that passes none. */
export const NO_FRIENDS: readonly SheetFriend[] = [];

/** No pods to offer: an account in none, or a caller that passes none. */
export const NO_PODS: readonly PlayPod[] = [];

/** The friends table a /play game is seated at: where its result saves, and the roster that seals it. */
export type Server = { table: string; roster: string };

export function QuickPlay({
  marker,
  decks,
  start,
  ownArt = null,
  closeHref = "/",
  friends = NO_FRIENDS,
  pods = NO_PODS,
  undoNow = false,
  from = "direct",
  stackSearch,
}: {
  /** The account's one-way marker (`playMarker`): the held game's key on this device. */
  marker: string;
  decks: readonly PlayDeck[];
  /** The deck chosen for this game (Track a game on a deck), else null: the seat then draws `ownArt` (#3564). */
  start: string | null;
  /** The viewer's signature card art, for their seat and tile when no deck is on it; null draws initials. */
  ownArt?: string | null;
  /** Where closing Who's playing before a game starts goes: the deck a Track a game came from, else Home (#3565). */
  closeHref?: string;
  friends?: readonly SheetFriend[];
  /** The viewer's pods, one "Play as a pod" chip each on Who's playing. */
  pods?: readonly PlayPod[];
  undoNow?: boolean;
  /** Where the reader came from, from /play's `?from=`: only the engagement registry's closed values reach an event. */
  from?: (typeof TRACKER_START_FROM)[number];
  /** Card search for the stack guide; absent while its switch is off. */
  stackSearch?: StackSearch;
}) {
  const router = useRouter();
  const tableId = playTableId(marker);
  // Read after mount: the held game and the table's 6 am exist only in this browser.
  const [opened, setOpened] = useState<{ expiresAt: number; seats: readonly PlaySeat[] | null; server: Server | null } | null>(null);
  const [picks, setPicks] = useState<SeatPick[] | null>(null);
  const [asking, setAsking] = useState(false);
  // Start a new game, while Who's playing is open for it: what sets the ended game aside and opens setup.
  const [next, setNext] = useState<{ go: () => void } | null>(null);
  // Counts the sheet's closings: a Next still saving when a new game's sheet is closed leaves the ended game standing.
  const closings = useRef(0);
  // A Rule 0 table to open once Who's playing has given its history entry back (D10 G2).
  const [tableTo, setTableTo] = useState<string | null>(null);
  const [toast, setToast] = useState<SocialToastState | null>(null);
  // `?from=` is read once, as the page opened. The strip below makes Next adopt the bare address, which hands this
  // component `from="direct"`; the mount read must not run again on it, or it would reseat a sheet already in use.
  const openedFrom = useRef(from);

  useEffect(() => {
    const s = local();
    let held = s ? heldGame(s, marker, Date.now()) : null;
    // An ended game that is done (logged, or with nothing to log) gives way to a fresh Who's playing (#3567).
    if (s && held && startsFresh(held.game, openedFrom.current)) {
      discardGame(s, tableId);
      held = null;
    }
    const expiresAt = held?.expiresAt ?? tableClosesAt(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone).getTime();
    const snap = held?.game.config.snapshot;
    setOpened({ expiresAt, seats: snap?.players ?? null, server: snap?.table ? { table: snap.table, roster: snap.roster } : null });
    if (!held) setAsking(true);
    // `?from=` is read once: it leaves the address bar, so a reload is not a fresh Start and keeps the result it shows.
    const url = new URL(window.location.href);
    if (url.searchParams.has("from")) {
      url.searchParams.delete("from");
      mirrorUrl(url);
    }
  }, [marker, tableId]);

  // The sheet's own entry comes off first, so the table's replace lands on /play's entry and Back from the table goes to
  // where Start was pressed, not to a fresh Who's playing.
  useEffect(() => {
    if (!tableTo || asking) return;
    return afterDialogsReleased(() => router.replace(tableTo));
  }, [tableTo, asking, router]);

  if (!opened) return null;

  // The result's Start a new game: Who's playing opens over it on the decks, with the last game's players and decks. The
  // ended game is set aside only once Next is pressed, so closing the sheet comes back to it. It is not lost then either:
  // its result was saved when it ended (a table's result, or the player's own tracker game), so it waits in Game to log
  // on Home. The toast says so unless a log already drew it.
  const setAside = () => {
    const s = local();
    const held = s ? heldGame(s, marker, Date.now()) : null;
    if (s) discardGame(s, tableId);
    if (held && held.game.loggedAt === undefined) setToast({ id: Date.now(), text: trackerCopy.result.newGameKept });
  };
  const stopAsking = () => {
    closings.current++;
    setAsking(false);
    setNext(null);
  };

  const sheetDecks: SheetDeck[] = decks.map((d) => ({ deckId: d.deckId, name: d.name, commanderName: d.commander.name, artCropUri: d.commander.artCropUri }));
  const sheet = asking ? (
    <WhoSheet
      newGame={next !== null}
      decks={sheetDecks}
      start={start}
      ownArt={ownArt}
      friends={friends}
      pods={pods}
      initial={picks ?? (opened.seats ? picksFrom(opened.seats, decks) : undefined)}
      onClose={() => (opened.seats ? stopAsking() : router.push(closeHref))}
      onPod={async (podId): Promise<DoneOutcome> => {
        const open = closings.current;
        const out = await seatPod(podId, pods);
        if (out.kind !== "done") return out.kind;
        if (next && open !== closings.current) return "done";
        if (next) setAside();
        leaveDialogsForNavigation();
        router.push(`/friends/table/${out.tableId}`);
        return "done";
      }}
      onDone={async (seats): Promise<DoneOutcome> => {
        const open = closings.current;
        const seated = await seatTable(seats, opened.server);
        if (seated.kind !== "done") return seated.kind;
        if (next && open !== closings.current) return "done";
        // A friend seated means a Rule 0 check (D10 G1, G2): the table page replaces /play in history, and the
        // guests, who are not on The 99, stay on this device for that table until its 6 am close (G4).
        if (next) setAside();
        if (seated.table) {
          const guests = seats.flatMap((p) => (p.kind === "guest" ? [{ key: p.key, name: p.name }] : []));
          writeTableGuests(seated.table.id, guests, tableClosesAt(new Date(), zone() ?? "UTC").getTime());
          setTableTo(`/friends/table/${seated.table.id}?from=home`);
          stopAsking();
          return "done";
        }
        setPicks(seats);
        setOpened({ ...opened, seats: seatsFrom(seats, decks, friends, null, ownArt), server: null });
        next?.go();
        stopAsking();
        return "done";
      }}
    />
  ) : null;

  const toastEl = <SocialToast toast={toast} onDone={() => setToast(null)} role="status" />;
  if (!opened.seats) return (
    <>
      {sheet}
      {toastEl}
    </>
  );
  // A guest's name is a plain string, which PersonName draws unmarked, and the board draws it in many places (panels,
  // seat map, sheet, result). One opt-out around the whole board keeps every one off PostHog's autocapture; `contents`
  // leaves the layout as it was. The Who's playing sheet is portaled outside this box and marks its guests itself.
  const guests = opened.seats.some((s) => s.guest);
  return (
    <>
      <div className={guests ? `contents ${NO_CAPTURE}` : "contents"} data-testid="play-board">
      <PlaySurface
        tableId={tableId}
        roster={opened.server?.roster ?? ""}
        expiresAt={opened.expiresAt}
        seats={opened.seats}
        backHref="/"
        logHref={null}
        podName=""
        undoNow={undoNow}
        stackSearch={stackSearch}
        onNewGame={(go) => {
          setNext({ go });
          setAsking(true);
        }}
        quick={{ from, onPlayers: () => setAsking(true), table: opened.server?.table, logHref: playLogHref }}
      />
      </div>
      {sheet}
      {toastEl}
    </>
  );
}

/**
 * Whether opening /play sets the held game aside for a fresh Who's playing (#3567). Never on a Resume or a reload (a
 * direct open), and never for a running game. An ended game is done once Log has been pressed, on a Start from Home,
 * the shortcut, a deck or a table. An ended game whose result offers no Log (no deck on the viewer's seat, so nothing
 * to log against) is done as soon as it ends, but only Home's Start and the shortcut set it aside. An ended game that
 * offers Log and has not had it pressed keeps its result and Log. Start a new game discards the game itself, on Next.
 */
export function startsFresh(game: Game, from: (typeof TRACKER_START_FROM)[number]): boolean {
  // A reload (a direct open, since `?from=` leaves the address once read) or a Resume always keeps the held game.
  if (from === "resume" || from === "direct") return false;
  const state = replay(game);
  if (!isOver(state)) return false;
  if (game.loggedAt !== undefined) return true;
  const snap = game.config.snapshot;
  return (from === "home" || from === "shortcut") && playLogHref(state, snap?.players ?? [], snap?.table ?? null) === null;
}

type Seated = { kind: "done"; table: (FriendsTableSeats & { id: string }) | null } | { kind: Exclude<DoneOutcome, "done"> };

/**
 * Seat the sheet's picks. With a friend picked, the viewer's friends table is set (or reseated) from the picks less the
 * guests, then read back for its seat numbers and roster. With none, the game is this device's alone, and a friends
 * table an earlier Done set is closed, so its friends are not left seated at a game they are not in.
 */
export async function seatTable(picks: readonly SeatPick[], server: Server | null): Promise<Seated> {
  if (!picks.some((p) => p.kind === "friend")) {
    if (server) await closeQuietly(server.table);
    return { kind: "done", table: null };
  }
  // Guests are left out here: their names stay on this device.
  const seats = picks.flatMap((p) => (p.kind === "guest" ? [] : [p.kind === "you" ? { kind: "you" as const, deck: p.deck } : { kind: "friend" as const, publicId: p.publicId, deck: p.deck }]));
  const out = await setFriendsTableAction(seats, zone());
  if (!out.ok) return { kind: out.reason === "occupied" ? "occupied" : "failed" };
  const read = await loadFriendsTableAction(out.tableId);
  if (read) return { kind: "done", table: { ...read, id: out.tableId } };
  // Set but unreadable (it lapsed, or the roster cannot be sealed): close it, so its friends are not left seated at a
  // table this game does not know about.
  await closeQuietly(out.tableId);
  return { kind: "failed" };
}

/**
 * Set a pod's Rule 0 table from its chip (game start handoff, PR 4): every member seated, the viewer among them, with no
 * deck on any seat, since the pod picks decks at the table. A pod the viewer no longer sees, or a table the pod already
 * holds for others, comes back as the sheet's own refusals.
 */
export async function seatPod(podId: string, pods: readonly PlayPod[]): Promise<{ kind: "done"; tableId: string } | { kind: "occupied" | "failed" }> {
  const pod = pods.find((p) => p.id === podId);
  if (!pod) return { kind: "failed" };
  const out = await setTableAction(pod.id, pod.members.map((m) => ({ member: m.publicId, deck: null })), zone());
  if (out.ok) return { kind: "done", tableId: out.tableId };
  return { kind: out.reason === "occupied" ? "occupied" : "failed" };
}

/**
 * Close a friends table this game no longer uses. A close that throws (offline) is reported and passed over: the game
 * it leaves is this device's own, and the table closes by itself in the morning.
 */
async function closeQuietly(table: string): Promise<void> {
  try {
    await closeTableAction(table);
  } catch (e) {
    captureClientError("tracker.play-close", e);
  }
}

/** The browser's time zone, which decides the morning a friends table closes; the server falls back without one. */
function zone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    // silent-catch: expected: refusal: an engine without the zone lookup; the server falls back.
    return undefined;
  }
}

/**
 * The sheet's picks back from a held game's seats, for Change or Start a new game after a reload (the picks themselves
 * live only in memory). The viewer comes first, as the sheet lists them, wherever the held game sat them.
 * The viewer keeps their deck, by id; a friend comes back by public id with the deck they played.
 */
function picksFrom(seats: readonly PlaySeat[], decks: readonly PlayDeck[]): SeatPick[] {
  return [...seats].sort((a, b) => Number(b.you) - Number(a.you)).flatMap((s): SeatPick[] => {
    if (s.guest) return typeof s.name === "string" ? [{ kind: "guest", key: `guest-${s.seat}`, name: s.name }] : [];
    if (s.you) return [{ kind: "you", deck: decks.find((d) => (s.deckId ? d.deckId === s.deckId : d.name === s.deck && d.commander.name === s.commander))?.deckId ?? null }];
    return s.publicId ? [{ kind: "friend", publicId: s.publicId, deck: s.deckId ?? null }] : [];
  });
}

/**
 * The seats the sheet left, as the tracker draws them, in seating order with the viewer's first. Without a friends table
 * the seats are numbered in that order; at one, the viewer and each friend take their seat's number on the server (a
 * reseat can keep numbers the picks did not), and guests take the numbers after the table's, in seating order. The
 * viewer's seat with no deck draws their signature card (`ownArt`), as a friend's does (#3564).
 */
export function seatsFrom(
  picks: readonly SeatPick[],
  decks: readonly PlayDeck[],
  friends: readonly SheetFriend[],
  server: FriendsTableSeats["seats"] | null = null,
  ownArt: string | null = null,
): PlaySeat[] {
  let next = server ? Math.max(0, ...server.map((s) => s.seat)) : 0;
  const number = (p: SeatPick) => {
    const on = server?.find((s) => (p.kind === "you" ? s.you : p.kind === "friend" && s.publicId === p.publicId));
    return on ? on.seat : ++next;
  };
  return picks.map((p): PlaySeat => {
    const seat = number(p);
    if (p.kind === "guest") return { seat, you: false, name: p.name, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true };
    if (p.kind === "you") {
      const d = decks.find((x) => x.deckId === p.deck) ?? null;
      return {
        seat,
        you: true,
        name: socialCopy.pods.you,
        art: d ? d.commander.artCropUri : ownArt,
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
    return {
      seat,
      you: false,
      name: f?.displayName ?? "",
      art: d?.artCropUri ?? f?.art ?? null,
      partnerArt: null,
      commander: d?.commanderName ?? "",
      partner: null,
      deck: d?.name ?? null,
      publicId: p.publicId,
      ...(d ? { deckId: d.deckId } : {}),
    };
  });
}
