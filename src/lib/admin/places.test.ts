// Money's switch keeps the month across Spend, Revenue and Breakdown (admin redesign A5, B5).
import { describe, expect, it } from "vitest";
import { moneyHref, moneyViews, parseMoneyView } from "./places";

const OCT = { year: 2026, month: 9 };
const SEP = { year: 2026, month: 8 };

describe("moneyHref", () => {
  it("drops the view on Spend and the month on the current one", () => {
    expect(moneyHref("spend", OCT, OCT)).toBe("/admin/money");
    expect(moneyHref("revenue", OCT, OCT)).toBe("/admin/money?view=revenue");
    expect(moneyHref("breakdown", SEP, OCT)).toBe("/admin/money?view=breakdown&month=2026-09");
    expect(moneyHref("spend", SEP, OCT)).toBe("/admin/money?month=2026-09");
  });
});

describe("parseMoneyView", () => {
  it("reads a known view and falls back to Spend", () => {
    expect(parseMoneyView("revenue")).toBe("revenue");
    expect(parseMoneyView("breakdown")).toBe("breakdown");
    expect(parseMoneyView("costs")).toBe("spend");
    expect(parseMoneyView(undefined)).toBe("spend");
  });
});

describe("moneyViews", () => {
  it("counts open disputes on Revenue only, and none when there are none", () => {
    expect(moneyViews(OCT, OCT, 2).map((v) => [v.value, "count" in v ? v.count : null])).toEqual([["spend", null], ["revenue", 2], ["breakdown", null]]);
    expect(moneyViews(OCT, OCT, 0).some((v) => "count" in v)).toBe(false);
  });
});
