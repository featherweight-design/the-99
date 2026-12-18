import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { isThisWeek, loreIndexPage, loreOutWhere, type LoreOut, type PublicLorePiece } from "./lore";

const NOW = new Date("2027-04-08T15:00:00Z");
const piece = (over: Partial<PublicLorePiece> = {}): PublicLorePiece => ({
  slug: "killian", arcId: "back-to-strixhaven", week: 2, title: "Killian has a lesson plan", hook: "", writer: "Robin Hale",
  body: "One.", artNote: "", sources: [], publishAt: new Date("2027-04-05T13:00:00Z"), card: null, ...over,
});
const weeks = new Map<string, Map<number, LoreOut>>([
  ["into-nauctis", new Map([[1, { card: "A", art: null, slug: "n1" }]])],
  ["back-to-strixhaven", new Map([[1, { card: "Rootha", art: null, slug: "rootha" }], [2, { card: "Killian", art: null, slug: "killian" }]])],
]);

describe("the public lore reads", () => {
  it("shows only scheduled pieces with an address whose publish moment has passed", () => {
    const { sql, params } = new PgDialect().sqlToQuery(loreOutWhere(NOW) as SQL);
    expect(sql).toContain(`"lore_pieces"."state" = $1`);
    expect(sql).toContain(`"lore_pieces"."slug" is not null`);
    expect(sql).toContain(`"lore_pieces"."publish_at" <= $2`);
    expect(params[0]).toBe("scheduled");
  });

  it("calls a piece this week's for its first seven days", () => {
    const at = new Date("2027-04-05T13:00:00Z");
    expect(isThisWeek(at, new Date("2027-04-12T12:59:59Z"))).toBe(true);
    expect(isThisWeek(at, new Date("2027-04-12T13:00:00Z"))).toBe(false);
  });

  it("leads with the newest piece and its arc, then older arcs newest first", () => {
    const page = loreIndexPage(piece(), weeks, NOW);
    expect(page.latest).toMatchObject({ slug: "killian", thisWeek: true, piece: { title: "Killian has a lesson plan", thisWeek: true } });
    expect(page.arcs.map((a) => a.id)).toEqual(["back-to-strixhaven", "into-nauctis"]);
    expect(page.arcs[0].parts[0]).toMatchObject({ card: "Rootha", slug: "rootha" });
  });

  it("calls the newest piece the latest in an off week", () => {
    expect(loreIndexPage(piece(), weeks, new Date("2027-04-20T15:00:00Z")).latest?.thisWeek).toBe(false);
  });

  it("is empty before the first piece, and drops a piece whose arc is unknown", () => {
    expect(loreIndexPage(null, new Map(), NOW)).toEqual({ latest: null, arcs: [] });
    expect(loreIndexPage(piece({ arcId: "gone" }), weeks, NOW).latest).toBeNull();
  });
});
