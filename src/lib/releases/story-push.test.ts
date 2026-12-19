import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ available: vi.fn(), prefs: vi.fn(), devices: vi.fn(), capture: vi.fn() }));
vi.mock("../../db", () => ({ db: { select: () => ({ from: () => ({ where: () => ({ limit: () => m.devices() }) }) }) } }));
vi.mock("../push/available", () => ({ pushAvailable: () => m.available() }));
vi.mock("../push/prefs", () => ({ readPushPrefs: () => m.prefs() }));
vi.mock("../sentry/capture", () => ({ captureServerError: (...a: unknown[]) => m.capture(...a) }));

import { loadLorePush } from "./story-push";

const env = {} as NodeJS.ProcessEnv;
const prefs = (declined: string[] = []) => ({ map: {}, declined });

beforeEach(() => {
  m.available.mockReturnValue(true);
  m.prefs.mockResolvedValue(prefs());
  m.devices.mockResolvedValue([{ id: "d1" }]);
  m.capture.mockReset();
});

describe("loadLorePush (Lore boost B5)", () => {
  it("is null where push cannot work, so the line offers nothing", async () => {
    m.available.mockReturnValue(false);
    expect(await loadLorePush("u1", env)).toBeNull();
  });

  it("is on by default with a device, off without one", async () => {
    expect(await loadLorePush("u1", env)).toBe(true);
    m.devices.mockResolvedValue([]);
    expect(await loadLorePush("u1", env)).toBe(false);
  });

  it("is off when the reader turned the lore push off", async () => {
    m.prefs.mockResolvedValue(prefs(["lore"]));
    expect(await loadLorePush("u1", env)).toBe(false);
  });

  it("reads as off and reports a failed read", async () => {
    m.prefs.mockRejectedValue(new Error("down"));
    expect(await loadLorePush("u1", env)).toBe(false);
    expect(m.capture).toHaveBeenCalledWith("release-story-push", expect.any(Error));
  });
});
