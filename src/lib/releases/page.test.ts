import { describe, expect, it } from "vitest";

import { RELEASES } from "./records";
import { releaseCopy } from "../copy/release";
import { deckBoxes, edhrecFits, fitModeOn, friendRows, longDate, releaseCells, shortDate, stageLine, storyPieces } from "./page";
import { parsePreviewStage, previewAsOf } from "./preview";
import type { SetPrinting } from "../sets/completion";
import type { SetGrid } from "../sets/read";
import type { FriendSpare } from "../social/spares";
import { named } from "../person-name/mint";
import type { NewSetFitRow } from "../feed/new-set-fits";

const NAU = RELEASES[0];
const printing = (id: string, oracle: string, over: Partial<SetPrinting> = {}): SetPrinting => ({
  scryfallId: id, oracleId: oracle, collectorNumber: id.replace(/\D/g, "") || "1", name: oracle, imageUriSmall: `${id}.jpg`,
  colorIdentity: [], rarity: "rare", booster: true, isVariant: false, ...over,
});
const grid = (code: string, printings: SetPrinting[]): SetGrid => ({
  set: { code, name: code, iconSvgUri: null, setType: "expansion", digital: false, releasedAt: "2027-02-05", baseSetSize: null },
  printings, holdings: [], picks: [], prices: [], newestAsOf: null,
} as SetGrid);

describe("the release page's day (C13, R17)", () => {
  it("reads release day until edhrecOn, then EDHREC's picks", () => {
    expect(fitModeOn(NAU, new Date("2027-02-05T12:00:00Z"))).toBe("colours");
    expect(fitModeOn(NAU, new Date("2027-02-18T23:59:00Z"))).toBe("colours");
    expect(fitModeOn(NAU, new Date("2027-02-19T00:00:00Z"))).toBe("edhrec");
  });

  it("says out today, since yesterday, or the days", () => {
    expect(stageLine(NAU, new Date("2027-02-05T08:00:00Z"))).toBe(releaseCopy.stage.outToday);
    expect(stageLine(NAU, new Date("2027-02-06T08:00:00Z"))).toBe(releaseCopy.stage.outSince(1));
    expect(stageLine(NAU, new Date("2027-02-19T08:00:00Z"))).toBe("Out 14 days");
  });

  it("formats street dates as calendar days", () => {
    expect(longDate("2027-02-05")).toBe("Feb 5, 2027");
    expect(shortDate("2027-02-19")).toBe("Feb 19");
  });

  it("pins the preview's day: noon on the street date, or on edhrecOn for day 14; anything else is release day", () => {
    expect(previewAsOf(NAU, "day0").toISOString()).toBe("2027-02-05T12:00:00.000Z");
    expect(previewAsOf(NAU, "day14").toISOString()).toBe("2027-02-19T12:00:00.000Z");
    expect(fitModeOn(NAU, previewAsOf(NAU, "day14"))).toBe("edhrec");
    expect(parsePreviewStage("day14")).toBe("day14");
    expect(parsePreviewStage(["day14"])).toBe("day0");
    expect(parsePreviewStage("announced")).toBe("announced");
    expect(parsePreviewStage("nope")).toBe("day0");
    // A4: 18 days before the street date, at noon UTC.
    expect(previewAsOf(NAU, "announced").toISOString()).toBe("2027-01-18T12:00:00.000Z");
  });
});

