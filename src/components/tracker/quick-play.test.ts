import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../app/friends/table/setup-actions", () => ({ closeTableAction: vi.fn(), loadFriendsTableAction: vi.fn(), setFriendsTableAction: vi.fn(), setTableAction: vi.fn() }));
vi.mock("../../app/friends/table/result-actions", () => ({ saveTableResultAction: vi.fn(), undoTableResultAction: vi.fn(), gameLoggedAction: vi.fn() }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { closeTableAction, loadFriendsTableAction, setFriendsTableAction, setTableAction, type FriendsTableSeats } from "../../app/friends/table/setup-actions";
import { seatPod, seatTable, seatsFrom, startsFresh } from "./quick-play";
import type { PlayPod } from "../../lib/social/play-pods";
import type { Game } from "../../lib/tracker/engine";
import type { PlaySeat } from "../../lib/tracker/seat";
import type { SeatPick, SheetFriend } from "./who-sheet";
import type { ThirdPartyName } from "../../lib/person-name";

const ann = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const bo = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const friend = (publicId: string, name: string): SheetFriend => ({
  publicId,
  displayName: name as unknown as ThirdPartyName,
  art: null,
  decks: [{ deckId: `${name}-deck`, name: `${name} deck`, commanderName: "C", artCropUri: null }],
  start: null,
});
const friends = [friend(ann, "Ann"), friend(bo, "Bo")];
const picks: SeatPick[] = [
  { kind: "you", deck: null },
  { kind: "guest", key: "guest-1", name: "Cal" },
  { kind: "friend", publicId: bo, deck: "Bo-deck" },
  { kind: "friend", publicId: ann, deck: null },
];

describe("seatsFrom", () => {
  it("numbers the seats in seating order with no friends table", () => {
    expect(seatsFrom(picks, [], friends).map((s) => s.seat)).toEqual([1, 2, 3, 4]);
  });

  it("takes the table's seat numbers and puts guests after them, in seating order", () => {
    const server = [
      { seat: 1, you: true, publicId: null },
      { seat: 3, you: false, publicId: ann },
      { seat: 2, you: false, publicId: bo },
    ];
    const seats = seatsFrom(picks, [], friends, server);
    expect(seats.map((s) => [s.seat, s.guest ?? false])).toEqual([[1, false], [4, true], [2, false], [3, false]]);
    expect(seats[2]).toMatchObject({ publicId: bo, deckId: "Bo-deck", deck: "Bo deck" });
    expect(seats[3]).toMatchObject({ publicId: ann, deck: null });
    expect(seats[3].deckId).toBeUndefined();
  });

  it("draws the viewer's signature card on their seat with no deck picked, and the deck's art with one (#3564)", () => {
    const mine = [{ deckId: "d-1", name: "Mine", commander: { name: "Atraxa", artCropUri: "deck-art" }, partner: null }];
    expect(seatsFrom([{ kind: "you", deck: null }], mine, [], null, "sig-art")[0].art).toBe("sig-art");
    expect(seatsFrom([{ kind: "you", deck: "d-1" }], mine, [], null, "sig-art")[0].art).toBe("deck-art");
    expect(seatsFrom([{ kind: "you", deck: null }], mine, [])[0].art).toBeNull();
  });
});

describe("seatTable", () => {
  afterEach(() => vi.resetAllMocks());
  const roster: FriendsTableSeats = { roster: "r", seats: [{ seat: 1, you: true, publicId: null }] };

  it("sends you and the friends, never a guest", async () => {
    vi.mocked(setFriendsTableAction).mockResolvedValue({ ok: true, tableId: "t-1" });
    vi.mocked(loadFriendsTableAction).mockResolvedValue(roster);
    const out = await seatTable(picks, null);
    expect(out).toEqual({ kind: "done", table: { ...roster, id: "t-1" } });
    const [sent] = vi.mocked(setFriendsTableAction).mock.calls[0];
    expect(sent).toEqual([
      { kind: "you", deck: null },
      { kind: "friend", publicId: bo, deck: "Bo-deck" },
      { kind: "friend", publicId: ann, deck: null },
    ]);
    expect(JSON.stringify(vi.mocked(setFriendsTableAction).mock.calls)).not.toContain("Cal");
  });

  it("shows a refusal as failed and an occupied table as occupied", async () => {
    vi.mocked(setFriendsTableAction).mockResolvedValueOnce({ ok: false, reason: "refused" });
    expect(await seatTable(picks, null)).toEqual({ kind: "failed" });
    vi.mocked(setFriendsTableAction).mockResolvedValueOnce({ ok: false, reason: "occupied" });
    expect(await seatTable(picks, null)).toEqual({ kind: "occupied" });
    expect(loadFriendsTableAction).not.toHaveBeenCalled();
  });

  it("closes a table it set but cannot read back, and fails", async () => {
    vi.mocked(setFriendsTableAction).mockResolvedValue({ ok: true, tableId: "t-2" });
    vi.mocked(loadFriendsTableAction).mockResolvedValue(null);
    expect(await seatTable(picks, null)).toEqual({ kind: "failed" });
    expect(closeTableAction).toHaveBeenCalledWith("t-2");
  });

  it("with only guests, closes the earlier table and sends nothing else", async () => {
    const local: SeatPick[] = [{ kind: "you", deck: null }, { kind: "guest", key: "guest-1", name: "Cal" }];
    expect(await seatTable(local, { table: "t-3", roster: "r" })).toEqual({ kind: "done", table: null });
    expect(closeTableAction).toHaveBeenCalledWith("t-3");
    expect(setFriendsTableAction).not.toHaveBeenCalled();
  });

  it("goes on with only guests when the close throws", async () => {
    vi.mocked(closeTableAction).mockRejectedValueOnce(new Error("offline"));
    const local: SeatPick[] = [{ kind: "you", deck: null }];
    expect(await seatTable(local, { table: "t-4", roster: "r" })).toEqual({ kind: "done", table: null });
  });
});

describe("startsFresh (#3567)", () => {
  const seat = (n: number, you: boolean, deckId?: string): PlaySeat => ({ seat: n, you, name: you ? "You" : "Cal", art: null, partnerArt: null, commander: "", partner: null, deck: deckId ? "Deck" : null, ...(deckId ? { deckId } : {}) });
  const config = (youDeck?: string) => ({
    tableId: "play.m",
    startingLife: 40,
    seats: [1, 2].map((s) => ({ seat: s, commanders: 1 as const })),
    first: 1,
    layout: "phone-4-around" as const,
    snapshot: { players: [seat(1, true, youDeck), seat(2, false)], roster: "" },
  });
  const deck = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  // The viewer's seat has a deck, so the result offers Log.
  const ended: Game = { config: config(deck), log: [{ t: "life", seat: 2, delta: -40 }], endedAt: 1 };
  const running: Game = { config: config(deck), log: [{ t: "life", seat: 2, delta: -3 }] };
  // No deck on the viewer's seat: the result offers no Log, only Start a new game and Back to Home.
  const noLog: Game = { ...ended, config: config() };

  it("opens fresh setup from Home, the shortcut or a deck once the game has ended and been logged", () => {
    for (const from of ["home", "shortcut", "deck"] as const) expect(startsFresh({ ...ended, loggedAt: 2 }, from)).toBe(true);
  });

  it("keeps a logged result on a reload (a direct open), so Back from the Log form still shows it", () => {
    expect(startsFresh({ ...ended, loggedAt: 2 }, "direct")).toBe(false);
  });

  it("keeps an ended game that offers Log and has not been logged, so its result and Log are never lost", () => {
    for (const from of ["home", "shortcut", "deck", "direct"] as const) expect(startsFresh(ended, from)).toBe(false);
  });

  it("opens fresh setup from Home or the shortcut once a game with no Log has ended, however the viewer left it", () => {
    expect(startsFresh(noLog, "home")).toBe(true);
    expect(startsFresh(noLog, "shortcut")).toBe(true);
  });

  it("keeps a no-Log result on a reload (a direct open) and a Resume", () => {
    expect(startsFresh(noLog, "direct")).toBe(false);
    expect(startsFresh(noLog, "resume")).toBe(false);
  });

  it("keeps a running game, and a Resume keeps even a logged one", () => {
    expect(startsFresh({ ...running, loggedAt: 2 }, "home")).toBe(false);
    expect(startsFresh({ ...running, config: config() }, "home")).toBe(false);
    expect(startsFresh({ ...ended, loggedAt: 2 }, "resume")).toBe(false);
  });
});

describe("seatPod", () => {
  const pod = (n: number): PlayPod => ({
    id: "pod-1",
    name: "Sunday" as unknown as PlayPod["name"],
    members: Array.from({ length: n }, (_, i) => ({ publicId: `m-${i}`, displayName: `M${i}` as unknown as ThirdPartyName, isYou: i === 0, art: null })),
  });

  it("seats every member with no deck, so the pod picks decks at its table, and hands back the table id", async () => {
    vi.mocked(setTableAction).mockResolvedValueOnce({ ok: true, tableId: "t-9" });
    expect(await seatPod("pod-1", [pod(8)])).toEqual({ kind: "done", tableId: "t-9" });
    const [podId, seats] = vi.mocked(setTableAction).mock.calls.at(-1) as unknown as [string, { member: string; deck: string | null }[]];
    expect(podId).toBe("pod-1");
    expect(seats).toHaveLength(8);
    expect(seats.every((s) => s.deck === null)).toBe(true);
  });

  it("maps an occupied refusal to occupied and any other refusal to failed", async () => {
    vi.mocked(setTableAction).mockResolvedValueOnce({ ok: false, reason: "occupied" });
    expect(await seatPod("pod-1", [pod(3)])).toEqual({ kind: "occupied" });
    vi.mocked(setTableAction).mockResolvedValueOnce({ ok: false, reason: "refused" });
    expect(await seatPod("pod-1", [pod(3)])).toEqual({ kind: "failed" });
  });

  it("fails for a pod the page did not load, without asking the server", async () => {
    vi.mocked(setTableAction).mockClear();
    expect(await seatPod("nope", [pod(3)])).toEqual({ kind: "failed" });
    expect(setTableAction).not.toHaveBeenCalled();
  });
});
