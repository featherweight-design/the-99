import { beforeEach, describe, expect, it, vi } from "vitest";

const lib = vi.hoisted(() => ({ due: vi.fn(), spend: vi.fn() }));
vi.mock("../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../lib/discovery/tester-note", () => ({ testerNoteDue: lib.due, spendTesterNote: lib.spend }));

const { spendTesterNoteAction } = await import("./tester-note-actions");

describe("spendTesterNoteAction", () => {
  beforeEach(() => {
    lib.due.mockReset();
    lib.spend.mockReset();
  });

  it("writes nothing for a reader the note is not due for", async () => {
    lib.due.mockResolvedValue(false);
    expect(await spendTesterNoteAction()).toEqual({ claimed: false });
    expect(lib.spend).not.toHaveBeenCalled();
  });

  it("claims the note for a due reader", async () => {
    lib.due.mockResolvedValue(true);
    lib.spend.mockResolvedValue(true);
    expect(await spendTesterNoteAction()).toEqual({ claimed: true });
    expect(lib.spend).toHaveBeenCalledWith("user_1");
  });
});