describe("the release's cells", () => {
  const cells = releaseCells([
    grid("nau", [printing("n1", "o1", { isVariant: true }), printing("n2", "o1"), printing("n3", "o2")]),
    grid("nac", [printing("c1", "o1"), printing("c2", "o3")]),
  ]);

  it("looks a card up at the main set's main printing, a Commander-set card at its own", () => {
    expect(cells.byOracle.get("o1")?.scryfallId).toBe("n2");
    expect(cells.byOracle.get("o3")?.scryfallId).toBe("c2");
    expect(cells.codeOf.get("c1")).toBe("nac");
    expect(cells.all).toHaveLength(5);
  });

  it("draws six per deck in the given order, counts the main set's rest, and drops a deck with nothing to draw", () => {
    const many = releaseCells([grid("nau", Array.from({ length: 9 }, (_, i) => printing(`n${i}`, `o${i}`))), grid("nac", [printing("c1", "x1")])]);
    const fits = new Map([["d1", ["o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7", "x1"]], ["d2", ["missing"]], ["d3", ["o8"]]]);
    // The set page's ?deck= shows the main set's fits only (the Commander-set card x1 is not there).
    const linked = new Map([["d1", new Set(["o0", "o1", "o2", "o3", "o4", "o5", "o6", "o7"])], ["d3", new Set(["o8"])]]);
    const boxes = deckBoxes(
      [{ id: "d3", name: "Third", commander: "C3" }, { id: "d1", name: "First", commander: "C1" }, { id: "d2", name: "None", commander: "C2" }],
      fits, (id) => many.byOracle.get(id) ?? null, linked,
    );
    expect(boxes.map((b) => b.id)).toEqual(["d3", "d1"]);
    expect(boxes[1].cells).toHaveLength(6);
    // Eight main-set fits, six drawn: two more on the set page; the Commander-set card is not counted there.
    expect(boxes[1].more).toBe(2);
    // A phone draws three: five more of the main set's eight.
    expect(boxes[1].morePhone).toBe(5);
    expect(boxes[0].more).toBe(0);
    expect(boxes[0].morePhone).toBe(0);
  });

  it("counts what the linked page shows that the box does not, when that page reads a wider rule (day 14)", () => {
    const one = releaseCells([grid("nau", [printing("n1", "a"), printing("n2", "b")])]);
    const [box] = deckBoxes([{ id: "d1", name: "D", commander: "C" }], new Map([["d1", ["a"]]]), (id) => one.byOracle.get(id) ?? null,
      new Map([["d1", new Set(["a", "b", "z"])]]));
    expect(box.more).toBe(2);
  });
});

describe("day 14's picks (R4)", () => {
  const row = (deck: string, oracle: string, rank: number, name = oracle): NewSetFitRow => ({
    set_code: "nau", deck_id: deck, deck_name: deck, oracle_id: oracle, rank, name, identity: [], image: null, art: null, layout: null,
  });

  it("orders each deck's cards by EDHREC's rank, once each", () => {
    const fits = edhrecFits([row("d1", "b", 3), row("d1", "a", 1), row("d2", "c", 2), row("d1", "a", 1)]);
    expect(fits.get("d1")).toEqual(["a", "b"]);
    expect(fits.get("d2")).toEqual(["c"]);
  });
});

describe("friends with spares from the release (R8)", () => {
  const spare = (publicId: string, name: string, oracle: string, n: number): FriendSpare => ({
    oracleId: oracle, spare: n, friend: { publicId, displayName: named(name), commander: null, pods: [] },
  });

  it("sums each friend's spares, most first", () => {
    const rows = friendRows([spare("p1", "Peter", "a", 1), spare("p2", "Colin", "a", 2), spare("p2", "Colin", "b", 1)]);
    expect(rows.map((r) => [r.publicId, r.spares])).toEqual([["p2", 3], ["p1", 1]]);
  });
});

describe("the story (C16)", () => {
  it("lists the arc's out pieces by week with the next date, and nothing without an arc", () => {
    const out = new Map([["into-nauctis", new Map([[1, { slug: "the-tide" }], [2, { slug: null }]])]]);
    const story = storyPieces("into-nauctis", out, new Date("2027-02-16T12:00:00Z"));
    expect(story.pieces).toEqual([expect.objectContaining({ n: 1, href: "/lore/the-tide" })]);
    expect(story.pieces[0].of).toBeGreaterThan(1);
    expect(story.next).toMatch(/^Feb \d+$/);
    expect(storyPieces(null, out, new Date())).toEqual({ pieces: [], next: null });
    expect(storyPieces("into-nauctis", new Map(), new Date("2027-02-16T12:00:00Z"))).toEqual({ pieces: [], next: null });
  });
});
