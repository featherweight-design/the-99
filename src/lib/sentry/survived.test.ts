import { beforeEach, describe, expect, it, vi } from "vitest";

const capture = vi.hoisted(() => ({ captureServerError: vi.fn() }));
vi.mock("./capture", () => capture);

import { reportSurvived, SURVIVED_EVERY_MS } from "./survived";

beforeEach(() => {
  capture.captureServerError.mockReset();
});

describe("reportSurvived", () => {
  it("sends the tag and the error", () => {
    const error = new Error("boom");
    reportSurvived("test.sends", error, 0);
    expect(capture.captureServerError).toHaveBeenCalledExactlyOnceWith("test.sends", error);
  });

  it("sends one report a tag in the window, and another after it", () => {
    reportSurvived("test.window", new Error("a"), 1_000);
    reportSurvived("test.window", new Error("b"), 1_000 + SURVIVED_EVERY_MS - 1);
    expect(capture.captureServerError).toHaveBeenCalledTimes(1);
    reportSurvived("test.window", new Error("c"), 1_000 + SURVIVED_EVERY_MS);
    expect(capture.captureServerError).toHaveBeenCalledTimes(2);
  });

  it("counts each tag on its own", () => {
    reportSurvived("test.one", new Error("a"), 0);
    reportSurvived("test.two", new Error("a"), 0);
    expect(capture.captureServerError).toHaveBeenCalledTimes(2);
  });

  it("says nothing for control flow, an abort or an expected refusal, and lets the next real error through", () => {
    reportSurvived("test.expected", Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/;307;" }), 0);
    reportSurvived("test.expected", new DOMException("left", "AbortError"), 0);
    reportSurvived("test.expected", new Error("unauthenticated"), 0);
    reportSurvived("test.expected", new Error("deck not found"), 0);
    expect(capture.captureServerError).not.toHaveBeenCalled();
    reportSurvived("test.expected", new Error("real"), 0);
    expect(capture.captureServerError).toHaveBeenCalledTimes(1);
  });

  it("never throws, whatever was thrown or whatever reporting does", () => {
    capture.captureServerError.mockImplementation(() => {
      throw new Error("sentry is down");
    });
    for (const [i, thrown] of [undefined, null, "words", 3, new Error("x")].entries()) {
      expect(() => reportSurvived(`test.throws-${i}`, thrown, 0)).not.toThrow();
    }
  });
});
