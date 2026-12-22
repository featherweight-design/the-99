import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const readAction = vi.hoisted(() => vi.fn());
vi.mock("../../../app/decks/guided-actions", () => ({ readCommanderReadAction: readAction }));
vi.mock("../../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { useCommanderRead } from "./use-commander-read";

describe("useCommanderRead", () => {
  it("reads a failed answer again on a retry, reading at once, and leaves a good one alone", async () => {
    readAction.mockResolvedValueOnce({ at: "failed" });
    const { result } = renderHook(() => useCommanderRead("c1", null, true));
    await act(async () => {});
    expect(result.current[0]).toEqual({ at: "failed" });

    let land!: (a: unknown) => void;
    readAction.mockReturnValueOnce(new Promise((r) => { land = r; }));
    act(() => result.current[1]());
    expect(result.current[0]).toEqual({ at: "reading" });
    expect(readAction).toHaveBeenCalledTimes(2);
    const read = { at: "read", read: { themes: [], notes: [] } };
    await act(async () => { land(read); });
    expect(result.current[0]).toEqual(read);

    act(() => result.current[1]());
    expect(result.current[0]).toEqual(read);
    expect(readAction).toHaveBeenCalledTimes(2);
  });
});
