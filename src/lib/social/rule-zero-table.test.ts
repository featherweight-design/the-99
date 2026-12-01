// The table is read only through the viewer's grant: their own seat, the table open on the database's clock, and
// their circle (`inTableCircle`), in one statement. Only the emitted SQL shows that; `probe:rule-zero` proves the answers.
import { describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { PgDialect } from "drizzle-orm/pg-core";
import { ON_THE_SPOT_MAX, closedHow, grantNamesSeen, loadTable, ownDecksQuery, readOnTheSpot, seatChangedAt, seatOpening, seatTargetQuery, seatsQuery, tableGrantQuery } from "./rule-zero-table";

const VIEWER = "user_viewer";
const TABLE = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const flat = (s: string) => s.replace(/\s+/g, " ");
/** `inTableCircle` asked of a bound user id (the viewer), over the unaliased table. */
const VIEWER_CIRCLE = '(case when "rule_zero_tables".pod_id is null then ($';

describe("seatsQuery", () => {
  const ruled = seatsQuery(VIEWER, TABLE, db, ["user_friend"]).toSQL();

  it("draws a ruled friend's seated deck only while their rules let friends see it, never filtering the viewer's own", () => {
    expect(ruled.sql).toContain('("decks"."user_id" = $');
    expect(ruled.sql).toContain('"decks"."user_id" not in ($');
    expect(ruled.sql).toContain('not "decks"."hidden_from_friends" and coalesce("user_prefs"."friends_see_decks", true)');
    expect(ruled.params).toContain("user_friend");
  });

  it("draws a seat only while its player is in the table's circle", () => {
    expect(flat(ruled.sql)).toContain('circle_member.user_id = "rule_zero_seats"."user_id") end)');
    expect(ruled.sql).not.toContain(`inner join "pod_members"`);
  });

  it("joins the seat player's prefs ahead of the deck join that reads them", () => {
    const prefs = ruled.sql.indexOf('left join "user_prefs" on "user_prefs"."user_id" = "rule_zero_seats"."user_id"');
    expect(prefs).toBeGreaterThan(-1);
    expect(prefs).toBeLessThan(ruled.sql.indexOf('left join "decks"'));
  });

  it("at a pod-less table draws a seat's deck only for the viewer or a friend (F1)", () => {
    expect(ruled.sql).toContain(`("rule_zero_tables"."pod_id" is not null or "rule_zero_seats"."user_id" = $`);
    expect(ruled.sql).toContain(`or "viewer_friend"."friend_user_id" is not null)`);
    expect(ruled.sql.indexOf('"viewer_friend" on')).toBeLessThan(ruled.sql.indexOf('left join "decks"'));
  });

  it("with no owner's switch on, draws every seated deck as shipped", () => {
    expect(seatsQuery(VIEWER, TABLE, db).toSQL().sql).not.toContain("hidden_from_friends");
  });
});

describe("tableGrantQuery", () => {
  const q = tableGrantQuery(VIEWER, TABLE).toSQL();

  it("joins the viewer's own seat and asks the viewer's circle of the table", () => {
    expect(q.sql).toContain(`inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $1)`);
    expect(flat(q.sql)).toContain(VIEWER_CIRCLE);
    expect(q.sql).not.toContain("viewer_in");
  });

  it("joins the pod left, so a pod-less table still opens", () => {
    expect(q.sql).toContain(`left join "pods" on "pods"."id" = "rule_zero_tables"."pod_id"`);
    expect(q.sql).not.toContain(`inner join "pods"`);
  });

  it("decides open by the database's clock, qualified to the table", () => {
    expect(flat(q.sql)).toMatch(/where \("rule_zero_tables"\."id" = \$4 and \("rule_zero_tables"\."closed_at" is null and "rule_zero_tables"\."expires_at" > now\(\)\) and \(case when .* end\)\)$/);
    expect(q.params).toEqual([VIEWER, VIEWER, VIEWER, TABLE, VIEWER, VIEWER, VIEWER]);
  });

  it("returns the table's name and times, never a seat's account or deck", () => {
    const projection = q.sql.slice(0, q.sql.indexOf(" from "));
    // The pod's owner and the setter are compared on the server and never sent: `TableView` carries booleans and a name.
    expect(projection).not.toMatch(/deck_id|"user_id"/);
  });
});

describe("tableGrantQuery, closed", () => {
  const q = tableGrantQuery(VIEWER, TABLE, db, true).toSQL();

  it("asks the same grant of a table whose night has ended, on the database's clock", () => {
    expect(q.sql).toContain(`inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $1)`);
    expect(flat(q.sql)).toContain(VIEWER_CIRCLE);
    // The grant stops at the table's end: a table past its keep window still answers, as C2 (`pastKept`); only deletion ends it.
    expect(flat(q.sql)).toMatch(/where \("rule_zero_tables"\."id" = \$4 and \("rule_zero_tables"\."closed_at" is not null or "rule_zero_tables"\."expires_at" <= now\(\)\) and \(case when .* end\)\)$/);
    expect(q.sql).not.toMatch(/where .*interval '7 days'/);
  });

  it("names who closed it and when, and whether the log is still open, never a closer's account", () => {
    const projection = q.sql.slice(0, q.sql.indexOf(" from "));
    expect(projection).toContain('"rule_zero_tables"."closed_at"');
    expect(projection).toContain('"closer"."display_name"');
    expect(projection).toContain(`("rule_zero_tables"."expires_at" + interval '7 days' > now())`);
    expect(q.sql).toContain('left join "social_profiles" "closer" on "closer"."user_id" = "rule_zero_tables"."closed_by"');
  });
});

describe("seatTargetQuery", () => {
  const q = seatTargetQuery(VIEWER, TABLE, 2).toSQL();

  it("selects the seat's deck in the same statement as the viewer's grant, so a reseat cannot fall between them", () => {
    expect(q.sql).toContain(`inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $1)`);
    expect(flat(q.sql)).toContain(VIEWER_CIRCLE);
    expect(flat(q.sql)).toContain('circle_member.user_id = "rule_zero_seats"."user_id") end)');
    expect(flat(q.sql)).toMatch(/where \("rule_zero_seats"\."table_id" = \$2 and "rule_zero_seats"\."seat" = \$3 and \("rule_zero_tables"\."closed_at" is null and "rule_zero_tables"\."expires_at" > now\(\)\) and \(case when /);
    expect(q.params).toEqual([VIEWER, TABLE, 2, VIEWER, VIEWER, VIEWER]);
  });
});

describe("the reads refuse a malformed ask before reading anything", () => {
  it("takes only a table id, and a whole seat number", async () => {
    expect(await loadTable(VIEWER, "x")).toBeNull();
    expect(await readOnTheSpot(VIEWER, "x", 1)).toBe("refused");
    expect(await readOnTheSpot(VIEWER, TABLE, 1.5)).toBe("refused");
    expect(await readOnTheSpot(VIEWER, TABLE, "1")).toBe("refused");
  });

  it("takes only a seat the table can have, so nothing out of the column's range reaches the database", async () => {
    for (const seat of [0, 9, 32768, -1]) expect(await readOnTheSpot(VIEWER, TABLE, seat)).toBe("refused");
  });
});

describe("readOnTheSpot holds at most ON_THE_SPOT_MAX of the pool's connections", () => {
  it("answers busy past the bound without opening a transaction, and frees its place when one finishes", async () => {
    const release: (() => void)[] = [];
    const spy = vi.spyOn(db, "transaction").mockImplementation(
      () => new Promise((resolve) => release.push(() => resolve("skipped" as never))) as never,
    );
    try {
      const held = Array.from({ length: ON_THE_SPOT_MAX }, () => readOnTheSpot(VIEWER, TABLE, 1));
      expect(await readOnTheSpot(VIEWER, TABLE, 2)).toBe("busy");
      expect(spy).toHaveBeenCalledTimes(ON_THE_SPOT_MAX);
      release.shift()!();
      expect(await held[0]).toBe("skipped");
      const next = readOnTheSpot(VIEWER, TABLE, 2);
      expect(spy).toHaveBeenCalledTimes(ON_THE_SPOT_MAX + 1);
      release.forEach((r) => r());
      await Promise.all([...held, next]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("Closer to the table's decks (PR 7, decision 5)", () => {
  it("are the viewer's own, the seated one left out", () => {
    const q = new PgDialect().sqlToQuery(ownDecksQuery("user_viewer", "deck-seated"));
    expect(q.sql).toContain("where d.user_id = $1 and d.id <> $2");
    expect(q.sql).toContain(`left join "deck_profiles" p on p.deck_id = d.id and p.user_id = d.user_id`);
    expect(q.params).toEqual(expect.arrayContaining(["user_viewer", "deck-seated"]));
  });
});

describe("closedHow", () => {
  const MORNING = new Date("2026-11-01T14:00:00Z");
  const base = { closesAt: MORNING, closedAt: null, closedBy: null, closerName: null, loggable: false };

  it("a table nobody closed ended the next morning, whatever the log says", () => {
    expect(closedHow(VIEWER, base)).toEqual({ kind: "morning", at: MORNING });
  });

  it("a table the viewer closed names no one, and keeps the log while its morning has not come", () => {
    const at = new Date("2026-11-01T03:00:00Z");
    expect(closedHow(VIEWER, { ...base, closedAt: at, closedBy: VIEWER, closerName: "Me", loggable: true })).toEqual({ kind: "host", byYou: true, by: null, at, logOpen: true });
  });

  it("a table another player closed names them as a third-party name, and drops the log after the morning", () => {
    const at = new Date("2026-11-01T03:00:00Z");
    const how = closedHow(VIEWER, { ...base, closedAt: at, closedBy: "user_colin", closerName: "Colin", loggable: false });
    expect(how).toMatchObject({ kind: "host", byYou: false, at, logOpen: false });
    expect(how.kind === "host" && how.by).not.toBeNull();
  });

  it("a closer whose profile is gone is not the viewer: byYou false and no name, never read as 'you closed it'", () => {
    const at = new Date("2026-11-01T03:00:00Z");
    expect(closedHow(VIEWER, { ...base, closedAt: at, closedBy: "user_gone", closerName: null, loggable: true })).toEqual({ kind: "host", byYou: false, by: null, at, logOpen: true });
  });

  it("the viewer's own close stays byYou even when their profile name is missing", () => {
    const at = new Date("2026-11-01T03:00:00Z");
    expect(closedHow(VIEWER, { ...base, closedAt: at, closedBy: VIEWER, closerName: null, loggable: true })).toMatchObject({ byYou: true, by: null });
  });
});

// Readiness F1: the setter or closer of a pod-less table, no longer the viewer's friend, reads by initials as their seat does.
describe("grantNamesSeen", () => {
  const row = { podId: null, setBy: "user_colin", setByName: "Colin Ode", setterFriend: null, closedBy: "user_colin", closerName: "Colin Ode", closerFriend: null };
  it("masks a non-friend setter and closer at a pod-less table", () => {
    const seen = grantNamesSeen(row, "user_v");
    expect(seen.setByName).toBe("CO");
    expect(seen.closerName).toBe("CO");
  });
  it("keeps the names for a friend, at a pod table, and leaves a missing name missing", () => {
    expect(grantNamesSeen({ ...row, setterFriend: "user_colin", closerFriend: "user_colin" }, "user_v")).toMatchObject({ setByName: "Colin Ode", closerName: "Colin Ode" });
    expect(grantNamesSeen({ ...row, podId: "d0000000-0000-4000-8000-000000000001" }, "user_v").setByName).toBe("Colin Ode");
    expect(grantNamesSeen({ ...row, closedBy: null, closerName: null }, "user_v").closerName).toBeNull();
  });
});

describe("seatOpening (ruling b)", () => {
  const POD = "d0000000-0000-4000-8000-000000000001";
  const stranger = { podId: null, userId: "user_max", friend: null };
  it("draws a non-friend at a pod-less table hidden whether or not they have picked a deck", () => {
    expect(seatOpening({ ...stranger, deckId: null }, VIEWER)).toBe("hidden");
    expect(seatOpening({ ...stranger, deckId: "deck_max" }, VIEWER)).toBe("hidden");
  });
  it("never tells the viewer when a hidden seat changed", () => {
    const at = new Date("2026-12-01T20:00:00Z");
    expect(seatChangedAt({ ...stranger, deckId: "deck_max", changedAt: at }, VIEWER)).toEqual(new Date(0));
    expect(seatChangedAt({ ...stranger, friend: "user_max", deckId: "deck_max", changedAt: at }, VIEWER)).toBe(at);
    expect(seatChangedAt({ ...stranger, podId: POD, deckId: null, changedAt: at }, VIEWER)).toBe(at);
  });
  it("grades or waits on every other seat", () => {
    expect(seatOpening({ ...stranger, friend: "user_max", deckId: null }, VIEWER)).toBe("waiting");
    expect(seatOpening({ ...stranger, friend: "user_max", deckId: "deck_max" }, VIEWER)).toBe("deck");
    expect(seatOpening({ ...stranger, podId: POD, deckId: null }, VIEWER)).toBe("waiting");
    expect(seatOpening({ ...stranger, userId: VIEWER, deckId: "deck_v" }, VIEWER)).toBe("deck");
  });
});
