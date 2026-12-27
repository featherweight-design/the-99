// Which runs count as free, rendered without a database.
import { describe, expect, it } from "vitest";
import { freeSpendQuery } from "./free-credit-alert";

const START = new Date("2027-02-01T00:00:00Z");
const END = new Date("2027-03-01T00:00:00Z");

describe("freeSpendQuery", () => {
  it("counts player runs no plan or pack funded, on every status, inside the month", () => {
    const q = freeSpendQuery(START, END, null).toSQL();
    expect(q.sql).toContain(`left join "credit_grants" on "credit_grants"."id" = "model_calls"."credit_grant_id"`);
    expect(q.sql).toContain(`("model_calls"."credit_grant_id" is null or "credit_grants"."source" not in (`);
    expect(q.sql).toContain(`"model_calls"."origin" = $`);
    expect(q.sql).not.toContain(`"status"`);
    expect(q.sql).not.toContain(`"user_id" <>`);
    expect(q.params).toEqual(expect.arrayContaining(["player", "plan", "pack"]));
  });

  it("leaves the owner's own runs out", () => {
    const q = freeSpendQuery(START, END, "user_owner").toSQL();
    expect(q.sql).toContain(`"model_calls"."user_id" <> $`);
    expect(q.params).toContain("user_owner");
  });
});
