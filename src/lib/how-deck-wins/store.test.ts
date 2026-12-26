import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ sent: [] as { sql: string; params: unknown[] }[], rows: [] as unknown[][][] }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(async (sql, params) => {
    m.sent.push({ sql, params });
    return { rows: m.rows.shift() ?? [] };
  }) };
});

import { db } from "../../db";
import { planWords, readCutsWords, readGuidedStart, saveWinNote } from "./store";

beforeEach(() => {
  m.sent.length = 0;
  m.rows.length = 0;
});

describe("saveWinNote", () => {
  it("saves the trimmed note on the reader's own deck, and a cleared one as empty rather than null", async () => {
    m.rows.push([["deck-1"]], [["deck-1"]]);
    expect(await saveWinNote("deck-1", "user-1", "  Big fliers. ")).toBe("saved");
    expect(m.sent[0].params).toEqual(["Big fliers.", "deck-1", "user-1"]);
    expect(m.sent[0].sql).toContain(`"decks"."user_id" = $3`);
    expect(await saveWinNote("deck-1", "user-1", "  ")).toBe("saved");
    expect(m.sent[1].params[0]).toBe("");
  });

  it("refuses a deck that is not the reader's, and writes nothing over the cap", async () => {
    expect(await saveWinNote("deck-1", "user-2", "Mine.")).toBe("refused");
    m.sent.length = 0;
    expect(await saveWinNote("deck-1", "user-1", "a".repeat(801))).toBe("tooLong");
    expect(m.sent).toEqual([]);
  });
});

describe("readGuidedStart", () => {
  it("reads the reader's newest finished build alone: its words, and the themes it was built around", async () => {
    m.rows.push([["Go wide.", JSON.stringify([{ label: "Tokens", key: "tokens" }, { label: "Elves", key: null }]), "Tokens", false]], [[null, null, "Landfall", false]], [], [["Go tall.", null, "Tokens", true]]);
    expect(await readGuidedStart("deck-1", "user-1")).toEqual({ guided: "Go wide.", themes: ["Tokens", "Elves"] });
    expect(m.sent[0].sql).toContain(`"guided_builds"."user_id" = $2 and "guided_builds"."status" = $3`);
    expect(m.sent[0].sql).toContain(`order by "guided_builds"."created_at" desc`);
    expect(m.sent[0].params.slice(0, 3)).toEqual(["deck-1", "user-1", "done"]);
    expect(await readGuidedStart("deck-1", "user-1")).toEqual({ guided: null, themes: ["Landfall"] });
    expect(await readGuidedStart("deck-1", "user-1")).toEqual({ guided: null, themes: [] });
    // Refunded: the deck was not built around it.
    expect(await readGuidedStart("deck-1", "user-1")).toEqual({ guided: "Go tall.", themes: [] });
  });
});

describe("planWords", () => {
  const plan = { name: "Named", pitch: "It loops.", wins: "It wins." };
  it("starts the answer with the strategy the build followed, then what was typed", () => {
    expect(planWords(plan, null)).toBe("Named: It loops. It wins.");
    expect(planWords(plan, " Go wide. ")).toBe("Named: It loops. It wins.\n\nGo wide.");
    expect(planWords(undefined, "Go wide.")).toBe("Go wide.");
  });
  it("keeps the player's words whole at the cap", () => {
    const typed = "a".repeat(775);
    expect(planWords(plan, typed)).toBe(`Named: It loops.\n\n${typed}`);
    expect(planWords(plan, "a".repeat(800))).toBe("a".repeat(800));
  });
});

describe("readCutsWords", () => {
  it("reads the note over the description, the description under a cleared note, and blank as null", async () => {
    m.rows.push([["Tagline", "Note", null]], [["Tagline", "", null]], [["  ", null, null]]);
    expect((await readCutsWords(db, "deck-1", "user-1")).intent).toBe("Note");
    expect((await readCutsWords(db, "deck-1", "user-1")).intent).toBe("Tagline");
    expect((await readCutsWords(db, "deck-1", "user-1")).intent).toBeNull();
  });
});
