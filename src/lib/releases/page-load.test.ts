import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const m = vi.hoisted(() => ({
  loadSetGrid: vi.fn(), loadPreconList: vi.fn(), readOutWeeks: vi.fn(), readLatestOutOfArc: vi.fn(), loadReleaseColourFits: vi.fn(), loadSetDeckFits: vi.fn(),
}));
vi.mock("../sets/read", () => ({ loadSetGrid: m.loadSetGrid }));
vi.mock("../precons/list-read", () => ({ loadPreconList: m.loadPreconList }));
vi.mock("../public/lore", () => ({ readOutWeeks: m.readOutWeeks, readLatestOutOfArc: m.readLatestOutOfArc }));
vi.mock("../sets/deck-fits", () => ({ loadSetDeckFits: m.loadSetDeckFits }));
vi.mock("./fits", async (real) => ({ ...(await real<typeof import("./fits")>()), loadReleaseColourFits: m.loadReleaseColourFits }));

import { loadReleasePage } from "./page";
import { RELEASES } from "./records";
import type { SetPrinting } from "../sets/completion";

const NAU = RELEASES[0];
const text = (q: SQL) => new PgDialect().sqlToQuery(q).sql;
const printing = (id: string, oracle: string, cn = id): SetPrinting => ({
  scryfallId: id, oracleId: oracle, collectorNumber: cn, name: oracle, imageUriSmall: `${id}.jpg`, colorIdentity: [], rarity: "rare", booster: true, isVariant: false,
});
const grid = (code: string, printings: SetPrinting[]) => ({
  set: { code, name: code, iconSvgUri: null, setType: "expansion", digital: false, releasedAt: "2027-02-05", baseSetSize: printings.length },
  printings, holdings: code === "nau" ? [{ oracleId: "lotus", collectorNumber: "234", finish: "nonfoil" }] : [], picks: [],
  prices: [{ scryfallId: "n234", cents: 7000, foilCents: null, etchedCents: null, asOf: "2027-02-05T00:00:00Z" }], newestAsOf: "2027-02-05T00:00:00Z",
});
const legend = (id: string, oracle: string, typeLine: string, legal = true) => ({
  scryfall_id: id, oracle_id: oracle, name: oracle, commander_legal: legal, type_line: typeLine, oracle_text: "", mana_cost: "{U}", layout: "normal",
});
const q = {
  execute: vi.fn(async (query: SQL) => {
    const s = text(query);
    if (s.includes("from decks d left join cards c")) return { rows: [{ id: "d2", name: "Played", commander: "Tishana" }, { id: "d1", name: "Never", commander: null }] };
    if (s.includes("as h(set_code, num)")) return { rows: [
      { set_code: "nau", collector_number: "70", oracle_id: "salinae", name: "Salinae", image: "s.jpg", art: "s-a.jpg" },
      { set_code: "nau", collector_number: "234", oracle_id: "lotus", name: "Abyssal Lotus", image: "l.jpg", art: "l-a.jpg" },
      { set_code: "nau", collector_number: "121", oracle_id: "tecton", name: "Tecton", image: "t.jpg", art: null },
    ] };
    if (s.includes("like '%Legendary%'")) return { rows: [legend("n70", "salinae", "Legendary Creature — Whale God"), legend("n9", "banned", "Legendary Creature", false), legend("n10", "land", "Legendary Land")] };
    if (s.startsWith("select coalesce(pr.art_crop_uri, c.art_crop_uri) as art\n    from printings pr")) return { rows: [{ art: "citadel.jpg" }] };
    if (s.includes("'newcards'")) return { rows: [{ set_code: "nau", deck_id: "d2", deck_name: "Played", oracle_id: "salinae", rank: 1, name: "Salinae", identity: [], image: null, art: null, layout: null }] };
    return { rows: [] };
  }),
};

