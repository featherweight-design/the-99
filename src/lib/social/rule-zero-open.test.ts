// A table's circle (`inTableCircle`) decides who its rows may be drawn for, in one place. Only the emitted SQL shows
// the rule; the scratch-branch probe in the PR proves the answers (setter and seated player in, unseated friend out).
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { ruleZeroCopy } from "../copy/rule-zero";
import { inTableCircle, inTableCircleAs, seatDisplayName, seatPlayer, seatStranger } from "./rule-zero-open";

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

// Readiness F1: at a pod-less (friends) table a seated non-friend is drawn as initials with no deck.
describe("seatStranger and seatDisplayName", () => {
  const VIEWER = "user_viewer";
  const base = { podId: null, userId: "user_max", friend: null, displayName: "Max Power" };

  it("masks a non-friend at a pod-less table to initials", () => {
    expect(seatStranger(base, VIEWER)).toBe(true);
    expect(seatDisplayName(base, base.displayName, VIEWER)).toBe("MP");
  });

  it("falls back to the stranger word when the name has no letter or digit, so the seat still labels a game", () => {
    expect(seatDisplayName(base, "🦉 🌙", VIEWER)).toBe(ruleZeroCopy.seat.stranger);
  });

  it("keeps the full name for a friend, the viewer, or any seat at a pod table", () => {
    expect(seatDisplayName({ ...base, friend: "user_max" }, base.displayName, VIEWER)).toBe("Max Power");
    expect(seatDisplayName({ ...base, userId: VIEWER }, base.displayName, VIEWER)).toBe("Max Power");
    expect(seatDisplayName({ ...base, podId: "d0000000-0000-4000-8000-000000000001" }, base.displayName, VIEWER)).toBe("Max Power");
    expect(seatStranger({ ...base, podId: "d0000000-0000-4000-8000-000000000001" }, VIEWER)).toBe(false);
  });
});
