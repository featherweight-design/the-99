import { afterEach, describe, expect, it, vi } from "vitest";

import { codeKey } from "./code-key";

afterEach(() => vi.unstubAllEnvs());

describe("codeKey", () => {
  it("names the page's own fingerprint", () => {
    vi.stubEnv("LIST_CODE_KEYS", JSON.stringify({ home: "aaa", decks: "bbb" }));
    expect(codeKey("home")).toBe("code:aaa");
    expect(codeKey("decks")).toBe("code:bbb");
  });

  it("is null for a page without one, and for every page when the build made none", () => {
    vi.stubEnv("LIST_CODE_KEYS", JSON.stringify({ home: "aaa" }));
    expect(codeKey("lineup")).toBeNull();
    vi.stubEnv("LIST_CODE_KEYS", "");
    expect(codeKey("home")).toBeNull();
  });
});
