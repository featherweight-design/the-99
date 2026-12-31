"use server";

// Rule 0's setup (plan `2026-10-16-rule-zero.md` §PR 5): the reads that open it and the two writes that end it.
// Every action takes the reader from the session. The library re-checks everything it is handed (`setTable`, `reseatTable`): a member, a deck
// and the table are ids the client sent, never trusted. Nothing here names a social table.

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireUserId } from "../../../lib/auth";
import { setterZone } from "../../../lib/rule-zero/rules";
import { tableRoster } from "../../../lib/social/rule-zero-result";
import type { ThirdPartyName } from "../../../lib/person-name";
import { loadTable, loadTableWith } from "../../../lib/social/rule-zero-table";
import { ownHeaderFace } from "../../../lib/social/friends";
import { loadPlaySetup, type PlayDeck } from "../../../lib/tracker/play-setup";
import type { PlaySeat } from "../../../lib/tracker/seat";
import { playSeats } from "../../../lib/tracker/table-seats";
import { closeTable, friendsSetup, friendsTablePicks, podSetup, reseatTable, setFriendsTable, setTable, tableSetup, type FriendsSetupFriend, type PodSetup, type TableSetup } from "../../../lib/social/rule-zero";

export type SetupOutcome = { ok: true; tableId: string } | { ok: false; reason: "occupied" | "refused" };

/** Setup for one of the reader's pods (`Rule 0 check`), and whether the invite row is drawn. */
export async function loadPodSetupAction(podId: unknown): Promise<{ setup: PodSetup; invites: boolean } | null> {
  const userId = await requireUserId();
  const setup = await podSetup(userId, podId);
  return setup ? { setup, invites: true } : null;
}

/** The setter's `Seats`: setup for the table, the seats kept, and whether the invite row is drawn. */
export async function loadTableSetupAction(tableId: unknown): Promise<{ setup: TableSetup; invites: boolean } | null> {
  const userId = await requireUserId();
  const setup = await tableSetup(userId, tableId);
  return setup ? { setup, invites: true } : null;
}

/**
 * Set the table. A pod whose table is already open, with the reader seated at it, answers that table. `timeZone` is the
 * setter's browser zone, which decides the morning it closes; a missing or unknown one falls to Vercel's IP zone, then UTC.
 */
export async function setTableAction(podId: unknown, seats: unknown, timeZone?: unknown): Promise<SetupOutcome> {
  const userId = await requireUserId();
  const result = await setTable(userId, podId, seats, setterZone(timeZone, (await headers()).get("x-vercel-ip-timezone")));
  if (result.kind === "set" || result.kind === "open") {
    revalidatePath("/friends");
    return { ok: true, tableId: result.tableId };
  }
  return { ok: false, reason: result.kind === "occupied" ? "occupied" : "refused" };
}

/** The setter's `Seats`, saved. */
export async function reseatTableAction(tableId: unknown, seats: unknown): Promise<SetupOutcome> {
  const userId = await requireUserId();
  const result = await reseatTable(userId, tableId, seats);
  if (result.kind !== "reseated" || typeof tableId !== "string") return { ok: false, reason: "refused" };
  revalidatePath("/friends/table/[id]", "page");
  return { ok: true, tableId };
}

/**
 * The setter closes the table. Only the setter's own open table closes; a stranger, an unknown id and a table already
 * closed or expired all answer the same refusal, so the answer says nothing of which. Closed for good: it cannot reopen.
 */
export async function closeTableAction(tableId: unknown): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  if (!(await closeTable(userId, tableId))) return { ok: false };
  revalidatePath("/friends");
  revalidatePath("/friends/table/[id]", "page");
  return { ok: true };
}

/** The friends the reader can seat at a friends table (life tracker entry A3), for the Who's playing sheet. */
export async function loadFriendsSetupAction(): Promise<FriendsSetupFriend[]> {
  const userId = await requireUserId();
  return friendsSetup(userId);
}

/** What Who's playing needs to reseat a friends table: the viewer's decks and friends, their art, and the seats kept as picks. */
export type FriendsTableSeatsSetup = {
  decks: PlayDeck[];
  friends: FriendsSetupFriend[];
  ownArt: string | null;
  picks: ({ kind: "you"; deck: string | null } | { kind: "friend"; publicId: string; deck: string | null })[];
};

/**
 * The setter's `Seats` on a friends table (D10 addendum, E4): Who's playing's data with the table's seats as picks.
 * Null when the table is closed, is a pod's, or the reader did not set it.
 */
