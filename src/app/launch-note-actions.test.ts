import { beforeEach, describe, expect, it, vi } from "vitest";

const lib = vi.hoisted(() => ({ read: vi.fn(), spend: vi.fn() }));
vi.mock("../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../lib/rewards/launch-note", () => ({ readLaunchNote: lib.read, spendLaunchNote: lib.spend }));

const { spendLaunchNoteAction } = await import("./launch-note-actions");

describe("spendLaunchNoteAction", () => {
  beforeEach(() => {
    lib.read.mockReset();
    lib.spend.mockReset();
  });

  it("writes nothing for a reader the note is not due for", async () => {
    lib.read.mockResolvedValue(null);
    expect(await spendLaunchNoteAction()).toEqual({ claimed: false });
    expect(lib.spend).not.toHaveBeenCalled();
  });

  it("claims the note for a due reader", async () => {
    lib.read.mockResolvedValue({ bonus: 5, weekly: true });
    lib.spend.mockResolvedValue(true);
    expect(await spendLaunchNoteAction()).toEqual({ claimed: true });
  });
});
