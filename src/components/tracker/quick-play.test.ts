import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../app/friends/table/setup-actions", () => ({ closeTableAction: vi.fn(), loadFriendsTableAction: vi.fn(), setFriendsTableAction: vi.fn() }));
vi.mock("../../app/friends/table/result-actions", () => ({ saveTableResultAction: vi.fn(), undoTableResultAction: vi.fn(), gameLoggedAction: vi.fn() }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { closeTableAction, loadFriendsTableAction, setFriendsTableAction, type FriendsTableSeats } from "../../app/friends/table/setup-actions";
import { seatTable, seatsFrom } from "./quick-play";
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
