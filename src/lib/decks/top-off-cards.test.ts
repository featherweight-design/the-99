import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { maybeExtras, topOffRoleOf, topOffRoles, type TopOffCardRow } from "./top-off-cards";
import type { MaybeCard } from "./maybe-read";

const row = (oracleId: string, over: Partial<TopOffCardRow> = {}): TopOffCardRow => ({
  oracleId, typeLine: "Instant", oracleText: "Destroy target creature.", keywords: [], layout: "normal", colorIdentity: ["G"], commanderLegal: true, ...over,
});
const maybe = (oracleId: string, over: Partial<MaybeCard> = {}): MaybeCard => ({
  oracleId, name: `Card ${oracleId}`, manaCost: "{1}{G}", typeLine: "Instant", owned: true, imageUri: `art-${oracleId}`, ...over,
});

describe("topOffRoleOf", () => {
  it("reads the classifier's one role", () => {
    expect(topOffRoleOf(row("a"))).toBe("removal");
    expect(topOffRoleOf(row("b", { oracleText: "Draw two cards." }))).toBe("draw");
  });

  it("reads a modal card's front face only: a land back is not ramp", () => {
    const mdfc = row("c", {
      typeLine: "Instant // Land",
      oracleText: "Destroy target creature.\n//\nAs this land enters, you may pay 3 life. If you don't, it enters tapped. {T}: Add {B}.",
      layout: "modal_dfc",
    });
    expect(topOffRoleOf(mdfc)).toBe("removal");
  });

  it("is null for a failed read, so every row draws under Threats & synergy", () => {
    expect(topOffRoles(null)).toBeNull();
    expect(topOffRoles([row("a")])?.get("a")).toBe("removal");
  });
});

describe("maybeExtras", () => {
  const base = { poolIds: new Set<string>(["pooled"]), inDeckOracleIds: new Set<string>(["held"]), deckIdentity: ["G", "U"] };

  it("adds a legal, in-identity Maybeboard card the pool lacks, with no synergy figures and no price yet", () => {
    const [c, ...rest] = maybeExtras({ ...base, maybe: [maybe("m")], rows: [row("m")] });
    expect(rest).toHaveLength(0);
    expect(c).toMatchObject({ oracleId: "m", name: "Card m", synergyPts: null, inclusionPct: null, owned: true, price: null, availability: null, facet: "spell" });
  });

  it("leaves out a card in the pool, in the deck, not legal, outside the identity, or missing from the rows", () => {
    const out = maybeExtras({
      ...base,
      maybe: [maybe("pooled"), maybe("held"), maybe("banned", { notLegal: true }), maybe("preview"), maybe("red"), maybe("ghost")],
      // A previewed card carries no `notLegal` mark on the box but is not legal yet: the commit would refuse it.
      rows: [row("pooled"), row("held"), row("banned"), row("preview", { commanderLegal: false }), row("red", { colorIdentity: ["R"] })],
    });
    expect(out).toEqual([]);
  });

  it("adds nothing when the rows read failed", () => {
    expect(maybeExtras({ ...base, maybe: [maybe("m")], rows: null })).toEqual([]);
  });
});
