import { describe, expect, it } from "vitest";
import { LOCAL_DEV_BRANCH, PRODUCTION_BRANCH, STAGING_BRANCH } from "./scratch-branch.mjs";
import { parsePublicId, stagingOnly } from "./staging-welcome-reset.mjs";

describe("parsePublicId", () => {
  it("accepts a uuid, trimmed and lower-cased", () => {
    expect(parsePublicId(" 3F2504E0-4F89-41D3-9A0C-0305E82C3301 ")).toEqual({ ok: true, id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" });
  });
  it.each([undefined, "", "user_123", "3f2504e0-4f89-41d3-9a0c", "3f2504e0-4f89-41d3-9a0c-0305e82c3301; drop"])("refuses %j", (raw) => {
    expect(parsePublicId(raw).ok).toBe(false);
  });
});

describe("stagingOnly", () => {
  it("passes staging", () => expect(stagingOnly(STAGING_BRANCH)).toEqual({ ok: true }));
  it.each([PRODUCTION_BRANCH, LOCAL_DEV_BRANCH, "br-some-scratch-1234", null])("refuses %j", (branch) => {
    expect(stagingOnly(branch).ok).toBe(false);
  });
});
