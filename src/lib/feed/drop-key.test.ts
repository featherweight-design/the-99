import { describe, expect, it } from "vitest";

import { dropKey } from "./drop-key";

describe("dropKey", () => {
  it("turns a post key into the drop key for the same announcement", () => {
    expect(dropKey("post:4bqFzQ1x2y3Z")).toBe("drop:4bqFzQ1x2y3Z");
  });
});
