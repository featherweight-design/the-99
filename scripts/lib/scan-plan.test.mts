import { describe, expect, it } from "vitest";
import { DFC_LAYOUTS, NON_GAME_LAYOUTS, catalogShortfall, missingScanKeys, planScanKeys, planTokenScanKeys, scanEligibility, type PlanOracle, type PlanPrinting } from "./scan-plan";

const oracle = (n: number, layout = "normal", imageUri: string | null = `https://img/o${n}`): PlanOracle => ({ oracleId: `o${n}`, layout, imageUri });
const printing = (id: string, n: number, back: string | null = null, front: string | null = `https://img/${id}`): PlanPrinting =>
  ({ scryfallId: id, oracleId: `o${n}`, imageUri: front, backImageUri: back });

describe("planScanKeys", () => {
  it("plans a front row for a paper printing of a game card", () => {
    const keys = planScanKeys([oracle(1)], [printing("p1", 1)], new Set(["p1"]));
    expect(keys).toEqual([{ scryfallId: "p1", face: "front", oracleId: "o1", url: "https://img/p1" }]);
  });

  it("skips a printing that is not paper (or is oversized, or lacks a high-res scan: the CLI folds those into `paper`)", () => {
    expect(planScanKeys([oracle(1)], [printing("p1", 1)], new Set())).toEqual([]);
  });

  it("skips a printing with no image", () => {
    expect(planScanKeys([oracle(1)], [printing("p1", 1, null, null)], new Set(["p1"]))).toEqual([]);
  });

  it.each([...NON_GAME_LAYOUTS])("drops an oracle of layout %s and every printing of it", (layout) => {
    expect(planScanKeys([oracle(1, layout)], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });

  it("drops an oracle that has no image of its own", () => {
    expect(planScanKeys([oracle(1, "normal", null)], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });

  it("drops a printing whose oracle is not in the catalog", () => {
    expect(planScanKeys([], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });

  it.each([...DFC_LAYOUTS])("adds a back row for a %s printing that has a back image", (layout) => {
    const keys = planScanKeys([oracle(1, layout)], [printing("p1", 1, "https://img/p1b")], new Set(["p1"]));
    expect(keys.map((k) => k.face)).toEqual(["front", "back"]);
    expect(keys[1].url).toBe("https://img/p1b");
  });

  it("adds no back row for a double-faced printing without a back image", () => {
    expect(planScanKeys([oracle(1, "transform")], [printing("p1", 1)], new Set(["p1"])).map((k) => k.face)).toEqual(["front"]);
  });

  it("adds no back row for a single-faced layout even when a back image is stored", () => {
    expect(planScanKeys([oracle(1, "normal")], [printing("p1", 1, "https://img/p1b")], new Set(["p1"])).map((k) => k.face)).toEqual(["front"]);
  });
});

describe("missingScanKeys", () => {
  it("returns only the planned keys the index does not hold, per face", () => {
    const planned = planScanKeys([oracle(1, "transform")], [printing("p1", 1, "https://img/p1b")], new Set(["p1"]));
    expect(missingScanKeys(planned, new Set(["p1 front"])).map((k) => k.face)).toEqual(["back"]);
    expect(missingScanKeys(planned, new Set(["p1 front", "p1 back"]))).toEqual([]);
  });
});

describe("catalogShortfall", () => {
  const ids = (n: number) => new Set(Array.from({ length: n }, (_, i) => `p${i}`));
  const held = (n: number) => new Set(Array.from({ length: n }, (_, i) => `p${i} front`));

  it("accepts a catalog that holds every held row's printing", () => {
    expect(catalogShortfall(ids(200), held(200))).toBeNull();
  });

  it("accepts a handful of held rows whose printing is gone (under 1%)", () => {
    expect(catalogShortfall(ids(199), held(200))).toBeNull();
  });

  it("refuses a catalog lacking the printing of more than 1% of the held rows", () => {
    expect(catalogShortfall(ids(150), held(200))).toMatch(/partial or wrong/);
  });

  it("refuses an empty catalog against a held index", () => {
    expect(catalogShortfall(new Set(), held(200))).toMatch(/lacks the printing of 200/);
  });

  it("does not count planned-ness: held rows the plan skips still pass while their printings exist", () => {
    expect(catalogShortfall(ids(200), held(200))).toBeNull();
  });
});

describe("planTokenScanKeys", () => {
  const token = (n: number, layout = "token") => ({ oracleId: `o${n}`, layout });

  it("plans a front row for a paper printing of a token, keyed by the token oracle id", () => {
    expect(planTokenScanKeys([token(1)], [printing("p1", 1)], new Set(["p1"]))).toEqual([{ scryfallId: "p1", face: "front", oracleId: "o1", url: "https://img/p1" }]);
  });

  it("plans both faces of a double-faced token with a back image, and one face of a token that has none", () => {
    expect(planTokenScanKeys([token(1, "double_faced_token")], [printing("p1", 1, "https://img/p1b")], new Set(["p1"])).map((k) => k.face)).toEqual(["front", "back"]);
    expect(planTokenScanKeys([token(1, "token")], [printing("p1", 1, "https://img/p1b")], new Set(["p1"])).map((k) => k.face)).toEqual(["front"]);
  });

  it.each(["emblem", "art_series", "reversible_card", "normal"])("leaves a %s layout out", (layout) => {
    expect(planTokenScanKeys([token(1, layout)], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });

  it("skips a printing that is not paper, has no image, or whose token is unknown", () => {
    expect(planTokenScanKeys([token(1)], [printing("p1", 1)], new Set())).toEqual([]);
    expect(planTokenScanKeys([token(1)], [printing("p1", 1, null, null)], new Set(["p1"]))).toEqual([]);
    expect(planTokenScanKeys([], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });

  it("is the whole of what a card plan would not: a token oracle is dropped by planScanKeys", () => {
    expect(planScanKeys([oracle(1, "token")], [printing("p1", 1)], new Set(["p1"]))).toEqual([]);
  });
});

describe("scanEligibility", () => {
  const raw = (image_status: string, extra: object = {}) => ({ games: ["paper"], image_status, ...extra });

  it("takes a lowres image for a token and never for a card", () => {
    expect(scanEligibility(raw("lowres"))).toEqual({ card: false, token: true });
    expect(scanEligibility(raw("highres_scan"))).toEqual({ card: true, token: true });
  });

  it.each(["placeholder", "missing", undefined])("indexes neither with a %s image", (status) => {
    expect(scanEligibility(raw(status as string))).toEqual({ card: false, token: false });
  });

  it("indexes neither when the printing is digital-only or oversized", () => {
    expect(scanEligibility({ games: ["mtgo"], image_status: "lowres" })).toEqual({ card: false, token: false });
    expect(scanEligibility(raw("lowres", { oversized: true }))).toEqual({ card: false, token: false });
  });
});
