import { afterEach, describe, expect, it, vi } from "vitest";
import { reveal } from "../../lib/ui/reveal";
import { landOnTabPress, landOnTabSwitch, TAB_PRESS_ROOM_PX, TAB_SWITCH_GLIDE_PX } from "./reveal-tab";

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

describe("landOnTabPress", () => {
  function mount(rowTop: number) {
    const wrap = document.createElement("div");
    const row = document.createElement("div");
    row.setAttribute("role", "tablist");
    row.getBoundingClientRect = () => ({ top: rowTop, bottom: rowTop + 44 }) as DOMRect;
    const panel = document.createElement("div");
    panel.id = "panel-analysis";
    panel.tabIndex = -1;
    wrap.append(row, panel);
    document.body.appendChild(wrap);
    return panel;
  }

  // Deck header chips T2: on a phone the tab row stands at the window's foot, so the press brings it up.
  it("brings the tab row up when too little of the panel would show", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const panel = mount(window.innerHeight - TAB_PRESS_ROOM_PX + 10);
    landOnTabPress("panel-analysis");
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(panel);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect((scrollBy.mock.calls[0][0] as ScrollToOptions).top).toBe(window.innerHeight - TAB_PRESS_ROOM_PX + 2);
    scrollBy.mockRestore();
  });

  // Desktop: the row and room under it are on screen, so nothing moves.
  it("leaves the page where it is when the panel already shows", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    mount(100);
    landOnTabPress("panel-analysis");
    vi.advanceTimersToNextFrame();
    expect(scrollBy).not.toHaveBeenCalled();
    scrollBy.mockRestore();
  });
});
