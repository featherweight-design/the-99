// The guests kept on the setter's device (D10 addendum, G4): one key per table, gone at the table's close, never throws.
import { afterEach, describe, expect, it, vi } from "vitest";

import { readTableGuests, writeTableGuests } from "./table-guests";

const NOW = 1_000_000;
const guests = [{ key: "g1", name: "Sam" }, { key: "g2", name: "Rae" }];

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("table guests", () => {
  it("round-trips a table's guests in seating order", () => {
    writeTableGuests("t1", guests, NOW + 10);
    expect(readTableGuests("t1", NOW)).toEqual(guests);
  });

  it("keeps each table's guests under its own key", () => {
    writeTableGuests("t1", guests, NOW + 10);
    expect(readTableGuests("t2", NOW)).toEqual([]);
  });

  it("reads an expired entry as none and removes it", () => {
    writeTableGuests("t1", guests, NOW + 10);
    expect(readTableGuests("t1", NOW + 10)).toEqual([]);
    expect(window.localStorage.length).toBe(0);
  });

  it("writing none removes the entry", () => {
    writeTableGuests("t1", guests, NOW + 10);
    writeTableGuests("t1", [], NOW + 10);
    expect(window.localStorage.length).toBe(0);
  });

  it("reads a corrupt entry as none", () => {
    window.localStorage.setItem("the99.tableGuests.t1", "{nope");
    expect(readTableGuests("t1", NOW)).toEqual([]);
  });

  it("never throws when storage refuses", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => writeTableGuests("t1", guests, NOW + 10)).not.toThrow();
    expect(readTableGuests("t1", NOW)).toEqual([]);
  });
});
