import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: { transaction: vi.fn() } }));

import { deletePiece, matchStoryPost, savePiece, schedulePiece, unschedulePiece, type LoreWriteDeps } from "./lore-writes";

type Row = Record<string, unknown>;

/** A fake transaction: every select resolves to the next queued result; inserts and updates are recorded. */
function fakeTx(selects: Row[][]) {
  const writes: { op: string; values?: Row }[] = [];
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {};
    for (const k of ["from", "where", "limit", "for"]) c[k] = () => c;
    c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej);
    return c;
  };
  const tx = {
    select: () => chain(selects.shift() ?? []),
    insert: () => ({
      values: (values: Row) => {
        writes.push({ op: "insert", values });
        const done = Promise.resolve();
        return Object.assign(done, { returning: async () => [{ id: "new-id" }] });
      },
    }),
    update: () => ({
      set: (values: Row) => ({
        where: () => {
          writes.push({ op: "update", values });
          const done = Promise.resolve();
          return Object.assign(done, { returning: async () => [{ url: "u" }] });
        },
      }),
    }),
    delete: () => ({ where: async () => writes.push({ op: "delete" }) }),
  };
  const deps: LoreWriteDeps = {
    transaction: (async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)) as unknown as LoreWriteDeps["transaction"],
    now: () => new Date("2027-04-07T18:00:00Z"),
  };
  return { deps, writes };
}

const SRC = [{ title: "Story", by: "Wizards", url: "https://magic.wizards.com/en/news/magic-story/x", kind: "read" as const }];
const READY = {
  id: "p1", arcId: "back-to-strixhaven", week: 4, state: "draft", slug: null, scryfallId: "00000000-0000-0000-0000-000000000001",
  title: "Zimone is still asking", hook: "h", writer: "Robin Hale", body: "words", artNote: "", sources: SRC,
  publishAt: new Date("2027-04-19T13:00:00Z"),
};
const INPUT = { arcId: "back-to-strixhaven", week: 4, scryfallId: null, title: " Zimone ", hook: "", writer: "", body: "", artNote: "", sources: [] };

describe("lore writes", () => {
  it("creates a draft dated from its arc week, with an audit row", async () => {
    const { deps, writes } = fakeTx([]);
    expect(await savePiece("u_admin", null, INPUT, deps)).toEqual({ ok: true, id: "new-id" });
    expect(writes[0].values).toMatchObject({ title: "Zimone", week: 4, publishAt: new Date("2027-04-19T13:00:00Z") });
    expect(writes[1].values).toMatchObject({ kind: "lore_piece_saved", note: "new-id", newValue: "Zimone" });
  });

  it("refuses a card the catalog does not hold", async () => {
    const { deps, writes } = fakeTx([[]]);
    expect(await savePiece("u", null, { ...INPUT, scryfallId: "00000000-0000-0000-0000-000000000009" }, deps)).toEqual({ ok: false, error: "card" });
    expect(writes).toEqual([]);
  });

  it("keeps an out piece on its Monday", async () => {
    const out = { ...READY, state: "scheduled", week: 1, publishAt: new Date("2027-03-29T13:00:00Z") };
    const { deps } = fakeTx([[out]]);
    expect(await savePiece("u", "p1", { ...INPUT, week: 2 }, deps)).toEqual({ ok: false, error: "out" });
  });

  it("schedules only a ready draft, with a free slug", async () => {
    const { deps, writes } = fakeTx([[READY], [{ slug: "zimone-is-still-asking" }]]);
    expect(await schedulePiece("u", "p1", deps)).toEqual({ ok: true, id: "p1" });
    expect(writes[0].values).toMatchObject({ state: "scheduled", slug: "zimone-is-still-asking-2" });
    const notReady = fakeTx([[{ ...READY, sources: [] }]]);
    expect(await schedulePiece("u", "p1", notReady.deps)).toEqual({ ok: false, error: "ready" });
  });

  it("refuses to schedule a Monday already gone", async () => {
    const { deps } = fakeTx([[{ ...READY, publishAt: new Date("2027-04-05T13:00:00Z") }]]);
    expect(await schedulePiece("u", "p1", deps)).toEqual({ ok: false, error: "past" });
  });

  it("unschedules only before it goes out, and deletes only drafts", async () => {
    const due = fakeTx([[{ ...READY, state: "scheduled", publishAt: new Date("2027-04-05T13:00:00Z") }]]);
    expect(await unschedulePiece("u", "p1", due.deps)).toEqual({ ok: false, error: "out" });
    const ahead = fakeTx([[{ ...READY, state: "scheduled" }]]);
    expect(await unschedulePiece("u", "p1", ahead.deps)).toEqual({ ok: true, id: "p1" });
    const scheduled = fakeTx([[{ ...READY, state: "scheduled" }]]);
    expect(await deletePiece("u", "p1", scheduled.deps)).toEqual({ ok: false, error: "state" });
  });

  it("tells a week clash from a slug clash", async () => {
    const clash = (constraint: string) => {
      const { deps } = fakeTx([[READY], []]);
      const failing = { ...deps, transaction: (async () => { throw Object.assign(new Error("dup"), { code: "23505", constraint }); }) as unknown as LoreWriteDeps["transaction"] };
      return schedulePiece("u", "p1", failing);
    };
    expect(await clash("lore_pieces_arc_week_unique")).toEqual({ ok: false, error: "taken" });
    expect(await clash("lore_pieces_slug_idx")).toEqual({ ok: false, error: "failed" });
  });

  it("matches a story post to a known set, or to none", async () => {
    const unknown = fakeTx([[]]);
    expect(await matchStoryPost("u", "u", "zzz", unknown.deps)).toEqual({ ok: false, error: "set" });
    const none = fakeTx([]);
    expect(await matchStoryPost("u", "u", null, none.deps)).toEqual({ ok: true, id: "u" });
    expect(none.writes[0].values).toMatchObject({ match: "none", setCode: null });
    expect(none.writes[1].values).toMatchObject({ kind: "story_post_matched", newValue: "none" });
  });
});
