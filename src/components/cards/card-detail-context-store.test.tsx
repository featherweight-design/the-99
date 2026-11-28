// The split the collection list and the deck rows read through: actions that keep their identity across a page, and a
// store a reader subscribes to by slice. Read whole, every swipe re-rendered every row behind the modal
// (`probe:carousel-pace`: about 100ms of script per page).
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  CardDetailActionsContext, CardDetailContext, createCardDetailStore, useCardDetailActions, useCardDetailSelect,
  type CardDetailActions, type CardDetailContextValue, type CardDetailState,
} from "./card-detail-context";

const STATE: CardDetailState = { openOracleId: null, pendingOracleId: null, sessionActive: false, revealing: false };
const ACTIONS = { prefetch: vi.fn() } as unknown as CardDetailActions;

describe("createCardDetailStore", () => {
  it("tells its listeners of a change, and of nothing when every field is the same", () => {
    const store = createCardDetailStore(STATE);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.set({ ...STATE });
    expect(listener).not.toHaveBeenCalled();
    store.set({ ...STATE, pendingOracleId: "o-sol" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().pendingOracleId).toBe("o-sol");
    off();
    store.set({ ...STATE, openOracleId: "o-sol" });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("the split hooks", () => {
  it("re-render a reader only when its own slice changes", () => {
    const store = createCardDetailStore(STATE);
    const renders = vi.fn();
    function Row({ id }: { id: string }) {
      const pending = useCardDetailSelect((s) => s.pendingOracleId === id);
      renders(id, pending);
      return null;
    }
    render(
      <CardDetailActionsContext.Provider value={{ actions: ACTIONS, store }}>
        <Row id="o-sol" />
        <Row id="o-signet" />
      </CardDetailActionsContext.Provider>,
    );
    renders.mockClear();
    act(() => store.set({ ...STATE, pendingOracleId: "o-sol" }));
    expect(renders.mock.calls).toEqual([["o-sol", true]]);
    renders.mockClear();
    // A page elsewhere (the open card moving on) touches neither row's slice.
    act(() => store.set({ ...STATE, pendingOracleId: "o-sol", openOracleId: "o-x" }));
    expect(renders).not.toHaveBeenCalled();
  });

  it("hand out the split provider's actions, not the whole value beside it", () => {
    const store = createCardDetailStore(STATE);
    const whole = { ...STATE, ...ACTIONS, prefetch: vi.fn() } as unknown as CardDetailContextValue;
    let seen: CardDetailActions | null = null;
    function Reader() {
      seen = useCardDetailActions();
      return null;
    }
    render(
      <CardDetailActionsContext.Provider value={{ actions: ACTIONS, store }}>
        <CardDetailContext.Provider value={whole}>
          <Reader />
        </CardDetailContext.Provider>
      </CardDetailActionsContext.Provider>,
    );
    expect(seen).toBe(ACTIONS);
  });

  it("fall back to the whole value where only it is provided", () => {
    const whole = { ...STATE, ...ACTIONS, pendingOracleId: "o-sol" } as unknown as CardDetailContextValue;
    let actions: CardDetailActions | null = null;
    let pending: boolean | null = null;
    function Reader() {
      actions = useCardDetailActions();
      pending = useCardDetailSelect((s) => s.pendingOracleId === "o-sol");
      return null;
    }
    render(
      <CardDetailContext.Provider value={whole}>
        <Reader />
      </CardDetailContext.Provider>,
    );
    expect(actions).toBe(whole);
    expect(pending).toBe(true);
  });

  it("throw outside any provider", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    function Reader() {
      useCardDetailActions();
      return null;
    }
    try {
      expect(() => render(<Reader />)).toThrow(/inside a CardDetailProvider/);
    } finally {
      quiet.mockRestore();
    }
  });
});
