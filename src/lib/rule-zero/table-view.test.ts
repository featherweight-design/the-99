import { describe, expect, it } from "vitest";

import { TABLES, VIEWER_DECK_ID } from "../social/rule-zero-fixtures";
import { drawTable, logGameHref, logPrefillGame, logPrefillTable, middleBrackets, type SeatDraw } from "./table-view";
import { named } from "../person-name/mint";
import { plain } from "../person-name/testing";

const byName = (seats: SeatDraw[], name: string) => seats.find((s) => plain(s.seat.displayName) === name)!;
const flagOf = (s: SeatDraw) => (s.read?.flag ? (s.read.flag.split ? "split" : s.read.flag.dir) : null);

describe("drawTable", () => {
  it("T1: four Clash decks read balanced, with no flag", () => {
    const d = drawTable(TABLES.T1);
    expect(d.headline).toEqual({ kind: "balanced", reads: [3] });
    expect(d.seats.map(flagOf)).toEqual([null, null, null, null]);
    expect(d.read).toMatchObject({ kind: "read", middle: 3, band: true });
  });

  it("T2: one high outlier names the High-Power limit it passed and lifts that count", () => {
    const d = drawTable(TABLES.T2);
    const colin = byName(d.seats, "Colin");
    expect(d.headline).toMatchObject({ kind: "one", dir: "high" });
    expect(flagOf(colin)).toBe("high");
    expect(colin.drivers).toEqual({ kind: "ruledOut", below: 4, reasons: [{ rule: "gameChangers", have: 7, limit: 6 }] });
    expect(colin.driving).toEqual(["gameChangers"]);
  });

  it("T3: one low outlier speaks whyLow", () => {
    const d = drawTable(TABLES.T3);
    const peter = byName(d.seats, "Peter");
    expect(d.headline).toMatchObject({ kind: "one", dir: "low" });
    expect(peter.drivers).toEqual({ kind: "low", bracket: 2 });
    expect(peter.driving).toEqual([]);
  });

  it("T4: 2, 3, 3, 4 flags one each way", () => {
    const d = drawTable(TABLES.T4);
    expect(d.headline).toEqual({ kind: "two" });
    expect(d.seats.map(flagOf)).toEqual([null, "high", "low", null]);
  });

  it("T5: a two-seat split draws no band, and only the upper seat names a reason", () => {
    const d = drawTable(TABLES.T5);
    expect(d.headline).toEqual({ kind: "split" });
    expect(d.read).toMatchObject({ kind: "read", band: false });
    expect(d.seats.map(flagOf)).toEqual(["split", "split"]);
    expect(d.seats[0].drivers).toEqual({ kind: "none" });
    expect(d.seats[1].drivers.kind).toBe("ruledOut");
  });

  it("T6: an answered range draws the answer with the range kept; an undeclared one is measured from its nearer end", () => {
    const d = drawTable(TABLES.T6);
    const colin = byName(d.seats, "Colin");
    const peter = byName(d.seats, "Peter");
    expect(colin.chip).toEqual({ permits: [4, 5], answered: 4 });
    expect(colin.rangeLine).toEqual({ kind: "declared", answer: 4, permits: [4, 5] });
    expect(colin.drivers).toMatchObject({ kind: "ruledOut", below: 3, reasons: [{ rule: "gameChangers", have: 5, limit: 3 }] });
    expect(colin.driving).toEqual(["gameChangers"]);
    expect(peter.chip).toEqual({ permits: [1, 2], answered: null });
    expect(peter.rangeLine).toEqual({ kind: "undeclared", from: 2 });
    expect(flagOf(peter)).toBe("low");
    expect(d.headline).toEqual({ kind: "two" });
  });

  it("T7: a drifted declaration keeps the range and is never compared as the declared 1", () => {
    const colin = byName(drawTable(TABLES.T7).seats, "Colin");
    expect(colin.chip).toEqual({ permits: [4, 5], answered: null });
    expect(colin.rangeLine).toEqual({ kind: "drifted", declared: 1, from: 4 });
    expect(flagOf(colin)).toBe("high");
  });

  it("T8: short, over 100 and stale; the over-100 deck's stored reading is not used", () => {
    const d = drawTable(TABLES.T8);
    expect(byName(d.seats, "Colin").state).toEqual({ kind: "stale" });
    expect(byName(d.seats, "Peter").state).toEqual({ kind: "illegal", cards: 87 });
    const max = byName(d.seats, "Max");
    expect(max.state).toEqual({ kind: "illegal", cards: 101 });
    expect(max.chip).toBeNull();
    expect(max.read).toBeNull();
    expect(d.leftOut).toBe(2);
    expect(d.headline).toEqual({ kind: "leftOut", n: 2 });
  });

  it("T9: a legal deck with no reading is read on the spot and named in the headline", () => {
    const d = drawTable(TABLES.T9);
    expect(byName(d.seats, "Peter").state).toEqual({ kind: "unread" });
    expect(d.headline).toMatchObject({ kind: "reading", seat: { seat: { displayName: named("Peter") } } });
  });

  it("T10: fewer than two read seats has nothing to compare", () => {
    const d = drawTable(TABLES.T10);
    expect(d.read).toEqual({ kind: "notEnough", read: 1 });
    expect(d.headline).toEqual({ kind: "nothing" });
    expect(byName(d.seats, "Max").state).toEqual({ kind: "waiting" });
  });

  it("leaves an unreadable reading out as needsAnalysis, never read on the spot", () => {
    const d = drawTable(TABLES.needsAnalysis);
    expect(byName(d.seats, "Peter").state).toEqual({ kind: "needsAnalysis" });
    expect(d.headline).toEqual({ kind: "leftOut", n: 1 });
  });

  it("an undeclared range beside single brackets is balanced with no shared reading, though its face matches", () => {
    const d = drawTable(TABLES.mixed);
    expect(byName(d.seats, "Peter").read?.face).toBe(2);
    expect(d.headline).toEqual({ kind: "balanced", reads: null });
  });

    it("keys every seat by its seat number", () => {
    expect(drawTable(TABLES.T1).seats.map((s) => s.key)).toEqual(["seat-1", "seat-2", "seat-3", "seat-4"]);
  });
});

