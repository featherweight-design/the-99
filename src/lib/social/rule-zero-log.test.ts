// Logging from a Rule 0 table (plan §PR 8). The seats are read only through the viewer's grant, in one statement (only
// the emitted SQL shows that); the prefill carries no other player's deck id, public id or account id (decision 5); and
// a save resolves a seat number only against the seating the prefill was drawn from.
import { describe, expect, it } from "vitest";
import { named } from "../person-name/mint";
import { logsFromResult, prefillFrom, resolveSeatsFrom, resultSeatsQuery, seatingHash, tablePrefill, tableSeatsQuery, type TableSeatRow } from "./rule-zero-log";

const VIEWER = "user_viewer";
const TABLE = "7a0e0000-0000-4000-8000-000000000001";
const MY_DECK = "d0000000-0000-4000-8000-000000000001";

const flat = (s: string) => s.replace(/\s+/g, " ");
/** `inTableCircle` asked of a bound user id (the viewer), over the unaliased table. */
const VIEWER_CIRCLE = '(case when "rule_zero_tables".pod_id is null then ($';

const row = (over: Partial<TableSeatRow>): TableSeatRow => ({
  seat: 1, userId: VIEWER, displayName: "Hugh", publicId: "p0000000-0000-4000-8000-000000000001", friend: null,
  deckId: MY_DECK, deckName: "Ghalta Stompy", commanderOracleId: "c0000000-0000-4000-8000-000000000001", partnerOracleId: null,
  commanderName: "Fixture Titan, Fixture Hunger", commanderArt: "https://art/ghalta.jpg", podId: "d0000000-0000-4000-8000-000000000001", podName: "Thursday night", ...over,
});

const ROWS: TableSeatRow[] = [
  row({}),
  row({ seat: 2, userId: "user_colin", displayName: "Colin", publicId: "p0000000-0000-4000-8000-0000000000c0", friend: "user_colin",
    deckId: "d0000000-0000-4000-8000-0000000000c0", deckName: "Zimone Combo", commanderOracleId: "c0000000-0000-4000-8000-0000000000c0",
    commanderName: "Zimone, Quandrix Prodigy", commanderArt: "https://art/zimone.jpg" }),
  row({ seat: 3, userId: "user_peter", displayName: "Peter", publicId: "p0000000-0000-4000-8000-0000000000e0", friend: "user_peter",
    deckId: null, deckName: null, commanderOracleId: null, commanderName: null, commanderArt: null }),
  row({ seat: 4, userId: "user_max", displayName: "Max  the  Longest Display Name Anyone Typed", publicId: "p0000000-0000-4000-8000-0000000000a0",
    deckId: "d0000000-0000-4000-8000-0000000000a0", deckName: "Gisa Zombies", commanderOracleId: "c0000000-0000-4000-8000-0000000000a0",
    partnerOracleId: "c0000000-0000-4000-8000-0000000000a1", commanderName: "Gisa, Glorious Resurrector", commanderArt: "https://art/gisa.jpg" }),
];

