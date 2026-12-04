// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tourPictureSrc } from "../discovery/tour-steps";

const load = vi.fn(() => Promise.resolve([]));
const srcs: string[] = [];

beforeEach(() => {
  vi.resetModules();
  srcs.length = 0;
  load.mockClear();
  Object.defineProperty(document, "fonts", { value: { load }, configurable: true });
  document.documentElement.style.setProperty("--font-display-face", "var(--font-cinzel), serif");
  vi.stubGlobal(
    "Image",
    class {
      decoding = "";
      set src(v: string) {
        srcs.push(v);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("preloadTour", () => {
  it("requests each picture once, in the theme in force", async () => {
    const { preloadTour } = await import("./preload");
    preloadTour(undefined, ["tour-decks", "tour-shopping"]);
    preloadTour(undefined, ["tour-decks"]);
    expect(srcs).toEqual([tourPictureSrc(undefined, "tour-decks"), tourPictureSrc(undefined, "tour-shopping")]);
  });

  it("asks only for the face in force, at the weights the titles draw", async () => {
    const { preloadTour } = await import("./preload");
    preloadTour(undefined, []);
    expect(load).toHaveBeenCalledTimes(2);
    for (const [spec] of load.mock.calls as unknown as string[][]) expect(spec).toContain("--font-cinzel");
  });

  it("asks for no face when none resolves", async () => {
    document.documentElement.style.removeProperty("--font-display-face");
    const { preloadTour } = await import("./preload");
    preloadTour(undefined, []);
    expect(load).not.toHaveBeenCalled();
  });
});
