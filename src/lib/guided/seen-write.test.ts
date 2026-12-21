import { describe, expect, it } from "vitest";
import { markGuidedSeenWrite } from "./store";

describe("markGuidedSeenWrite (addendum-guided-wait G3)", () => {
  const { sql, params } = markGuidedSeenWrite("user_1", "run_1").toSQL();

  it("stamps ready_seen_at on the reader's own run only", () => {
    expect(sql).toMatch(/^update "guided_builds" set "ready_seen_at" = now\(\) where /);
    expect(sql).toContain(`"guided_builds"."id" = $`);
    expect(sql).toContain(`"guided_builds"."user_id" = $`);
    expect(params).toEqual(expect.arrayContaining(["run_1", "user_1"]));
  });

  it("only on a finished draft run, and only once", () => {
    expect(sql).toContain(`"guided_builds"."kind" = $`);
    expect(params).toContain("draft");
    expect(sql).toContain(`"guided_builds"."status" <> $`);
    expect(params).toContain("pending");
    expect(sql).toContain(`"guided_builds"."ready_seen_at" is null`);
  });
});
