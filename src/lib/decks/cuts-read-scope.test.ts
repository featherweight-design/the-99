import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { cutsFingerprint, okCutsRunWhere, reapableCutsRuns } from "./cuts-read";

describe("reaping Proposed cuts runs", () => {
  it("touches only the reader's own pending runs of this tool on this deck, past the cutoff", () => {
    const q = new PgDialect().sqlToQuery(reapableCutsRuns("deck-1", "user-1", new Date("2026-10-10T12:00:00Z"))!);
    expect(q.sql).toContain(`"deck_suggestion_runs"."user_id" = $3`);
    expect(q.params.slice(0, 4)).toEqual(["deck-1", "proposed_cuts", "user-1", "pending"]);
    expect(q.sql).toContain(`"deck_suggestion_runs"."created_at" <`);
  });
});

describe("the ok run the panel reads", () => {
  it("reads a run named by id only when it is the reader's own ok Proposed cuts run on this deck", () => {
    const q = new PgDialect().sqlToQuery(okCutsRunWhere("deck-1", "user-1", "run-9")!);
    expect(q.sql).toContain(`"deck_suggestion_runs"."deck_id" = $1`);
    expect(q.sql).toContain(`"deck_suggestion_runs"."user_id" = $3`);
    expect(q.sql).toContain(`"deck_suggestion_runs"."id" = $5`);
    expect(q.params).toEqual(["deck-1", "proposed_cuts", "user-1", "ok", "run-9"]);
  });

  it("reads the newest ok run when none is named", () => {
    const q = new PgDialect().sqlToQuery(okCutsRunWhere("deck-1", "user-1", null)!);
    expect(q.sql).not.toContain(`"deck_suggestion_runs"."id" =`);
    expect(q.params).toEqual(["deck-1", "proposed_cuts", "user-1", "ok"]);
  });
});

describe("the focus in the fingerprint", () => {
  const head = { deckId: "d", userId: "u", commanderOracleId: "c", partnerOracleId: null, declaredBracket: null, cards: [] } as unknown as Parameters<typeof cutsFingerprint>[0];
  const at = (focus: string | null) => cutsFingerprint(head, [], null, [], focus);

  it("moves when how the deck wins is written or rewritten, or a tagline becomes the note, and with none hashes as it did", () => {
    const won = (text: string, isNote = false) => cutsFingerprint(head, [], null, [], null, { wins: { note: null, text, parts: [] }, isNote });
    expect(won("Swing.", true)).not.toBe(won("Swing."));
    expect(won("Swing.")).not.toBe(at(null));
    expect(won("Swing.")).not.toBe(won("Drain."));
    expect(cutsFingerprint(head, [], null, [], null, { wins: null, isNote: false })).toBe(at(null));
  });

  it("moves when a focus is picked, and reads two picks alike whichever came first", () => {
    expect(at("tokens")).not.toBe(at(null));
    expect(at("tokens|mill")).not.toBe(at("tokens"));
    expect(at("tokens|mill")).toBe(at("mill|tokens"));
  });
});
