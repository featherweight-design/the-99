import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEARCH_DEBOUNCE_MS, useDebouncedField } from "./use-debounced-field";

describe("useDebouncedField", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows each keystroke at once and commits once, after the pause", () => {
    const commit = vi.fn();
    const { result } = renderHook(() => useDebouncedField("", commit));
    act(() => result.current.change("s"));
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    act(() => result.current.change("so"));
    expect(result.current.text).toBe("so");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    expect(commit).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith("so");
  });

  it("flush commits now and drops the pending commit", () => {
    const commit = vi.fn();
    const { result } = renderHook(() => useDebouncedField("", commit));
    act(() => result.current.change("sol"));
    act(() => result.current.flush(""));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenLastCalledWith("");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2));
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("takes a value changed from outside and does not let a late timer put the old text back", () => {
    const commit = vi.fn();
    const { result, rerender } = renderHook(({ value }) => useDebouncedField(value, commit), { initialProps: { value: "sol" } });
    act(() => result.current.change("sol ring"));
    rerender({ value: "" });
    expect(result.current.text).toBe("");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2));
    expect(commit).not.toHaveBeenCalled();
  });

  it("keeps a keystroke typed between its own commit and the parent echoing it", () => {
    const commit = vi.fn();
    const { result, rerender } = renderHook(({ value }) => useDebouncedField(value, commit), { initialProps: { value: "" } });
    act(() => result.current.change("sol"));
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    act(() => result.current.change("sol r"));
    rerender({ value: "sol" });
    expect(result.current.text).toBe("sol r");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(commit).toHaveBeenLastCalledWith("sol r");
  });
});
