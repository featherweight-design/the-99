import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ start: vi.fn(), tools: vi.fn(), renewed: vi.fn() }));
vi.mock("../../app/ask-actions", () => ({ askStartAction: () => m.start(), askToolsAction: (ids: string[]) => m.tools(ids) }));
vi.mock("../../lib/session-token", () => ({ sessionTokenRenewed: () => m.renewed() }));

const { useAsk } = await import("./use-ask");

const START = { hasDecks: true, off: [] };
type Props = { open: boolean; online: boolean; query?: string };
const mount = async (props: Props) => {
  const hook = renderHook((p: Props) => useAsk({ query: "", ...p, searching: !!p.query }), { initialProps: props });
  await act(async () => {});
  return async (next: Props) => {
    hook.rerender(next);
    await act(async () => {});
  };
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("the read when the search opens", () => {
  it("waits for the session's renewal before it asks", async () => {
    let renew = () => {};
    m.renewed.mockReturnValue(new Promise<void>((resolve) => { renew = resolve; }));
    m.start.mockResolvedValue(START);
    await mount({ open: true, online: true });
    expect(m.start).not.toHaveBeenCalled();
    await act(async () => renew());
    expect(m.start).toHaveBeenCalledTimes(1);
  });

  it("waits again when the connection comes back (a laptop waking on Home)", async () => {
    m.renewed.mockResolvedValueOnce(undefined);
    m.start.mockResolvedValue(START);
    const set = await mount({ open: true, online: true });
    expect(m.start).toHaveBeenCalledTimes(1);
    let renew = () => {};
    m.renewed.mockReturnValue(new Promise<void>((resolve) => { renew = resolve; }));
    await set({ open: true, online: false });
    await set({ open: true, online: true });
    expect(m.start).toHaveBeenCalledTimes(1);
    await act(async () => renew());
    expect(m.start).toHaveBeenCalledTimes(2);
  });

  it("does not ask when the search closes during the wait", async () => {
    let renew = () => {};
    m.renewed.mockReturnValue(new Promise<void>((resolve) => { renew = resolve; }));
    const set = await mount({ open: true, online: true });
    await set({ open: false, online: true });
    await act(async () => renew());
    expect(m.start).not.toHaveBeenCalled();
  });
});

describe("the tools a question answers", () => {
  /** Opened, with "wishlist" typed and its debounce spent, and the session still renewing. */
  async function typed() {
    m.renewed.mockResolvedValueOnce(undefined);
    m.start.mockResolvedValue(START);
    m.tools.mockResolvedValue([]);
    const set = await mount({ open: true, online: true });
    await vi.dynamicImportSettled();
    let renew = () => {};
    m.renewed.mockReturnValue(new Promise<void>((resolve) => { renew = resolve; }));
    await set({ open: true, online: true, query: "wishlist" });
    await vi.waitFor(() => expect(m.renewed).toHaveBeenCalledTimes(2));
    return { set, renew: () => act(async () => renew()) };
  }

  it("waits for the session's renewal before it asks", async () => {
    const { renew } = await typed();
    expect(m.tools).not.toHaveBeenCalled();
    await renew();
    expect(m.tools).toHaveBeenCalledWith(["wishlist"]);
  });

  it("does not ask for a question cleared during the wait", async () => {
    const { set, renew } = await typed();
    await set({ open: true, online: true });
    await renew();
    expect(m.tools).not.toHaveBeenCalled();
  });
});