export async function loadFriendsTableSeatsAction(tableId: unknown): Promise<FriendsTableSeatsSetup | null> {
  const userId = await requireUserId();
  const picks = await friendsTablePicks(userId, tableId);
  if (!picks) return null;
  const [{ decks }, friends, ownFace] = await Promise.all([loadPlaySetup(userId), friendsSetup(userId), ownHeaderFace(userId)]);
  return {
    decks,
    friends,
    ownArt: ownFace?.art ?? null,
    picks: picks.map((p) => (p.you ? { kind: "you" as const, deck: p.deckId } : { kind: "friend" as const, publicId: p.publicId ?? "", deck: p.deckId })),
  };
}

/**
 * Set the reader's friends table (a pod-less table), or reseat the one already open. `seats` are the sheet's picks with
 * its guests left out (guests never reach the server); `timeZone` as `setTableAction` takes it.
 */
export async function setFriendsTableAction(seats: unknown, timeZone?: unknown): Promise<SetupOutcome> {
  const userId = await requireUserId();
  const result = await setFriendsTable(userId, seats, setterZone(timeZone, (await headers()).get("x-vercel-ip-timezone")));
  if (result.kind !== "set") return { ok: false, reason: "refused" };
  revalidatePath("/friends/table/[id]", "page");
  return { ok: true, tableId: result.tableId };
}

/** A friends table as /play's game seats it: the roster its result is sealed with, and each seat's number on the server. */
export type FriendsTableSeats = { roster: string; seats: { seat: number; you: boolean; publicId: string | null }[] };

/**
 * The friends table Who's playing just set, read back for /play (entry B2): a reseat can keep seat numbers the picks did
 * not, so the game takes the server's. Read through the viewer's grant as the table's play page reads it (`loadTableWith`,
 * `tableRoster` in the same snapshot), so a stranger's table or one past its morning answers null. Seats carry public
 * ids only.
 */
export async function loadFriendsTableAction(tableId: unknown): Promise<FriendsTableSeats | null> {
  const userId = await requireUserId();
  const live = await loadTableWith(userId, tableId, (tx) => tableRoster(userId, tableId, tx));
  if (!live?.also) return null;
  return { roster: live.also.roster, seats: live.view.seats.map((s) => ({ seat: s.seat, you: s.you, publicId: s.publicId })) };
}

/** A table as its next game starts on it: the seats as the tracker draws them, and the roster sealed over those seats. */
export type TableNow = { roster: string; seats: PlaySeat[] };

/** The reader's open table read again for its next game, or null when it closed, lapsed or is not theirs to see. */
export async function loadTableNowAction(tableId: unknown): Promise<TableNow | null> {
  const userId = await requireUserId();
  const live = await loadTableWith(userId, tableId, (tx) => tableRoster(userId, tableId, tx));
  return live?.also ? { roster: live.also.roster, seats: playSeats(live.view.seats) } : null;
}

/**
 * What Start a new game opens on at a table: its setter's own `Seats` (Who's playing at a friends table, the pod's setup at
 * a pod's), and for anyone else the seats as they stand, with only the reader's own deck to change.
 */
export type NewGameSetup =
  | ({ kind: "friends"; held: HeldDeck[] } & FriendsTableSeatsSetup)
  | { kind: "pod"; setup: TableSetup }
  | { kind: "seated"; decks: PlayDeck[]; yours: string | null; others: HeldSeat[] };

type HeldDeck = { publicId: string; deck: { name: string | ThirdPartyName; commanderName: string; artCropUri: string | null } };
/** Another player's seat, by its number at the table: a player who is not the reader's friend has no public id here. */
export type HeldSeat = { seat: number; name: ThirdPartyName; deck: HeldDeck["deck"] | null };

/** Read at the press, so a deck a friend changed on their phone since the last game is the one drawn. Null when the table closed. */
export async function loadNewGameAction(tableId: unknown): Promise<NewGameSetup | null> {
  const userId = await requireUserId();
  const view = await loadTable(userId, tableId);
  if (!view) return null;
  const deckOf = (s: (typeof view.seats)[number]) => (s.deck ? { name: s.deck.name, commanderName: s.deck.commander.name, artCropUri: s.deck.commander.artCropUri } : null);
  if (view.setByYou && view.podName === null) {
    const setup = await loadFriendsTableSeatsAction(tableId);
    if (setup) return { kind: "friends", ...setup, held: view.seats.flatMap((s) => (s.publicId && s.deck && !s.you ? [{ publicId: s.publicId, deck: deckOf(s)! }] : [])) };
  } else if (view.setByYou) {
    const setup = await tableSetup(userId, tableId);
    if (setup) return { kind: "pod", setup };
  }
  const { decks } = await loadPlaySetup(userId);
  // Only the reader's own seat carries its name as a string; every other one is a `ThirdPartyName`.
  return { kind: "seated", decks, yours: view.viewerDeckId, others: view.seats.flatMap((s) => (s.you || typeof s.displayName === "string" ? [] : [{ seat: s.seat, name: s.displayName, deck: deckOf(s) }])) };
}
