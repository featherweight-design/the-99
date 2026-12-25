import { describe, expect, it } from "vitest";
import { earnedKeys, rewardExternalId, toolsTried, weekKey, weekStart, type RewardFacts } from "./rule";

const NOW = new Date("2026-12-24T18:00:00Z"); // a Thursday
const none: RewardFacts = { scanned: false, tracked: false, traded: false, tradedThisWeek: false, feedback: false, friend: false, features: [], loggedThisWeek: false };

describe("earnedKeys", () => {
  it("earns nothing for a player who has done nothing", () => {
    expect(earnedKeys(none, NOW)).toEqual([]);
  });

  it("earns each discovery by its own fact, and all six together", () => {
    expect(earnedKeys({ ...none, scanned: true }, NOW)).toEqual(["scan"]);
    expect(earnedKeys({ ...none, tracked: true }, NOW)).toEqual(["tracker"]);
    expect(earnedKeys({ ...none, traded: true }, NOW)).toEqual(["trade"]);
    expect(earnedKeys({ ...none, feedback: true }, NOW)).toEqual(["feedback"]);
    expect(earnedKeys({ ...none, friend: true }, NOW)).toEqual(["friend"]);
    expect(earnedKeys({ ...none, features: ["synopsis", "intake", "fits_read"] }, NOW)).toEqual(["tools"]);
  });

  it("earns one weekly credit, whether the week held a game, a trade or both", () => {
    const week = "week-2026-12-21";
    expect(earnedKeys({ ...none, loggedThisWeek: true }, NOW)).toEqual([week]);
    expect(earnedKeys({ ...none, traded: true, tradedThisWeek: true }, NOW)).toEqual(["trade", week]);
    expect(earnedKeys({ ...none, loggedThisWeek: true, tradedThisWeek: true }, NOW)).toEqual([week]);
  });
});

describe("toolsTried", () => {
  it("counts Suggested changes once under both its features, and ignores a feature that is no tool", () => {
    expect(toolsTried(["tuning", "suggested_changes_v2", "synopsis"])).toBe(2);
    expect(toolsTried(["labels", "toString", "guided_build"])).toBe(1);
  });
});

describe("the week", () => {
  it("runs Monday to Sunday in UTC, across a year's end", () => {
    expect(weekStart(new Date("2026-12-21T00:00:00Z")).toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(weekStart(new Date("2026-12-27T23:59:59Z")).toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(weekKey(new Date("2027-01-03T12:00:00Z"))).toBe("week-2026-12-28");
  });

  it("names a lot by the account and the reward, so one of each can exist", () => {
    expect(rewardExternalId("user_a", "scan")).toBe("earned:scan:user_a");
    expect(rewardExternalId("user_a", weekKey(NOW))).toBe("earned:week-2026-12-21:user_a");
  });
});
