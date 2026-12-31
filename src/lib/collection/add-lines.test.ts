import { describe, expect, it } from "vitest";
import type { PrintingChoice } from "./catalog-read";
import {
  canSave, choosePrinting, defaultFinish, openLine, ownedNote, removeLine, setFinish, setQuantity, summarize,
  swapScannedCard, toPayload, addTokenLine, holdingKeyOf, lineFinishes, linePrice, listedPrintings, listTotal, tokenPayload, MAX_LINE_QUANTITY, type AddLineState,
} from "./add-lines";

const OID = "11111111-1111-4111-8111-111111111111";
const choice = (over: Partial<PrintingChoice> = {}): PrintingChoice => ({
  scryfallId: "s1", setCode: "c21", setName: "Commander 2021", collectorNumber: "263", releasedAt: null,
  imageUri: null, flavorName: null, finishes: ["nonfoil", "foil"], owned: {}, ...over,
});
const base = (choices: PrintingChoice[], id = "a") => ({ id, oracleId: OID, name: "Sol Ring", imageUri: null, choices });

describe("what the list is worth", () => {
  const priced = choice({ setIcon: "https://img/c21.svg", rarity: "uncommon", prices: { nonfoil: 150, foil: 900 } });
  const put = (lines: AddLineState[], p: PrintingChoice, id: string, oracleId = OID) =>
    choosePrinting(openLine(lines, { ...base([p], id), oracleId }), id, p).lines;

  it("prices a line in the finish it holds, and adds up every copy that has a price", () => {
    let lines = setQuantity(put([], priced, "a"), "a", 2);
    expect(linePrice(lines[0])).toBe(150);
    expect(listTotal(lines)).toBe(300);
    lines = put(lines, choice(), "b", "22222222-2222-4222-8222-222222222222");
    expect(listTotal(lines)).toBe(300);
    lines = setFinish(lines, "a", "foil").lines;
    expect(listTotal(lines)).toBe(1800);
  });

  it("names each card's newest line, and nothing while that line's printing is still being read", () => {
    const one = put([], priced, "a");
    expect(listedPrintings(one).get(OID)).toEqual({ label: "C21 263", setIcon: "https://img/c21.svg", rarity: "uncommon", cents: 150 });
    const two = put(one, choice({ scryfallId: "s2", setCode: "sld", collectorNumber: "1512" }), "b");
    expect(listedPrintings(two).get(OID)).toEqual({ label: "SLD 1512", setIcon: null, rarity: null, cents: null });
    expect(listedPrintings(openLine(one, base([priced], "c"))).has(OID)).toBe(false);
  });
});

