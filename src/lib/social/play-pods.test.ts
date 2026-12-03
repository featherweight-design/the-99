// The pod chips on Who's playing: which pods a table can be set for, and what a chip carries. `listPods` is mocked, so
// the shape and the size rule are pinned here; the grant that scopes the read lives in `listPods` itself.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { named } from "../person-name/mint";
import { reveal } from "../person-name/reveal";

const listPods = vi.fn();
vi.mock("./access", () => ({ listPods: (...a: unknown[]) => listPods(...a) }));

const { playPods } = await import("./play-pods");

const member = (n: number, over: Record<string, unknown> = {}) => ({
  publicId: `id-${n}`,
  displayName: named(`Member ${n}`),
  joinedAt: new Date(0),
  isOwner: n === 0,
  isYou: n === 1,
  isFriend: n !== 1,
  commander: n === 2 ? { oracleId: "o", name: "C", artCropUri: "https://art/2" } : null,
  ...over,
});
const pod = (id: string, size: number) => ({ id, name: named(`Pod ${id}`), isOwner: false, nextOwner: null, members: Array.from({ length: size }, (_, i) => member(i)) });

beforeEach(() => listPods.mockReset());

describe("playPods", () => {
  it("keeps a pod of two to eight and drops a pod of one or nine", async () => {
    listPods.mockResolvedValue([pod("solo", 1), pod("two", 2), pod("eight", 8), pod("nine", 9)]);
    expect((await playPods("viewer")).map((p) => p.id)).toEqual(["two", "eight"]);
  });

  it("carries public ids, branded names, who is the viewer and each member's art", async () => {
    listPods.mockResolvedValue([pod("p", 3)]);
    const [out] = await playPods("viewer");
    expect(out.members.map((m) => m.publicId)).toEqual(["id-0", "id-1", "id-2"]);
    expect(out.members.map((m) => m.isYou)).toEqual([false, true, false]);
    expect(out.members.map((m) => m.art)).toEqual([null, null, "https://art/2"]);
    expect(reveal(out.members[0].displayName)).toBe("Member 0");
    expect(Object.keys(out.members[0]).sort()).toEqual(["art", "displayName", "isYou", "publicId"]);
  });
});
