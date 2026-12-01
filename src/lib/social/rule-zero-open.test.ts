// A table's circle (`inTableCircle`) decides who its rows may be drawn for, in one place. Only the emitted SQL shows
// the rule; the scratch-branch probe in the PR proves the answers (setter and seated player in, unseated friend out).
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { inTableCircle, inTableCircleAs, seatPlayer } from "./rule-zero-open";

const dialect = new PgDialect();
const render = (q: ReturnType<typeof inTableCircle>) => {
  const out = dialect.sqlToQuery(q);
  return { sql: out.sql.replace(/\s+/g, " "), params: out.params };
};

describe("inTableCircleAs", () => {
  it("is the pod's members for a pod table, and the setter or a player seated at THAT table for a pod-less one", () => {
    const q = render(inTableCircleAs("gt", sql.raw("gs.user_id")));
    expect(q.sql).toBe(
      "(case when gt.pod_id is null then (gs.user_id = gt.set_by or exists (select 1 from \"rule_zero_seats\" circle_seat where circle_seat.table_id = gt.id and circle_seat.user_id = gs.user_id)) else exists (select 1 from \"pod_members\" circle_member where circle_member.pod_id = gt.pod_id and circle_member.user_id = gs.user_id) end)",
    );
    expect(q.params).toEqual([]);
  });

  it("never reaches a pod-less table through the setter's friends: an unseated friend is outside its circle", () => {
    const q = render(inTableCircleAs("gt", sql`${"user_friend"}`));
    const podless = q.sql.slice(q.sql.indexOf(" then "), q.sql.indexOf(" else "));
    expect(podless).not.toContain("friend_links");
    // The only ways in: being the setter, or holding a seat at this very table.
    expect(podless).toBe(" then ($1 = gt.set_by or exists (select 1 from \"rule_zero_seats\" circle_seat where circle_seat.table_id = gt.id and circle_seat.user_id = $2))");
    expect(q.params).toEqual(["user_friend", "user_friend", "user_friend"]);
  });
});

describe("inTableCircle", () => {
  it("qualifies every column to the unaliased table, so a single-table select cannot misresolve one", () => {
    const q = render(inTableCircle(seatPlayer));
    expect(q.sql).toContain('"rule_zero_tables".pod_id is null');
    expect(q.sql).toContain('("rule_zero_seats"."user_id" = "rule_zero_tables".set_by');
    expect(q.sql).toContain('circle_seat.table_id = "rule_zero_tables".id and circle_seat.user_id = "rule_zero_seats"."user_id"');
    expect(q.sql).toContain('circle_member.pod_id = "rule_zero_tables".pod_id and circle_member.user_id = "rule_zero_seats"."user_id"');
  });
});