describe("add lines", () => {
  it("defaults to nonfoil only when the printing has it, else its only finish", () => {
    expect(defaultFinish(choice())).toBe("nonfoil");
    expect(defaultFinish(choice({ finishes: ["foil"] }))).toBe("foil");
    expect(defaultFinish(choice({ finishes: ["etched"] }))).toBe("etched");
  });

  it("opens a line with no printing, which cannot be saved", () => {
    const lines = openLine([], base([choice()]));
    expect(lines[0].printing).toBeNull();
    expect(canSave(lines)).toBe(false);
    expect(toPayload(lines)).toEqual([]);
    expect(summarize(lines)).toEqual({ lines: 0, copies: 0, tokenLines: 0, tokens: 0 });
  });

  it("chooses a printing at ×1 in the default finish and sends no scryfall id", () => {
    const c = choice({ finishes: ["foil"] });
    const { lines, merged } = choosePrinting(openLine([], base([c])), "a", c);
    expect(merged).toBeNull();
    expect(lines[0]).toMatchObject({ finish: "foil", quantity: 1 });
    expect(canSave(lines)).toBe(true);
    expect(toPayload(lines)).toEqual([{ oracleId: OID, setCode: "c21", collectorNumber: "263", finish: "foil", quantity: 1 }]);
  });

  it("sends the lines oldest first, the order they were added in", () => {
    const line = (id: string, setCode: string): AddLineState => {
      const c = choice({ setCode, collectorNumber: id });
      return { id, oracleId: id.padEnd(36, "0"), name: id, imageUri: null, choices: [c], printing: c, finish: "nonfoil", quantity: 1 };
    };
    // The sheet holds the newest line first.
    const drawn = [line("3", "m21"), line("2", "lea"), line("1", "c21")];
    expect(toPayload(drawn).map((l) => l.setCode)).toEqual(["c21", "lea", "m21"]);
    expect(drawn.map((l) => l.id)).toEqual(["3", "2", "1"]);
  });

  it("combines an exact duplicate into the existing line, which moves to the top", () => {
    const c = choice();
    let lines = choosePrinting(openLine([], base([c], "a")), "a", c).lines;
    lines = setQuantity(lines, "a", 2);
    const other = choice({ setCode: "sld", collectorNumber: "1512" });
    lines = choosePrinting(openLine(lines, base([c, other], "b")), "b", other).lines;
    expect(lines.map((l) => l.id)).toEqual(["b", "a"]);
    const r = choosePrinting(openLine(lines, base([c, other], "c")), "c", c);
    expect(r.merged?.id).toBe("a");
    expect(r.lines.map((l) => [l.id, l.quantity])).toEqual([["a", 3], ["b", 1]]);
  });

  it("never merges a different printing or a different finish", () => {
    const c = choice();
    const other = choice({ setCode: "sld", collectorNumber: "1512" });
    let lines = setFinish(choosePrinting(openLine([], base([c, other], "a")), "a", c).lines, "a", "foil").lines;
    lines = choosePrinting(openLine(lines, base([c, other], "b")), "b", c).lines; // nonfoil beside a foil one
    expect(lines).toHaveLength(2);
    lines = choosePrinting(openLine(lines, base([c, other], "d")), "d", other).lines; // another printing
    expect(lines).toHaveLength(3);
  });

  it("folds when a finish change lands on a holding that is already listed", () => {
    const c = choice();
    let lines = choosePrinting(openLine([], base([c], "a")), "a", c).lines;
    lines = setFinish(lines, "a", "foil").lines;
    lines = choosePrinting(openLine(lines, base([c], "b")), "b", c).lines;
    const r = setFinish(lines, "b", "foil");
    expect(r.merged?.id).toBe("a");
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].quantity).toBe(2);
  });

  it("refuses a finish the printing does not have", () => {
    const c = choice({ finishes: ["nonfoil"] });
    const lines = choosePrinting(openLine([], base([c])), "a", c).lines;
    expect(setFinish(lines, "a", "foil").lines[0].finish).toBe("nonfoil");
  });

  it("holds the count between 1 and the server's bound", () => {
    const c = choice();
    const lines = choosePrinting(openLine([], base([c])), "a", c).lines;
    expect(setQuantity(lines, "a", 0)[0].quantity).toBe(1);
    expect(setQuantity(lines, "a", 10 ** 6)[0].quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("notes what the player holds: the holding, other printings, or nothing", () => {
    const held = choice({ owned: { nonfoil: 5 } });
    const elsewhere = choice({ setCode: "sld", collectorNumber: "9" });
    const line = (p: PrintingChoice, choices: PrintingChoice[]): AddLineState =>
      ({ ...base(choices), printing: p, finish: "nonfoil", quantity: 2 });
    expect(ownedNote(line(held, [held]))).toEqual({ kind: "holding", have: 5, after: 7 });
    expect(ownedNote(line(elsewhere, [held, elsewhere]))).toEqual({ kind: "elsewhere", have: 5 });
    expect(ownedNote(line(elsewhere, [elsewhere]))).toEqual({ kind: "new" });
    expect(ownedNote({ ...line(held, [held]), printing: null })).toBeNull();
  });

  it("removes a line, and an empty list cannot be saved", () => {
    const c = choice();
    const lines = choosePrinting(openLine([], base([c])), "a", c).lines;
    expect(canSave(removeLine(lines, "a"))).toBe(false);
  });

  describe("swapping a scanned line's card", () => {
    const OTHER = "22222222-2222-4222-8222-222222222222";
    const scan = {
      photo: "data:image/png;base64,x",
      guesses: [
        { oracleId: OID, name: "Sol Ring", imageUri: null },
        { oracleId: OTHER, name: "Mind Stone", imageUri: "m.jpg" },
      ],
    };
    const scanned = (q = 2) => setQuantity(choosePrinting([{ ...openLine([], base([choice()]))[0], scan }], "a", choice()).lines, "a", q);

    it("takes the other card at its first printing, keeping the count, the scan and the guesses' order", () => {
      const first = choice({ setCode: "wwk", collectorNumber: "133", finishes: ["foil"] });
      const { lines, merged } = swapScannedCard(scanned(), "a", OTHER, [first, choice({ setCode: "c13" })]);
      expect(merged).toBeNull();
      expect(lines[0]).toMatchObject({ oracleId: OTHER, name: "Mind Stone", imageUri: "m.jpg", printing: first, finish: "foil", quantity: 2 });
      expect(lines[0].scan?.photo).toBe(scan.photo);
      expect(lines[0].scan?.guesses.map((g) => g.oracleId)).toEqual([OID, OTHER]);
    });

    it("takes the printing the scan matched for the other card, not its first", () => {
      const first = choice({ scryfallId: "p1", setCode: "c13" });
      const seen = choice({ scryfallId: "p2", setCode: "wwk", finishes: ["foil"] });
      const scored = { ...scan, guesses: [scan.guesses[0], { ...scan.guesses[1], printings: [{ scryfallId: "p2", score: 0.9 }, { scryfallId: "p1", score: 0.5 }] }] };
      const lines = setQuantity(choosePrinting([{ ...openLine([], base([choice()]))[0], scan: scored }], "a", choice()).lines, "a", 2);
      expect(swapScannedCard(lines, "a", OTHER, [first, seen]).lines[0]).toMatchObject({ oracleId: OTHER, printing: seen, finish: "foil", quantity: 2 });
    });

    it("folds into a line that already holds the card it becomes", () => {
      const c = choice({ setCode: "wwk", collectorNumber: "133" });
      const twin: AddLineState = { id: "b", oracleId: OTHER, name: "Mind Stone", imageUri: null, choices: [c], printing: c, finish: "nonfoil", quantity: 1 };
      const { lines, merged } = swapScannedCard([...scanned(), twin], "a", OTHER, [c]);
      expect(merged?.id).toBe("b");
      expect(lines).toHaveLength(1);
      expect(lines[0].quantity).toBe(3);
    });

    it("keeps no scan on a line a search pick folds into, whichever came first", () => {
      const scanFirst = scanned(1);
      const searched = choosePrinting([{ ...openLine([], base([choice()]))[0], id: "b" }, ...scanFirst], "b", choice());
      expect(searched.merged?.id).toBe("a");
      expect(searched.lines).toHaveLength(1);
      expect(searched.lines[0].quantity).toBe(2);
      expect(searched.lines[0].scan).toBeUndefined();
    });

    it("leaves a search pick, an unnamed card and an empty printing list alone", () => {
      const pick = choosePrinting(openLine([], base([choice()])), "a", choice()).lines;
      expect(swapScannedCard(pick, "a", OTHER, [choice()]).lines).toBe(pick);
      const s = scanned();
      expect(swapScannedCard(s, "a", "33333333-3333-4333-8333-333333333333", [choice()]).lines).toBe(s);
      expect(swapScannedCard(s, "a", OTHER, []).lines).toBe(s);
    });
  });
});

describe("splitting a line's finish (scan finish F3)", () => {
  const c = choice();
  const scan = { photo: "data:x", guesses: [] };
  const three = () => {
    const first = choosePrinting(openLine([], { ...base([c], "a"), scan }), "a", c).lines;
    const other = choice({ setCode: "sld", collectorNumber: "1512", finishes: ["nonfoil"] });
    const lines = choosePrinting(openLine(first, base([c, other], "z")), "z", other).lines;
    return setQuantity(lines, "a", 3);
  };

  it("moves N of M onto a foil line directly under its source, keeping the source's scan", () => {
    const r = setFinish(three(), "a", "foil", undefined, 2);
    expect(r.merged).toBeNull();
    expect(r.lines.map((l) => [l.id, l.finish, l.quantity])).toEqual([["z", "nonfoil", 1], ["a", "nonfoil", 1], ["a~foil", "foil", 2]]);
    expect(r.lines[1].scan).toBe(scan);
    expect(r.lines[2].scan).toBeUndefined();
    expect(toPayload(r.lines).reduce((n, l) => n + l.quantity, 0)).toBe(4);
  });

  it("joins a foil twin where it already sits, without moving it", () => {
    const split = setFinish(three(), "a", "foil", undefined, 1).lines;
    const again = setFinish(split, "a", "foil", undefined, 1);
    expect(again.merged?.id).toBe("a~foil");
    expect(again.lines.map((l) => [l.id, l.quantity])).toEqual([["z", 1], ["a", 1], ["a~foil", 2]]);
  });

  it("changes the whole line when the count is all of them or absent, folding as shipped", () => {
    const lines = setFinish(three(), "a", "foil", undefined, 1).lines;
    const all = setFinish(setQuantity(lines, "a", 2), "a", "foil", undefined, 2);
    expect(all.merged?.id).toBe("a~foil");
    expect(all.lines.map((l) => [l.id, l.finish, l.quantity])).toEqual([["a~foil", "foil", 3], ["z", "nonfoil", 1]]);
    const none = setFinish(three(), "a", "foil");
    expect(none.lines.find((l) => l.id === "a")).toMatchObject({ finish: "foil", quantity: 3 });
  });

  it("never splits to a finish the printing lacks or to the finish it already has", () => {
    const lines = three();
    expect(setFinish(lines, "z", "foil", undefined, 1).lines).toEqual(lines);
    expect(setFinish(lines, "a", "nonfoil", undefined, 1).lines).toEqual(lines);
  });

  it("moves only what a full twin has room for, so the cap drops no copy", () => {
    const split = setFinish(three(), "a", "foil", undefined, 1).lines;
    const full = setQuantity(setQuantity(split, "a~foil", 9), "a", 5, 9);
    const r = setFinish(full, "a", "foil", 10, 3);
    expect(r.lines.find((l) => l.id === "a~foil")?.quantity).toBe(10);
    expect(r.lines.find((l) => l.id === "a")?.quantity).toBe(4);
    expect(setFinish(r.lines, "a", "foil", 10, 2)).toEqual({ lines: r.lines, merged: null });
  });

  it("keeps a line's finish when a re-chosen printing has it, else falls back", () => {
    const foilLine = setFinish(three(), "a", "foil").lines;
    const withFoil = choice({ setCode: "m21", collectorNumber: "5" });
    const noFoil = choice({ setCode: "m20", collectorNumber: "6", finishes: ["nonfoil"] });
    const lines = foilLine.map((l) => (l.id === "a" ? { ...l, choices: [c, withFoil, noFoil] } : l));
    expect(choosePrinting(lines, "a", withFoil).lines.find((l) => l.id === "a")?.finish).toBe("foil");
    expect(choosePrinting(lines, "a", noFoil).lines.find((l) => l.id === "a")?.finish).toBe("nonfoil");
    // Edit mode passes keepFinish false and takes the printing's default finish.
    expect(choosePrinting(lines, "a", withFoil, undefined, false).lines.find((l) => l.id === "a")?.finish).toBe("nonfoil");
  });
  it("keeps split ids unique and never splits onto nonfoil", () => {
    const split = setFinish(three(), "a", "foil", undefined, 1).lines;
    // A re-chosen printing leaves the earlier split line holding another holding under the id a new split would take.
    const other = choice({ setCode: "m21", collectorNumber: "5" });
    const moved = split.map((l) => (l.id === "a~foil" ? { ...l, printing: other } : l));
    const again = setFinish(moved, "a", "foil", undefined, 1).lines;
    expect(new Set(again.map((l) => l.id)).size).toBe(again.length);
    // A count under the line's copies on a switch to nonfoil is not a split: the whole line takes it and folds.
    const back = setFinish(setQuantity(split, "a~foil", 3), "a~foil", "nonfoil", undefined, 1);
    expect(back.lines.map((l) => [l.id, l.finish, l.quantity])).toEqual([["a", "nonfoil", 5], ["z", "nonfoil", 1]]);
  });
});

describe("token lines (task 8.12, 7a-2)", () => {
  const TOK = "99999999-9999-4999-8999-999999999999";
  const tok = (id = "t1", owned = 0) => ({ id, tokenOracleId: TOK, name: "Treasure", imageUri: null, owned });

  it("opens a count-only line that saves without a printing and stays out of the card payload", () => {
    const { lines, merged } = addTokenLine([], tok());
    expect(merged).toBeNull();
    expect(lines[0]).toMatchObject({ kind: "token", printing: null, quantity: 1, oracleId: TOK });
    expect(canSave(lines)).toBe(true);
    expect(toPayload(lines)).toEqual([]);
    expect(tokenPayload(lines)).toEqual([{ tokenOracleId: TOK, quantity: 1 }]);
  });

  it("keys a count-only token line by token, and a token line that holds a printing by that printing", () => {
    const line = addTokenLine([], tok()).lines[0];
    // Its finish is part of the key: a token's foil copies are a line of their own (token foil Q2).
    expect(holdingKeyOf(line)).toBe(`token|${TOK}|nonfoil`);
    expect(holdingKeyOf({ ...line, finish: "foil" })).toBe(`token|${TOK}|foil`);
    const a = { ...line, printing: choice({ setCode: "tc21", collectorNumber: "1" }) };
    const b = { ...line, printing: choice({ setCode: "tc21", collectorNumber: "2" }) };
    expect(holdingKeyOf(a)).not.toBe(holdingKeyOf(b));
    expect(holdingKeyOf(a)).toContain("tc21|1");
  });

  it("merges a repeat tap into the twin, moves it to the top and caps it", () => {
    const first = addTokenLine(openLine([], base([choice()])), tok()).lines;
    const again = addTokenLine(first, tok("t2"));
    expect(again.merged?.quantity).toBe(2);
    expect(again.lines).toHaveLength(2);
    expect(again.lines[0].id).toBe("t1");
    const full = addTokenLine([{ ...first[0], quantity: MAX_LINE_QUANTITY }], tok("t3"));
    expect(full.lines[0].quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("counts cards and tokens apart, and a card line still waits on its printing", () => {
    const withCard = choosePrinting(openLine([], base([choice()])), "a", choice(), MAX_LINE_QUANTITY).lines;
    const mixed = addTokenLine(withCard, tok()).lines;
    expect(summarize(mixed)).toEqual({ lines: 1, copies: 1, tokenLines: 1, tokens: 1 });
    expect(toPayload(mixed)).toHaveLength(1);
    const pending = addTokenLine(openLine([], base([choice()])), tok()).lines;
    expect(canSave(pending)).toBe(false);
  });

  it("notes a held token as holding, and an unheld one as new", () => {
    const held = addTokenLine([], tok("t1", 3)).lines[0];
    expect(ownedNote(held)).toMatchObject({ kind: "holding" });
    expect(ownedNote(addTokenLine([], tok("t2", 0)).lines[0])).toMatchObject({ kind: "new" });
  });

  it("takes Foil with no printing: the whole line on one copy, a split on a count under its copies", () => {
    const one = addTokenLine([], tok()).lines;
    expect(setFinish(one, "t1", "foil").lines[0]).toMatchObject({ finish: "foil", quantity: 1 });
    expect(setFinish(one, "t1", "etched").lines[0].finish).toBe("nonfoil");
    const three = setQuantity(one, "t1", 3);
    const split = setFinish(three, "t1", "foil", undefined, 2).lines;
    expect(split.map((l) => [l.id, l.finish, l.quantity])).toEqual([["t1", "nonfoil", 1], ["t1~foil", "foil", 2]]);
    expect(summarize(split)).toEqual({ lines: 0, copies: 0, tokenLines: 2, tokens: 3 });
    // The token's holdings are said once, on its first line, with what both lines add.
    const held = split.map((l) => ({ ...l, tokenOwned: 4 }));
    expect(ownedNote(held[0], held)).toEqual({ kind: "holding", have: 4, after: 7 });
    expect(ownedNote(held[1], held)).toBeNull();
  });

  it("keeps the note on a token whose only line is foil", () => {
    const foil = setFinish(addTokenLine([], tok("t1", 2)).lines, "t1", "foil").lines;
    expect(ownedNote(foil[0], foil)).toEqual({ kind: "holding", have: 2, after: 3 });
  });

  it("caps a token's finish lines together, as its one payload entry is capped", () => {
    const split = setFinish(setQuantity(addTokenLine([], tok()).lines, "t1", 3), "t1", "foil", undefined, 1).lines;
    const raised = setQuantity(split, "t1", 10 ** 6);
    expect(raised.find((l) => l.id === "t1")?.quantity).toBe(MAX_LINE_QUANTITY - 1);
    expect(tokenPayload(raised)[0].quantity).toBe(MAX_LINE_QUANTITY);
    const tapped = addTokenLine(raised, tok("t2"));
    expect(tokenPayload(tapped.lines)[0].quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("adds no nonfoil line when the token's foil line already fills the cap", () => {
    const allFoil = setQuantity(setFinish(addTokenLine([], tok()).lines, "t1", "foil").lines, "t1", MAX_LINE_QUANTITY);
    const tapped = addTokenLine(allFoil, tok("t2"));
    expect(tapped.lines).toHaveLength(1);
    expect(tapped.merged?.id).toBe("t1");
    expect(tokenPayload(tapped.lines)[0].quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("offers no finish on a token line that waits on a printing (Edit copies' Add another printing)", () => {
    const waiting = { ...addTokenLine([], tok()).lines[0], tokenOwned: undefined };
    expect(lineFinishes(waiting)).toEqual([]);
    expect(lineFinishes(addTokenLine([], tok()).lines[0])).toEqual(["nonfoil", "foil"]);
  });

  it("sends a token's foil line as foil copies of its one token entry", () => {
    const split = setFinish(setQuantity(addTokenLine([], tok()).lines, "t1", 3), "t1", "foil", undefined, 2).lines;
    expect(tokenPayload(split)).toEqual([{ tokenOracleId: TOK, quantity: 3, foil: 2 }]);
    const allFoil = setFinish(addTokenLine([], tok()).lines, "t1", "foil").lines;
    expect(tokenPayload(allFoil)).toEqual([{ tokenOracleId: TOK, quantity: 1, foil: 1 }]);
  });

  it("saves a scanned token as the printing the scan matched, foil copies included", () => {
    const scanned = addTokenLine([], { ...tok(), tokenPrintingId: "p3" }).lines;
    expect(tokenPayload(scanned)).toEqual([{ tokenOracleId: TOK, quantity: 1, printings: [{ tokenPrintingId: "p3", quantity: 1 }] }]);
    const split = setFinish(setQuantity(scanned, "t1", 3), "t1", "foil", undefined, 2).lines;
    expect(tokenPayload(split)).toEqual([{
      tokenOracleId: TOK, quantity: 3,
      printings: [{ tokenPrintingId: "p3", quantity: 1 }, { tokenPrintingId: "p3", finish: "foil", quantity: 2 }],
    }]);
  });

  it("keeps two printings of one token on two lines, and folds a second scan of one printing", () => {
    const a = addTokenLine([], { ...tok("t1"), tokenPrintingId: "p3" }).lines;
    const b = addTokenLine(a, { ...tok("t2"), tokenPrintingId: "p4" });
    expect(b.merged).toBeNull();
    const again = addTokenLine(b.lines, { ...tok("t3"), tokenPrintingId: "p3" });
    expect(again.merged).toMatchObject({ id: "t1", quantity: 2 });
    // A search pick names no printing, so it is a line of its own.
    const all = addTokenLine(again.lines, tok("t4")).lines;
    expect(all).toHaveLength(3);
    expect(new Set(all.map(holdingKeyOf)).size).toBe(3);
    const [entry] = tokenPayload(all);
    expect(entry.quantity).toBe(4);
    expect(entry.printings).toHaveLength(2);
  });

  it("adds a foil-only scanned printing in foil, and offers only the finishes the printing has", () => {
    const foilOnly = { ...tok(), tokenPrintingId: "p3", tokenFinishes: ["foil"] };
    const once = addTokenLine([], foilOnly).lines;
    expect(once[0].finish).toBe("foil");
    expect(lineFinishes(once[0])).toEqual(["foil"]);
    const twice = addTokenLine(once, { ...foilOnly, id: "t2" });
    expect(twice.merged?.quantity).toBe(2);
    expect(tokenPayload(twice.lines)[0].printings).toEqual([{ tokenPrintingId: "p3", finish: "foil", quantity: 2 }]);
    const plain = addTokenLine([], { ...tok(), tokenPrintingId: "p3", tokenFinishes: ["nonfoil"] }).lines;
    expect(setFinish(plain, "t1", "foil").lines[0].finish).toBe("nonfoil");
  });

  it("sends one entry for two lines that became the same holding (an Undo)", () => {
    const foil = setFinish(addTokenLine([], { ...tok(), tokenPrintingId: "p3" }).lines, "t1", "foil").lines[0];
    expect(tokenPayload([foil, { ...foil, id: "t2" }])).toEqual([
      { tokenOracleId: TOK, quantity: 2, printings: [{ tokenPrintingId: "p3", finish: "foil", quantity: 2 }] },
    ]);
  });

  it("puts a repeat tap on the token's nonfoil line, not its foil one, and folds a line turned back to nonfoil", () => {
    const foil = setFinish(addTokenLine([], tok()).lines, "t1", "foil").lines;
    const again = addTokenLine(foil, tok("t2"));
    expect(again.merged).toBeNull();
    expect(again.lines.map((l) => [l.id, l.finish, l.quantity])).toEqual([["t2", "nonfoil", 1], ["t1", "foil", 1]]);
    const back = setFinish(again.lines, "t1", "nonfoil");
    expect(back.merged?.quantity).toBe(2);
    expect(back.lines).toHaveLength(1);
  });
});
