import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { markGuidedIntroSeenWrite } from "./intro-seen";

describe("markGuidedIntroSeenWrite (addendum-guided-wait H4)", () => {
  const { sql, params } = markGuidedIntroSeenWrite("user_1", db).toSQL();

  it("stamps the reader's row with the time of the mark", () => {
    expect(sql).toContain(`on conflict ("user_id") do update set "guided_intro_seen_at" = now()`);
    expect(params).toContain("user_1");
  });

  it("updates only while the mark is null, so a later build moves no stamp", () => {
    expect(sql).toMatch(/ where "user_prefs"\."guided_intro_seen_at" is null returning /);
  });

  it("returns a row only from the write that set the mark", () => {
    expect(sql).toMatch(/ returning "guided_intro_seen_at"$/);
  });
});