beforeEach(() => {
  m.loadSetGrid.mockImplementation(async (_u: string, code: string) =>
    code === "nau" ? grid("nau", [printing("n70", "salinae", "70"), printing("n234", "lotus", "234"), printing("n121", "tecton", "121")]) : grid("nac", [printing("c1", "deckonly")]));
  m.loadPreconList.mockResolvedValue({ rows: [
    { fileName: "A_NAC", setCode: "NAC", twinName: "A Premium" }, { fileName: "Old", setCode: "CMM", twinName: null },
  ] });
  m.readOutWeeks.mockResolvedValue(new Map());
  m.readLatestOutOfArc.mockResolvedValue(null);
  m.loadReleaseColourFits.mockResolvedValue([{ deckId: "d1", deckName: "Never", commander: "", cards: [{ oracleId: "lotus" }, { oracleId: "deckonly" }] }]);
  m.loadSetDeckFits.mockResolvedValue([{ id: "d2", name: "Played", fits: ["salinae", "tecton"], inDeck: [] }]);
});

describe("loadReleasePage", () => {
  it("on release day: colour fits in Last played order, new legends that can lead, the hero, the release's precons, your set", async () => {
    const v = await loadReleasePage("u1", NAU, new Date("2027-02-05T12:00:00Z"), "manapool", {} as NodeJS.ProcessEnv, q as never);
    if (!v) throw new Error("expected a page");
    expect(v.fit).toBe("colours");
    expect(m.loadSetDeckFits).not.toHaveBeenCalled();
    expect(v.decks.map((d) => [d.id, d.commander, d.cells.map((c) => c.oracleId), d.more])).toEqual([["d1", "Never", ["lotus", "deckonly"], 0]]);
    expect(v.commanders.map((c) => c.scryfallId)).toEqual(["n70"]);
    expect(v.hero?.map((h) => h.name)).toEqual(["Salinae", "Abyssal Lotus", "Tecton"]);
    expect(v.precons.map((p) => p.fileName)).toEqual(["A_NAC"]);
    expect(v.yourSet).toEqual({ owned: 1, of: 3 });
    expect(v.line).toBe("3 new cards, and some in the colours of one of your decks.");
    expect(v.oracleIds.sort()).toEqual(["deckonly", "lotus", "salinae", "tecton"]);
    expect(v.prices).toHaveLength(2);
    // Lore off: no arc, so the page keeps the Wizards row at its foot (B6).
    expect(v.story.arc).toBeNull();
    expect(m.readOutWeeks).not.toHaveBeenCalled();
    expect(m.readLatestOutOfArc).not.toHaveBeenCalled();
  });

  it("from day 14: EDHREC's picks, with the rest counted as the set page will show them", async () => {
    const v = await loadReleasePage("u1", NAU, new Date("2027-02-19T12:00:00Z"), "manapool", { LORE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv, q as never);
    expect(v?.fit).toBe("edhrec");
    expect(m.loadSetDeckFits).toHaveBeenCalledWith("u1", "nau", q);
    expect(v?.decks.map((d) => [d.id, d.cells.map((c) => c.oracleId), d.more])).toEqual([["d2", ["salinae"], 1]]);
    expect(m.readOutWeeks).toHaveBeenCalled();
    expect(m.readLatestOutOfArc).toHaveBeenCalledWith("into-nauctis", expect.any(Date));
    // Lore on, a Monday passed with nothing out: the arc leads from the next Monday, with the story art (B2, Q3).
    expect(v?.story.arc?.id).toBe("into-nauctis");
    expect(v?.story.lead).toEqual({ kind: "soon", startsOn: "Monday, Feb 22", art: "citadel.jpg" });
  });

  it("is null when the main set is not in the catalog yet, and has no fan when a hero printing is missing", async () => {
    m.loadSetGrid.mockResolvedValueOnce(null);
    expect(await loadReleasePage("u1", NAU, new Date("2027-02-05T12:00:00Z"), "manapool", {} as NodeJS.ProcessEnv, q as never)).toBeNull();
    const noHero = { ...q, execute: vi.fn(async (query: SQL) => (text(query).includes("as h(set_code, num)") ? { rows: [] } : q.execute(query))) };
    const v = await loadReleasePage("u1", NAU, new Date("2027-02-05T12:00:00Z"), "manapool", {} as NodeJS.ProcessEnv, noHero as never);
    expect(v?.hero).toBeNull();
  });
});
