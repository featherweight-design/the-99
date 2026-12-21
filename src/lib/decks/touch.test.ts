// The one statement that writes `decks.last_edited_at`.
//
// The action tests observe that *a* `decks` update happened; this one is about
// what that update says. A wrong column, a `now()` that predates the lock wait,
// or a future version reaching for the root `db` instead of the caller's
// transaction would all pass those tests and this is where they fail.
import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { PgDialect } from "drizzle-orm/pg-core";
import { deckProfiles, decks, guidedBuilds } from "../../db/schema";
import { UPGRADE_REAP_MS } from "../precons/upgrade/constants";
import { DeckBuildingError, touchDeck } from "./touch";

const dialect = new PgDialect();

describe("touchDeck", () => {
  // Rendered through Drizzle's own dialect rather than matched as a string on a
  // fake: the point is what Postgres receives. Every update is recorded by the
  // table it names, so the stamp and the analysis's `dirty` are read apart.
  const emitted = (pending: { id: string }[] = []) => {
    const writes: { table: unknown; values: Record<string, unknown>; where: unknown }[] = [];
    const reads: { table: unknown; where: unknown }[] = [];
    const tx = {
      select: () => ({
        from: (table: unknown) => ({
          where: (where: unknown) => ({
            limit: async () => {
              reads.push({ table, where });
              return pending;
            },
          }),
        }),
      }),
      update: (table: unknown) => ({
        set: (values: Record<string, unknown>) => ({
          where: async (where: unknown) => {
            writes.push({ table, values, where });
          },
        }),
      }),
    };
    const on = (table: unknown) => writes.find((w) => w.table === table) ?? null;
    return { tx, read: () => on(decks), profile: () => on(deckProfiles), writes, reads };
  };

  it("writes last_edited_at on decks, and no other column there", async () => {
    const { tx, read } = emitted();
    await touchDeck(tx as unknown as Parameters<typeof touchDeck>[0], "deck-1");
    const captured = read()!;
    expect(Object.keys(captured.values)).toEqual(["lastEditedAt"]);
  });

  // `now()` is the TRANSACTION's start, read before this statement waits for the
  // deck row's lock — so an edit queued behind another edit would stamp a time
  // from before the one it followed, and Home would order the newer of the two
  // second. This is the assertion that catches a revert to it.
  it("stamps with clock_timestamp(), not now()", async () => {
    const { tx, read } = emitted();
    await touchDeck(tx as unknown as Parameters<typeof touchDeck>[0], "deck-1");
    const rendered = dialect.sqlToQuery(
      read()!.values.lastEditedAt as Parameters<typeof dialect.sqlToQuery>[0],
    );
    expect(rendered.sql).toBe("clock_timestamp()");
    expect(rendered.sql).not.toContain("now()");
  });

  it("narrows to the one deck, by id, as a bound parameter", async () => {
    const { tx, read } = emitted();
    await touchDeck(tx as unknown as Parameters<typeof touchDeck>[0], "deck-42");
    const rendered = dialect.sqlToQuery(
      read()!.where as Parameters<typeof dialect.sqlToQuery>[0],
    );
    expect(rendered.sql).toContain('"decks"."id"');
    expect(rendered.params).toEqual(["deck-42"]);
  });

  // The contract that keeps the stamp and the change it describes in one
  // transaction. A helper that reached for the root `db` would commit
  // separately, and a deck could read as edited at an instant when nothing was
  // written.
  it("writes through the handle it is given", async () => {
    const { tx, read, profile } = emitted();
    await touchDeck(tx as unknown as Parameters<typeof touchDeck>[0], "deck-1");
    expect(read()).not.toBeNull();
    expect(profile()).not.toBeNull();
  });

  // THE ANALYSIS GOES STALE WITH THE EDIT (the lifecycle's `dirty`), in the same transaction, on
  // this one deck, and only where it is not already marked.
  it("marks this deck's stored analysis dirty, and nothing else about it", async () => {
    const { tx, profile, writes } = emitted();
    await touchDeck(tx as unknown as Parameters<typeof touchDeck>[0], "deck-7");
    expect(writes.map((w) => w.table)).toEqual([decks, deckProfiles]);
    const w = profile()!;
    expect(w.values).toEqual({ dirty: true });
    const rendered = dialect.sqlToQuery(w.where as Parameters<typeof dialect.sqlToQuery>[0]);
    expect(rendered.sql).toContain('"deck_profiles"."deck_id" = $1');
    expect(rendered.sql).toContain('"deck_profiles"."dirty" = $2');
    expect(rendered.params).toEqual(["deck-7", false]);
  });

  // No editing the deck while a drafted guided build runs: the guard reads before any write, so a throw leaves nothing written.
  it("refuses an edit while a drafted guided build is pending on the deck, before writing anything", async () => {
    const { tx, writes, reads } = emitted([{ id: "run" }]);
    await expect(touchDeck(tx as never, "deck-1")).rejects.toBeInstanceOf(DeckBuildingError);
    expect(writes).toEqual([]);
    expect(reads.map((r) => r.table)).toEqual([guidedBuilds]);
    const where = dialect.sqlToQuery(reads[0].where as never);
    expect(where.sql).toContain('"guided_builds"."status" = $');
    expect(where.sql).toContain('"guided_builds"."kind" = $');
    expect(where.sql).toContain('"guided_builds"."created_at" > $');
    expect(where.params.slice(0, 3)).toEqual(["deck-1", "pending", "draft"]);
    const cutoff = where.params[3] as string;
    expect(Date.now() - new Date(cutoff.endsWith("Z") ? cutoff : `${cutoff}Z`).getTime()).toBeGreaterThanOrEqual(UPGRADE_REAP_MS);
    expect(Date.now() - new Date(cutoff.endsWith("Z") ? cutoff : `${cutoff}Z`).getTime()).toBeLessThan(UPGRADE_REAP_MS + 60_000);
  });

  it("stamps as before when no drafted build is pending", async () => {
    const { tx, read, reads } = emitted([]);
    await touchDeck(tx as never, "deck-1");
    expect(reads).toHaveLength(1);
    expect(read()).not.toBeNull();
  });

  it("lets a pull from another deck through without asking", async () => {
    const { tx, read, reads } = emitted([{ id: "run" }]);
    await touchDeck(tx as never, "deck-1", { whileBuilding: "allow" });
    expect(reads).toEqual([]);
    expect(read()).not.toBeNull();
  });
});