describe("middleBrackets", () => {
  it("names one bracket, or the two a middle sits between", () => {
    expect(middleBrackets(3)).toEqual([3]);
    expect(middleBrackets(2.5)).toEqual([2, 3]);
  });
});

describe("logGameHref", () => {
  it("opens the viewer's seated deck's Games tab for this table", () => {
    expect(logGameHref(TABLES.T1)).toBe(`/decks/${VIEWER_DECK_ID}?tab=games&table=table-1`);
  });

  it("is absent while the viewer's seat waits", () => {
    expect(logGameHref({ tableId: "t", viewerDeckId: null })).toBeNull();
  });
});

describe("logPrefillTable", () => {
  it("reads the table only on the Games tab", () => {
    expect(logPrefillTable({ tab: "games", table: "t1" })).toBe("t1");
    expect(logPrefillTable({ tab: "deck", table: "t1" })).toBeNull();
    expect(logPrefillTable({ table: "t1" })).toBeNull();
  });

  it("reads nothing from an absent or repeated parameter", () => {
    expect(logPrefillTable({ tab: "games" })).toBeNull();
    expect(logPrefillTable({ tab: "games", table: ["t1", "t2"] })).toBeNull();
  });
});

describe("the game on the Log URL", () => {
  it("writes the epoch milliseconds beside the table and reads them back as the same number", () => {
    const ms = new Date("2026-11-21T03:00:00.123Z").getTime();
    const href = logGameHref(TABLES.T1, ms);
    expect(href).toBe(`/decks/${VIEWER_DECK_ID}?tab=games&table=table-1&game=${ms}`);
    const q = Object.fromEntries(new URL(href ?? "", "https://x.test").searchParams);
    expect(logPrefillGame(q)).toBe(ms);
  });

  it("writes no game when none is named", () => {
    expect(logGameHref(TABLES.T1)).not.toContain("game=");
  });

  it("reads only a plain whole number, on the Games tab, beside a table", () => {
    expect(logPrefillGame({ tab: "games", table: "t", game: "1763694000123" })).toBe(1763694000123);
    for (const bad of ["", "-1", "1.5", "1e3", " 5", "0x10", "99999999999999999", "2026-11-21T03:00:00Z"]) {
      expect(logPrefillGame({ tab: "games", table: "t", game: bad })).toBeNull();
    }
    expect(logPrefillGame({ tab: "games", table: "t", game: ["1", "2"] })).toBeNull();
    expect(logPrefillGame({ tab: "deck", table: "t", game: "1" })).toBeNull();
    expect(logPrefillGame({ tab: "games", game: "1" })).toBeNull();
  });
});
