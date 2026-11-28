import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { markTuningIntroSeenWrite } from "./intro-seen";

describe("markTuningIntroSeenWrite", () => {
  const { sql, params } = markTuningIntroSeenWrite("user_1", db).toSQL();

  it("stamps the reader's row with the time of the mark", () => {
    expect(sql).toContain(`on conflict ("user_id") do update set "tuning_intro_seen_at" = now()`);
    expect(params).toContain("user_1");
  });

  it("updates only while the mark is null, so a later run moves no stamp", () => {
    expect(sql).toMatch(/ where "user_prefs"\."tuning_intro_seen_at" is null returning /);
  });

  it("returns a row only from the write that set the mark", () => {
    expect(sql).toMatch(/ returning "tuning_intro_seen_at"$/);
  });
});
