import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ parkCard: vi.fn(), unparkCard: vi.fn() }));
vi.mock("../../app/decks/maybe-actions", () => actions);
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { maybeCopy } from "../../lib/copy/maybe";
import type { FitDeck } from "../../lib/swaps/fits";
import { useFitsMaybe } from "./fits-maybe";

const deck = (id: string, onMaybe?: boolean): FitDeck => ({ id, name: id, commanders: [], need: null, reason: null, ...(onMaybe ? { onMaybe } : {}) });
const ORACLE = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  actions.parkCard.mockReset();
  actions.unparkCard.mockReset();
});

describe("useFitsMaybe (Maybeboard addendum-fits)", () => {
  it("M5: starts from the list's onMaybe", () => {
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("a", true), deck("b")] }));
    expect(result.current.on("a")).toBe(true);
    expect(result.current.on("b")).toBe(false);
  });

  it("M4: sends with source fits, lit at the press before the action answers", async () => {
    let answer: (v: unknown) => void = () => {};
    actions.parkCard.mockReturnValue(new Promise((r) => { answer = r; }));
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("b")] }));
    act(() => { void result.current.press("b", "list"); });
    expect(result.current.on("b")).toBe(true);
    expect(actions.parkCard).toHaveBeenCalledWith("b", ORACLE, "fits");
    await act(async () => answer({ ok: true, changed: true, undo: null }));
    expect(result.current.on("b")).toBe(true);
    expect(result.current.refused).toBeNull();
  });

  it("takes a lit card back off", async () => {
    actions.unparkCard.mockResolvedValue({ ok: true, changed: true, undo: null });
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("a", true)] }));
    await act(async () => result.current.press("a", "read"));
    expect(actions.unparkCard).toHaveBeenCalledWith("a", ORACLE);
    expect(result.current.on("a")).toBe(false);
  });

  it("rolls a refusal back and keeps its words and its row", async () => {
    actions.parkCard.mockResolvedValue({ ok: false, message: maybeCopy.error.full });
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("b")] }));
    await act(async () => result.current.press("b", "read"));
    expect(result.current.on("b")).toBe(false);
    expect(result.current.refused).toEqual({ deckId: "b", where: "read", message: maybeCopy.error.full });
  });

  it("a thrown action rolls back with the fallback words", async () => {
    actions.parkCard.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("b")] }));
    await act(async () => result.current.press("b", "list"));
    expect(result.current.on("b")).toBe(false);
    expect(result.current.refused?.message).toBe(maybeCopy.error.fallback);
  });

  it("one move per deck at a time: a second press lights at once and runs after the first answers", async () => {
    let first!: (v: unknown) => void;
    actions.parkCard.mockReturnValue(new Promise((r) => { first = r; }));
    actions.unparkCard.mockResolvedValue({ ok: true, changed: true, undo: null });
    const { result } = renderHook(() => useFitsMaybe({ oracleId: ORACLE, decks: [deck("c")] }));
    act(() => { void result.current.press("c", "list"); });
    let second!: Promise<void>;
    act(() => { second = result.current.press("c", "list"); });
    expect(result.current.on("c")).toBe(false);
    expect(actions.unparkCard).not.toHaveBeenCalled();
    await act(async () => { first({ ok: true, changed: true, undo: null }); await second; });
    expect(actions.unparkCard).toHaveBeenCalledWith("c", ORACLE);
    expect(result.current.on("c")).toBe(false);
  });

  it("a newer read takes over from this visit's presses", async () => {
    actions.parkCard.mockResolvedValue({ ok: true, changed: true, undo: null });
    const { result, rerender } = renderHook(({ decks }) => useFitsMaybe({ oracleId: ORACLE, decks }), { initialProps: { decks: [deck("e")] } });
    await act(async () => result.current.press("e", "list"));
    expect(result.current.on("e")).toBe(true);
    rerender({ decks: [deck("e", true)] });
    rerender({ decks: [deck("e")] });
    expect(result.current.on("e")).toBe(false);
  });
});
