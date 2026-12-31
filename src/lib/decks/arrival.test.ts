import { describe, expect, it } from "vitest";
import {
  arrivedFromImport,
  IMPORTED_PARAM,
  arrivalPrintingsParam,
  readArrivalPrintings,
  readArrivedFromLink,
  readUpdateArrival,
  UPDATED_PARAM,
} from "./arrival";

describe("readArrivedFromLink", () => {
  it("builds the deck's address from its number", () => {
    expect(readArrivedFromLink("123456-99")).toEqual({ href: "https://archidekt.com/decks/123456", cards: 99 });
  });
  it.each([undefined, "", "123456", "a-99", "123/../x-99", "1-2-3", ["1-2", "1-2"]])("is null for %j", (value) => {
    expect(readArrivedFromLink(value)).toBeNull();
  });
});

describe("arrivedFromImport", () => {
  it("is true for the value the import push writes", () => {
    expect(arrivedFromImport("1")).toBe(true);
  });

  it("is false when the param is absent", () => {
    expect(arrivedFromImport(undefined)).toBe(false);
  });

  // A hand-typed or half-remembered param should not claim an import happened:
  // the arrival strip states a fact about how the player got here.
  it("is false for any other value, including a repeated param", () => {
    expect(arrivedFromImport("true")).toBe(false);
    expect(arrivedFromImport("")).toBe(false);
    expect(arrivedFromImport(["1", "1"])).toBe(false);
  });

  it("names the param the entry surface appends", () => {
    expect(IMPORTED_PARAM).toBe("imported");
  });
});

describe("readUpdateArrival", () => {
  it("reads the three counts the apply push writes", () => {
    expect(readUpdateArrival("19-6-1")).toEqual({ in: 19, out: 6, kept: 1 });
  });

  // The apply always writes all three, but a kept of zero is the common case and
  // a two-part value is the shape a person would type. Both mean kept nothing.
  it("defaults kept to zero when the third part is absent", () => {
    expect(readUpdateArrival("19-6")).toEqual({ in: 19, out: 6, kept: 0 });
  });

  it("reads zeroes rather than treating them as absent", () => {
    expect(readUpdateArrival("0-0-0")).toEqual({ in: 0, out: 0, kept: 0 });
  });

  // State 20. The param is still the trace of an update, so the strip shows and
  // says so without figures — never a sentence with NaN in it.
  it("is countless for a value that is not two or three numbers", () => {
    expect(readUpdateArrival("19")).toBe("countless");
    expect(readUpdateArrival("19-6-1-4")).toBe("countless");
    expect(readUpdateArrival("a-b")).toBe("countless");
    expect(readUpdateArrival("-1-6")).toBe("countless");
    expect(readUpdateArrival(["19-6", "19-6"])).toBe("countless");
    // `?updated=` is still the param, however empty it is.
    expect(readUpdateArrival("")).toBe("countless");
  });

  // Digits alone are not a figure this app wrote. Past 2^53 `Number` stops
  // round-tripping and eventually returns Infinity, and either would reach the
  // sentence as a count.
  it("is countless for digits too large to be a count", () => {
    expect(readUpdateArrival(`${"9".repeat(400)}-6`)).toBe("countless");
    expect(readUpdateArrival("9007199254740993-6")).toBe("countless");
  });

  // No param at all is an ordinary visit, which is a different thing from an
  // update whose figures did not survive the trip.
  it("is null when there is no param", () => {
    expect(readUpdateArrival(undefined)).toBeNull();
  });

  it("names the param the apply appends", () => {
    expect(UPDATED_PARAM).toBe("updated");
  });
});

describe("arrival printings (deck printings)", () => {
  it("writes both counts, and nothing when both are 0", () => {
    expect(arrivalPrintingsParam(12, 3)).toBe("12-3");
    expect(arrivalPrintingsParam(0, 2)).toBe("0-2");
    expect(arrivalPrintingsParam(0, 0)).toBeNull();
  });

  it("reads what it writes", () => {
    expect(readArrivalPrintings("12-3")).toEqual({ kept: 12, notOwned: 3 });
    expect(readArrivalPrintings(arrivalPrintingsParam(0, 2)!)).toEqual({ kept: 0, notOwned: 2 });
  });

  it("adds no clause for anything it did not write", () => {
    for (const v of [undefined, "", "12", "12-3-1", "a-b", "0-0", "01-2", "1-02", ["1-2", "3-4"], "9".repeat(20) + "-1"]) {
      expect(readArrivalPrintings(v as string | string[] | undefined)).toBeNull();
    }
  });
});
