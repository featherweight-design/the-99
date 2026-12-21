import { beforeEach, describe, expect, it, vi } from "vitest";

// The Feedback tab's actions, run: a non-admin reaches nothing (the gate rejects before any read or write), the switch
// is re-checked on every Load more, and the arguments are handed to the library untrusted.
const gate = vi.fn(async () => ({ userId: "user_admin", env: "staging" as const }));
const markFeedbackRead = vi.fn(async (_id: unknown): Promise<{ ok: true; changed: boolean } | { ok: false }> => ({ ok: true, changed: true }));
const markFeedbackDone = vi.fn(async (_id: unknown): Promise<{ ok: true; changed: boolean } | { ok: false }> => ({ ok: true, changed: true }));
const reopenFeedback = vi.fn(async (_id: unknown): Promise<{ ok: true; changed: boolean } | { ok: false }> => ({ ok: true, changed: true }));
const readFeedback = vi.fn(async (_o: unknown) => ({ rows: [{ id: "r1" }], hasMore: true }));
const enabled = { on: true };
const requestFlags = vi.fn(async (_userId: string) => ({}) as NodeJS.ProcessEnv);

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("../../../lib/admin/access", () => ({ requireAdmin: () => gate() }));
vi.mock("../../../lib/admin/feedback", () => ({
  markFeedbackRead: (id: unknown) => markFeedbackRead(id),
  markFeedbackDone: (id: unknown) => markFeedbackDone(id),
  reopenFeedback: (id: unknown) => reopenFeedback(id),
  readFeedback: (o: unknown) => readFeedback(o),
}));
vi.mock("../../../lib/feedback/flag", () => ({ feedbackEnabled: () => enabled.on }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: (u: string) => requestFlags(u) }));

const { markRead, markDone, reopen, loadMore } = await import("./actions");

const notFound = () => new Error("NEXT_NOT_FOUND");

beforeEach(() => {
  vi.clearAllMocks();
  gate.mockImplementation(async () => ({ userId: "user_admin", env: "staging" as const }));
  markFeedbackRead.mockImplementation(async () => ({ ok: true, changed: true }));
  markFeedbackDone.mockImplementation(async () => ({ ok: true, changed: true }));
  reopenFeedback.mockImplementation(async () => ({ ok: true, changed: true }));
  enabled.on = true;
});

describe("a non-admin reaches nothing", () => {
  it("markRead rejects and writes nothing", async () => {
    gate.mockImplementation(async () => {
      throw notFound();
    });
    await expect(markRead("11111111-1111-4111-8111-111111111111")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(requestFlags).not.toHaveBeenCalled();
    expect(markFeedbackRead).not.toHaveBeenCalled();
  });

  it("loadMore rejects and reads nothing, not even the switch", async () => {
    gate.mockImplementation(async () => {
      throw notFound();
    });
    await expect(loadMore("all", 50)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(requestFlags).not.toHaveBeenCalled();
    expect(readFeedback).not.toHaveBeenCalled();
  });
});

describe("markRead", () => {
  it("hands the id to the library untouched and answers ok", async () => {
    expect(await markRead("abc")).toEqual({ ok: true });
    expect(markFeedbackRead).toHaveBeenCalledWith("abc");
    // The head's unread count and Today's ◆ live in the shared admin layout.
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });

  it("writes nothing with the switch off", async () => {
    enabled.on = false;
    expect(await markRead("abc")).toEqual({ ok: false });
    expect(markFeedbackRead).not.toHaveBeenCalled();
  });

  it("answers not ok when the library refuses the id or throws", async () => {
    revalidatePath.mockClear();
    markFeedbackRead.mockImplementationOnce(async () => ({ ok: false }));
    expect(await markRead("x")).toEqual({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
    markFeedbackRead.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await markRead("y")).toEqual({ ok: false });
  });
});

describe("loadMore", () => {
  it("reads nothing with the switch off", async () => {
    enabled.on = false;
    expect(await loadMore("all", 50)).toEqual({ ok: false });
    expect(readFeedback).not.toHaveBeenCalled();
  });

  it("hands the filter and a numeric offset on, and only the rows and hasMore back", async () => {
    const out = await loadMore("problem", 50);
    expect(readFeedback).toHaveBeenCalledWith({ filter: "problem", account: null, offset: 50 });
    expect(out).toEqual({ ok: true, rows: [{ id: "r1" }], hasMore: true });
  });

  it("treats a non-number offset as zero, and a failed read as not ok", async () => {
    await loadMore("all", "50; drop table feedback");
    expect(readFeedback).toHaveBeenCalledWith({ filter: "all", account: null, offset: 0 });
    readFeedback.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await loadMore("all", 0)).toEqual({ ok: false });
  });
});

describe("markDone and reopen (A6)", () => {
  it("reject for a non-admin and write nothing", async () => {
    gate.mockImplementation(async () => {
      throw notFound();
    });
    await expect(markDone("abc")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(reopen("abc")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(markFeedbackDone).not.toHaveBeenCalled();
    expect(reopenFeedback).not.toHaveBeenCalled();
  });

  it("hand the id on untouched and refresh the admin layout on ok", async () => {
    expect(await markDone("abc")).toEqual({ ok: true });
    expect(markFeedbackDone).toHaveBeenCalledWith("abc");
    expect(await reopen("def")).toEqual({ ok: true });
    expect(reopenFeedback).toHaveBeenCalledWith("def");
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    expect(revalidatePath).toHaveBeenCalledWith("/admin", "layout");
  });

  it("write nothing with the switch off, and answer not ok on a refusal or a throw", async () => {
    enabled.on = false;
    expect(await markDone("abc")).toEqual({ ok: false });
    expect(await reopen("abc")).toEqual({ ok: false });
    expect(markFeedbackDone).not.toHaveBeenCalled();
    enabled.on = true;
    markFeedbackDone.mockImplementationOnce(async () => ({ ok: false }));
    expect(await markDone("x")).toEqual({ ok: false });
    reopenFeedback.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await reopen("y")).toEqual({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("loadMore hands the account on untrusted", async () => {
    await loadMore("done", 10, "user_abcdef");
    expect(readFeedback).toHaveBeenCalledWith({ filter: "done", account: "user_abcdef", offset: 10 });
  });
});