describe("tableSeatsQuery", () => {
  const q = tableSeatsQuery(VIEWER, TABLE).toSQL();

  it("reads the seats in the same statement as the viewer's grant: seated, both in the table's circle, the table open", () => {
    expect(q.sql).toContain(`inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $1)`);
    expect(flat(q.sql)).toContain(VIEWER_CIRCLE);
    expect(flat(q.sql)).toContain('circle_member.user_id = "rule_zero_seats"."user_id") end)');
    expect(q.sql).not.toContain(`join "pod_members"`);
    // The kept window (`tableKept`): the live seats stay on the night.
    expect(flat(q.sql)).toMatch(/where \("rule_zero_seats"\."table_id" = \$\d+ and "rule_zero_tables"\."expires_at" > now\(\) and \(case when /);
    expect(q.sql).not.toContain("closed_at");
  });

  it("reads a seat's deck only while it is that seat player's own, and at a pod-less table only the viewer's or a friend's (F1)", () => {
    expect(q.sql).toContain(`left join "decks" on ("decks"."id" = "rule_zero_seats"."deck_id" and "decks"."user_id" = "rule_zero_seats"."user_id" and ("rule_zero_tables"."pod_id" is not null or "rule_zero_seats"."user_id" = $`);
    expect(q.sql).toContain(`or "viewer_friend"."friend_user_id" is not null))`);
    expect(q.sql.indexOf('"viewer_friend" on')).toBeLessThan(q.sql.indexOf('left join "decks"'));
  });

  it("joins the pod left, so a pod-less table still draws its seats", () => {
    expect(q.sql).toContain(`left join "pods" on "pods"."id" = "rule_zero_tables"."pod_id"`);
    expect(q.sql).not.toContain(`inner join "pods"`);
  });

  it("with an owner's switch on, reads a seated deck only while their rules let friends see it, prefs joined first", () => {
    const ruled = tableSeatsQuery(VIEWER, TABLE, undefined, ["user_colin"]).toSQL();
    expect(ruled.sql).toContain('not "decks"."hidden_from_friends" and coalesce("user_prefs"."friends_see_decks", true)');
    expect(ruled.sql).toContain('"decks"."user_id" not in ($');
    expect(ruled.params).toContain("user_colin");
    const prefs = ruled.sql.indexOf('left join "user_prefs" on "user_prefs"."user_id" = "rule_zero_seats"."user_id"');
    expect(prefs).toBeGreaterThan(-1);
    expect(prefs).toBeLessThan(ruled.sql.indexOf('left join "decks"'));
    expect(q.sql).not.toContain("hidden_from_friends");
  });
});

describe("resultSeatsQuery (ruling (b))", () => {
  const q = resultSeatsQuery(VIEWER, TABLE, new Date("2026-11-21T03:00:00.000Z")).toSQL();

  it("reads the stored result's seats under the live grant, only while the viewer played and has not logged it", () => {
    expect(q.sql).toContain('from "rule_zero_result_seats" inner join "rule_zero_tables"');
    expect(q.sql).toContain(`inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $1)`);
    expect(q.sql).toContain(`inner join "rule_zero_result_seats" "viewer_played" on ("viewer_played"."table_id" = "rule_zero_tables"."id" and "viewer_played"."started_at" = "rule_zero_result_seats"."started_at" and "viewer_played"."user_id" = $2)`);
    expect(flat(q.sql)).toContain(VIEWER_CIRCLE);
    expect(flat(q.sql)).toContain('circle_member.user_id = "rule_zero_result_seats"."user_id") end)');
    expect(q.sql).not.toContain(`join "pod_members"`);
    // The kept window (7 days past the morning), not the night, and one game's rows only.
    expect(q.sql).toContain("interval '7 days' > now()");
    expect(q.sql).toContain('"rule_zero_result_seats"."started_at" = $');
    expect(q.sql).toContain('dg.rule_zero_game_at = "rule_zero_result_seats".started_at');
    expect(q.sql).not.toContain('dg.created_at');
  });

  it("includeLogged drops the not-logged condition and nothing else (the closed page draws a logged game too)", () => {
    const all = resultSeatsQuery(VIEWER, TABLE, new Date("2026-11-21T03:00:00.000Z"), undefined, [], true).toSQL();
    expect(all.sql).not.toContain("dg.rule_zero_game_at");
    expect(all.sql).toContain("interval '7 days' > now()");
    expect(all.sql).toContain('"rule_zero_result_seats"."started_at" = $');
  });

  it("draws the deck each seat held at Start, only while it is that player's own", () => {
    expect(q.sql).toContain(`left join "decks" on ("decks"."id" = "rule_zero_result_seats"."deck_id" and "decks"."user_id" = "rule_zero_result_seats"."user_id" and ("rule_zero_tables"."pod_id" is not null or "rule_zero_result_seats"."user_id" = $`);
    expect(q.sql).not.toContain('"rule_zero_seats"."deck_id"');
    expect(q.sql).toContain(`left join "pods" on "pods"."id" = "rule_zero_tables"."pod_id"`);
  });
});

describe("logsFromResult", () => {
  const placed = [{ userId: VIEWER }, { userId: "user_colin" }];
  it("draws the result's seats only while the viewer is in the result and in its granted rows", () => {
    expect(logsFromResult(VIEWER, placed, [{ userId: VIEWER }, { userId: "user_colin" }])).toBe(true);
    expect(logsFromResult(VIEWER, [{ userId: "user_colin" }], [{ userId: VIEWER }])).toBe(false);
    expect(logsFromResult(VIEWER, placed, [{ userId: "user_colin" }])).toBe(false);
    expect(logsFromResult(VIEWER, [], [])).toBe(false);
  });
});

describe("seatingHash", () => {
  it("is the same for the same seating, whatever order the rows come in", () => {
    expect(seatingHash(TABLE, ROWS)).toBe(seatingHash(TABLE, [...ROWS].reverse()));
    expect(seatingHash(TABLE, ROWS)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("moves on a renumber, a new player, another table or a changed deck", () => {
    const base = seatingHash(TABLE, ROWS);
    const swapped = ROWS.map((r) => (r.seat === 2 ? { ...r, seat: 4 } : r.seat === 4 ? { ...r, seat: 2 } : r));
    expect(seatingHash(TABLE, swapped)).not.toBe(base);
    expect(seatingHash(TABLE, ROWS.slice(0, 3))).not.toBe(base);
    expect(seatingHash("7a0e0000-0000-4000-8000-000000000002", ROWS)).not.toBe(base);
    // A player changing deck with no reseat: the form drew the old deck, so the save must refuse.
    expect(seatingHash(TABLE, ROWS.map((r, i) => (i === 1 ? { ...r, deckId: "dec0dec0-0000-4000-8000-0000000000ff" } : r)))).not.toBe(base);
    // A commander or partner changed in place (same deck), or a renamed player: everything the save stores is in it.
    for (const change of [{ commanderOracleId: "c0c0c0c0-0000-4000-8000-0000000000ff" }, { partnerOracleId: "c0c0c0c0-0000-4000-8000-0000000000fe" }, { displayName: "Renamed" }]) {
      expect(seatingHash(TABLE, ROWS.map((r, i) => (i === 1 ? { ...r, ...change } : r)))).not.toBe(base);
    }
  });
});

describe("prefillFrom", () => {
  const prefill = prefillFrom(ROWS, VIEWER, TABLE, MY_DECK)!;

  it("draws every other seat, waiting ones too, and counts the whole table", () => {
    expect(prefill.podName).toEqual(named("Thursday night"));
    expect(prefill.podSize).toBe(4);
    expect(prefill.table).toEqual({ id: TABLE, seating: seatingHash(TABLE, ROWS), game: null });
    expect(prefill.seats).toEqual([
      { seat: 2, name: named("Colin"), deckName: named("Zimone Combo"), commanderName: "Zimone, Quandrix Prodigy", artCropUri: "https://art/zimone.jpg", friend: true },
      { seat: 3, name: named("Peter"), deckName: null, commanderName: null, artCropUri: null, friend: true },
      { seat: 4, name: named(ROWS[3].displayName), deckName: named("Gisa Zombies"), commanderName: "Gisa, Glorious Resurrector", artCropUri: "https://art/gisa.jpg", friend: false },
    ]);
  });

  // Decision 5: the prefill reaches a client, so nothing in it may name another player's deck, profile or account.
  it("carries no deck id, public id or account id of any seat", () => {
    const wire = JSON.stringify(prefill);
    for (const r of ROWS) {
      for (const id of [r.deckId, r.publicId, r.userId, r.commanderOracleId, r.partnerOracleId]) {
        if (id !== null) expect(wire, id).not.toContain(id);
      }
    }
  });

  it("counts every player in the result, one no longer drawn (left the pod) too", () => {
    const placed = [...ROWS.map((r, i) => ({ userId: r.userId, place: i + 1 })), { userId: "user_gone", place: 5 }];
    expect(prefillFrom(ROWS, VIEWER, TABLE, MY_DECK, placed)!.podSize).toBe(5);
  });

  it("is null when the viewer's seat does not hold the page's deck, or the viewer is not seated", () => {
    expect(prefillFrom(ROWS, VIEWER, TABLE, "d0000000-0000-4000-8000-0000000000c0")).toBeNull();
    expect(prefillFrom(ROWS, "user_stranger", TABLE, MY_DECK)).toBeNull();
    expect(prefillFrom([], VIEWER, TABLE, MY_DECK)).toBeNull();
  });

  it("refuses a malformed table or deck id before reading anything", async () => {
    expect(await tablePrefill(VIEWER, "x", MY_DECK)).toBeNull();
    expect(await tablePrefill(VIEWER, ["7a0e0000-0000-4000-8000-000000000001"], MY_DECK)).toBeNull();
    expect(await tablePrefill(VIEWER, TABLE, "x")).toBeNull();
  });
});

// Readiness F1: at a pod-less (friends) table a seated non-friend is initials with no deck. The deck is dropped in SQL
// (`seatDeckSeen`); the name is cut to initials here, so the full name never leaves the server.
describe("a pod-less table's non-friend seat", () => {
  const podless = ROWS.map((r) => ({ ...r, podId: null, podName: null }));

  it("draws the stranger by initials and the friends by name, with no pod name", () => {
    const prefill = prefillFrom(podless, VIEWER, TABLE, MY_DECK)!;
    expect(prefill.podName).toBeNull();
    expect(prefill.seats.map((s) => s.name)).toEqual([named("Colin"), named("Peter"), named("MT")]);
    expect(JSON.stringify(prefill)).not.toContain("Longest");
  });

  it("logs the stranger by initials", () => {
    const seats = resolveSeatsFrom(podless, VIEWER, { id: TABLE, seating: seatingHash(TABLE, podless) }, [4]);
    expect(seats).toEqual([{ kind: "other", commander: "c0000000-0000-4000-8000-0000000000a0", partner: "c0000000-0000-4000-8000-0000000000a1", label: "MT" }]);
  });

  it("keeps the full name at a pod table", () => {
    expect(prefillFrom(ROWS, VIEWER, TABLE, MY_DECK)!.seats[2].name).toEqual(named(ROWS[3].displayName));
  });
});

describe("resolveSeatsFrom", () => {
  const table = { id: TABLE, seating: seatingHash(TABLE, ROWS) };

  it("turns a friend into an ask by their public id and deck, and anyone else into their deck's commanders and name", () => {
    expect(resolveSeatsFrom(ROWS, VIEWER, table, [4, 2, 3])).toEqual([
      { kind: "other", commander: "c0000000-0000-4000-8000-0000000000a0", partner: "c0000000-0000-4000-8000-0000000000a1", label: "Max the Longest Display Name A" },
      { kind: "friend", friend: "p0000000-0000-4000-8000-0000000000c0", deck: "d0000000-0000-4000-8000-0000000000c0" },
      { kind: "friend", friend: "p0000000-0000-4000-8000-0000000000e0", deck: null },
    ]);
  });

  it("seats a waiting stranger by name alone", () => {
    const waiting = ROWS.map((r) => (r.seat === 4 ? { ...r, deckId: null, deckName: null } : r));
    expect(resolveSeatsFrom(waiting, VIEWER, { id: TABLE, seating: seatingHash(TABLE, waiting) }, [4])).toEqual([
      { kind: "other", commander: null, partner: null, label: "Max the Longest Display Name A" },
    ]);
  });

  it("refuses a lapsed grant, a moved seating, the viewer's own seat, a seat not at the table, or one asked twice", () => {
    expect(resolveSeatsFrom([], VIEWER, table, [2])).toBeNull();
    const reseated = ROWS.map((r) => (r.seat === 2 ? { ...r, seat: 4 } : r.seat === 4 ? { ...r, seat: 2 } : r));
    expect(resolveSeatsFrom(reseated, VIEWER, table, [2])).toBeNull();
    expect(resolveSeatsFrom(ROWS, VIEWER, table, [1])).toBeNull();
    expect(resolveSeatsFrom(ROWS, VIEWER, table, [6])).toBeNull();
    expect(resolveSeatsFrom(ROWS, VIEWER, table, [2, 2])).toBeNull();
  });
});
