// What Next sends from Start a new game at a friends table: a seat left as it was sends no deck, so a deck a friend
// swapped on their phone is kept, and a table left whole is not written at all.
import { describe, expect, it, vi } from "vitest";

vi.mock("../../app/friends/table/setup-actions", () => ({}));
vi.mock("../../app/friends/table/actions", () => ({}));

import { friendsAsk } from "./table-new-game";

const you = (deck: string | null) => ({ kind: "you" as const, deck });
const friend = (publicId: string, deck: string | null) => ({ kind: "friend" as const, publicId, deck });
const guest = { kind: "guest" as const, key: "guest-1", name: "Sam" };

describe("friendsAsk", () => {
  const was = [you("a"), friend("f1", "b"), friend("f2", null)];

  it("asks for nothing when only a guest changed", () => {
    expect(friendsAsk([...was, guest], was)).toEqual({ seats: [you(null), friend("f1", null), friend("f2", null)], same: true });
  });

  it("sends only the decks that changed", () => {
    expect(friendsAsk([you("z"), friend("f1", "b"), friend("f2", "c")], was)).toEqual({ seats: [you("z"), friend("f1", null), friend("f2", "c")], same: false });
  });

  it("writes when a player joins or leaves", () => {
    expect(friendsAsk([you("a"), friend("f1", "b")], was).same).toBe(false);
    expect(friendsAsk([you("a"), friend("f1", "b"), friend("f3", null)], was).same).toBe(false);
  });
});
