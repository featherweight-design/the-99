// About › Friends' friend-page press opens the friend the friends list shows first (walkthroughs plan, PR F): the list's
// own read, on the viewer's own link rows (`access.test.ts` pins its SQL; the shape is pinned again here for this
// caller), sorted as the list sorts, and only the public id leaves.
import { describe, expect, it, vi } from "vitest";

const rows = vi.hoisted(() => ({ value: [] as { publicId: string; displayName: string }[] }));
vi.mock("./access", async (orig) => {
  const real = await orig<typeof import("./access")>();
  return { ...real, friendsQuery: vi.fn(async () => rows.value) };
});

const { firstFriendPublicId } = await import("./first-friend");
const access = await vi.importActual<typeof import("./access")>("./access");

const VIEWER = "user_viewer";

describe("firstFriendPublicId", () => {
  it("reads through the viewer's own link rows, joined to the friend's profile", () => {
    const q = access.friendsQuery(VIEWER).toSQL();
    expect(q.sql).toContain(`inner join "social_profiles" on "social_profiles"."user_id" = "friend_links"."friend_user_id"`);
    expect(q.sql).toContain(`where "friend_links"."user_id" = $1`);
    expect(q.params).toEqual([VIEWER]);
    expect(q.sql).not.toContain(`"friend_links"."friend_user_id" = $`);
  });

  it("is the friend the list shows first, sorted case- and accent-insensitively, and only their public id", async () => {
    rows.value = [
      { publicId: "p-bob", displayName: "Bob" },
      { publicId: "p-eli", displayName: "Éli" },
      { publicId: "p-alex", displayName: "alex" },
    ];
    await expect(firstFriendPublicId(VIEWER)).resolves.toBe("p-alex");
  });

  it("is null with no friend (decision 7: the press is not drawn)", async () => {
    rows.value = [];
    await expect(firstFriendPublicId(VIEWER)).resolves.toBeNull();
  });
});
