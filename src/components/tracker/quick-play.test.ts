import { describe, expect, it, vi } from "vitest";

vi.mock("../../app/friends/table/setup-actions", () => ({ closeTableAction: vi.fn(), loadFriendsTableAction: vi.fn(), setFriendsTableAction: vi.fn() }));

import { seatsFrom } from "./quick-play";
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
