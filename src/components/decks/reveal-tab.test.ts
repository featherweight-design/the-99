import { afterEach, describe, expect, it, vi } from "vitest";
import { reveal } from "../../lib/ui/reveal";
import { landOnTabSwitch, TAB_SWITCH_GLIDE_PX } from "./reveal-tab";

vi.mock("../../lib/ui/reveal", async (orig) => ({ ...(await orig<typeof import("../../lib/ui/reveal")>()), reveal: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("landOnTabSwitch", () => {
  // Hugh, 2026-12-20: from the foot of a long deck list the landing eased the whole way up.
  it("lands a panel scrolled out of sight with no beat and a capped glide", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    const panel = document.createElement("div");
    panel.id = "panel-deck";
    panel.getBoundingClientRect = () => ({ top: -4000, bottom: -3000 }) as DOMRect;
    document.body.appendChild(panel);
    landOnTabSwitch("panel-deck");
    vi.advanceTimersToNextFrame();
    expect(vi.mocked(reveal)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(reveal).mock.calls[0][0]).toBe(panel);
    expect(vi.mocked(reveal).mock.calls[0][4]).toEqual({ beat: false, glide: TAB_SWITCH_GLIDE_PX });
  });
});
