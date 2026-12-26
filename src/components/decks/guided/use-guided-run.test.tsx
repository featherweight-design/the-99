import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ read: vi.fn(), capture: vi.fn() }));
vi.mock("../../../app/decks/guided-actions", () => ({ readGuidedStateAction: m.read, startGuidedAction: vi.fn() }));
vi.mock("../../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));
vi.mock("../../../lib/analytics/posthog", () => ({ captureEngagement: m.capture }));

import type { GuidedState } from "../../../lib/guided/store";
import { GUIDED_POLL_MS, picksOfRun, useGuidedRun } from "./use-guided-run";

const run = (state: GuidedState["state"], id = "r1") => ({ id, state, stage: null }) as unknown as GuidedState;

describe("useGuidedRun counts how a run ended", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());

  it("once, even when two reads out together both bring the end", async () => {
    const lands: ((s: GuidedState) => void)[] = [];
    m.read.mockImplementation(() => new Promise((r) => { lands.push(r); }));
    renderHook(() => useGuidedRun("d1", run("running")));
    await act(async () => { await vi.advanceTimersByTimeAsync(GUIDED_POLL_MS * 2); });
    expect(lands).toHaveLength(2);
    await act(async () => { lands.forEach((land) => land(run("short"))); });
    expect(m.capture.mock.calls).toEqual([["guided_finished", { outcome: "short" }]]);
  });

  it("never for a run already finished when the page opened", async () => {
    renderHook(() => useGuidedRun("d1", run("done")));
    await act(async () => { await vi.advanceTimersByTimeAsync(GUIDED_POLL_MS * 2); });
    expect(m.capture).not.toHaveBeenCalled();
  });

  it("sends the strategies the run was given again on a retry, and none for a run without", () => {
    const row = { ...run("failed"), strategyKey: "plan" };
    expect(picksOfRun({ ...row, strategies: [{ id: "deck" }, { id: "side" }] } as unknown as GuidedState)).toMatchObject({ strategyKey: "plan", strategies: ["deck", "side"] });
    expect(picksOfRun(row)).not.toHaveProperty("strategies");
  });
});
