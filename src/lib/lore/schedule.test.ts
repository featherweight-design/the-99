import { describe, expect, it } from "vitest";
import { LORE_ARCS, arcById } from "./arcs";
import { arcWeekOn, isOut, mondayOf, publishAt, upcomingMondays, zonedInstant } from "./schedule";

describe("lore schedule", () => {
  it("puts 08:00 Chicago at 14:00 UTC in winter and 13:00 UTC in summer", () => {
    expect(zonedInstant("2027-02-15", 8).toISOString()).toBe("2027-02-15T14:00:00.000Z");
    expect(zonedInstant("2027-03-29", 8).toISOString()).toBe("2027-03-29T13:00:00.000Z");
    // The Monday after the March DST change (Mar 14, 2027).
    expect(zonedInstant("2027-03-15", 8).toISOString()).toBe("2027-03-15T13:00:00.000Z");
  });

  it("dates each week from the arc's start Monday", () => {
    const stx = arcById("back-to-strixhaven")!;
    expect(mondayOf(stx, 1)).toBe("2027-03-29");
    expect(mondayOf(stx, 5)).toBe("2027-04-26");
    expect(publishAt(stx, 3).toISOString()).toBe("2027-04-12T13:00:00.000Z");
  });

  it("starts every arc on a Monday, with no two arcs on one Monday", () => {
    const seen = new Set<string>();
    for (const arc of LORE_ARCS) {
      expect(new Date(`${arc.startsOn}T00:00:00Z`).getUTCDay()).toBe(1);
      arc.weeks.forEach((_, i) => {
        const m = mondayOf(arc, i + 1);
        expect(seen.has(m)).toBe(false);
        seen.add(m);
      });
    }
  });

  it("finds a Monday's arc week, or a week off", () => {
    expect(arcWeekOn("2027-04-19")).toMatchObject({ arc: { id: "back-to-strixhaven" }, week: 4 });
    expect(arcWeekOn("2027-05-03")).toBeNull();
    expect(arcWeekOn("2027-05-10")).toMatchObject({ arc: { id: "kamigawa-titanbreach" }, week: 1 });
  });

  it("lists this Monday until its 08:00 has passed", () => {
    expect(upcomingMondays(new Date("2027-04-12T12:59:00Z"), 2)).toEqual(["2027-04-12", "2027-04-19"]);
    expect(upcomingMondays(new Date("2027-04-12T13:00:00Z"), 2)).toEqual(["2027-04-19", "2027-04-26"]);
    expect(upcomingMondays(new Date("2027-04-07T18:00:00Z"), 5)).toEqual(["2027-04-12", "2027-04-19", "2027-04-26", "2027-05-03", "2027-05-10"]);
  });

  it("calls a piece out only once scheduled and due", () => {
    const at = new Date("2027-04-12T13:00:00Z");
    expect(isOut({ state: "scheduled", publishAt: at }, new Date("2027-04-12T13:00:00Z"))).toBe(true);
    expect(isOut({ state: "scheduled", publishAt: at }, new Date("2027-04-12T12:59:59Z"))).toBe(false);
    expect(isOut({ state: "draft", publishAt: at }, new Date("2027-05-01T00:00:00Z"))).toBe(false);
  });
});
