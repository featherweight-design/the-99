import { describe, expect, it } from "vitest";
import { gameLoggedQuery, gameLoggerQuery, loggerOf, mayReplace, maySave, pickGameQuery, placementsFor, resealRoster, resultPlacesQuery, startDeckOf } from "./rule-zero-result";
import { resultFor } from "./rule-zero-log";
import { openRoster, sealRoster } from "./rule-zero-roster";
import { plain } from "../person-name/testing";

const TABLE = "7a0e0000-0000-4000-8000-000000000001";

const flat = (s: string) => s.replace(/\s+/g, " ");
/** `inTableCircle` asked of a bound user id (the viewer), over the unaliased table. */
const VIEWER_CIRCLE = '(case when "rule_zero_tables".pod_id is null then ($';
const SEATS = [
  { seat: 1, userId: "user_a" },
  { seat: 2, userId: "user_b" },
  { seat: 3, userId: "user_c" },
];

describe("maySave (ruling (b))", () => {
  const start = SEATS.map((s) => ({ ...s, deckId: null }));
  it("lets a Start player save after a reseat moved them", () => {
    expect(maySave(start, [{ userId: "user_c" }, { userId: "user_a" }], "user_a")).toBe(true);
  });
  it("refuses a player not in the Start roster, even one seated now", () => {
    expect(maySave(start, [...SEATS, { userId: "user_new" }], "user_new")).toBe(false);
  });
  it("refuses a Start player who has left the table", () => {
    expect(maySave(start, SEATS.filter((s) => s.userId !== "user_a"), "user_a")).toBe(false);
  });
});

describe("mayReplace", () => {
  const t = new Date("2026-11-20T20:00:00Z");
  it("lets the same or a newer game's roster replace the stored result, never an older one", () => {
    expect(mayReplace(null, t)).toBe(true);
    expect(mayReplace(t, t)).toBe(true);
    expect(mayReplace(t, new Date(t.getTime() + 1))).toBe(true);
    expect(mayReplace(new Date(t.getTime() + 1), t)).toBe(false);
  });
});

describe("resealRoster", () => {
  const secret = "ab".repeat(32);
  const start = SEATS.map((s) => ({ ...s, deckId: null }));
  it("names the same seats as a later game, so a rematch is stored beside the game before it", () => {
    const first = sealRoster(secret, TABLE, start, 5000);
    expect(openRoster(secret, TABLE, resealRoster(secret, TABLE, first, 9000))).toEqual({ startedAt: 9000, seats: start });
    // A server clock behind the first game's still makes a different game.
    expect(openRoster(secret, TABLE, resealRoster(secret, TABLE, first, 4000))?.startedAt).toBe(5001);
    expect(resealRoster(secret, "7a0e0000-0000-4000-8000-000000000002", first)).toBeNull();
  });
});

describe("startDeckOf", () => {
  const D = "d0000000-0000-4000-8000-000000000001";
  const start = [{ seat: 1, userId: "user_a", deckId: D }, { seat: 2, userId: "user_b", deckId: null }];
  it("keeps a Start deck only while it exists and is still that seat player's own", () => {
    expect(startDeckOf(start, [{ id: D, userId: "user_a" }], { seat: 1, userId: "user_a" })).toBe(D);
    expect(startDeckOf(start, [], { seat: 1, userId: "user_a" })).toBeNull();
    expect(startDeckOf(start, [{ id: D, userId: "user_b" }], { seat: 1, userId: "user_a" })).toBeNull();
    expect(startDeckOf(start, [{ id: D, userId: "user_a" }], { seat: 2, userId: "user_b" })).toBeNull();
  });
});

describe("placementsFor", () => {
  const ok = [{ seat: 1, place: 2 }, { seat: 2, place: 1 }, { seat: 3, place: 3 }];
  it("maps seats to accounts", () => {
    expect(placementsFor(SEATS, ok)).toEqual([
      { userId: "user_a", seat: 1, place: 2 },
      { userId: "user_b", seat: 2, place: 1 },
      { userId: "user_c", seat: 3, place: 3 },
    ]);
  });
  it("accepts a tie for first", () => {
    expect(placementsFor(SEATS, [{ seat: 1, place: 1 }, { seat: 2, place: 1 }, { seat: 3, place: 3 }])).not.toBeNull();
  });
  it.each([
    ["not an array", "x"],
    ["a seat missing", ok.slice(1)],
    ["a seat twice", [ok[0], ok[0], ok[2]]],
    ["a seat not at the table", [ok[0], ok[1], { seat: 4, place: 3 }]],
    ["no first place", [{ seat: 1, place: 2 }, { seat: 2, place: 2 }, { seat: 3, place: 3 }]],
    ["a place past the seat count", [ok[0], ok[1], { seat: 3, place: 4 }]],
    ["a fractional place", [ok[0], ok[1], { seat: 3, place: 2.5 }]],
    ["a non-object row", [ok[0], ok[1], null]],
  ])("refuses %s", (_n, input) => {
    expect(placementsFor(SEATS, input)).toBeNull();
  });
});

describe("resultFor", () => {
  const rows = SEATS;
  const placed = [{ userId: "user_a", place: 2 }, { userId: "user_b", place: 1 }, { userId: "user_c", place: 3 }];
  it("names the seat the winner is drawn at for a loss", () => {
    expect(resultFor(rows, placed, "user_a")).toEqual({ viewer: "loss", winnerSeat: 2 });
    expect(resultFor([{ seat: 5, userId: "user_b" }, ...rows.filter((r) => r.userId !== "user_b")], placed, "user_a")).toEqual({ viewer: "loss", winnerSeat: 5 });
  });
  it("gives no winner seat once the winner is not drawn (left the pod)", () => {
    expect(resultFor(rows.filter((r) => r.userId !== "user_b"), placed, "user_a")).toEqual({ viewer: "loss", winnerSeat: null });
  });
  it("is a win for the sole first place and a draw for a tie in it", () => {
    expect(resultFor(rows, placed, "user_b")).toEqual({ viewer: "win", winnerSeat: null });
    const tie = [{ userId: "user_a", place: 1 }, { userId: "user_b", place: 1 }, { userId: "user_c", place: 3 }];
    expect(resultFor(rows, tie, "user_a")).toEqual({ viewer: "draw", winnerSeat: null });
    expect(resultFor(rows, tie, "user_c")).toEqual({ viewer: "loss", winnerSeat: null });
  });
  it("is null when the table has no result or the viewer is not in it", () => {
    expect(resultFor(rows, [], "user_a")).toBeNull();
    expect(resultFor(rows, placed, "user_x")).toBeNull();
  });
});

describe("resultPlacesQuery", () => {
  it("reads one table's rows, account and place only", () => {
    const { sql: text, params } = resultPlacesQuery(TABLE, "user_a", new Date("2026-11-21T03:00:00.000Z")).toSQL();
    expect(text).toContain('"rule_zero_result_seats"."table_id" = $1');
    expect(text).not.toContain('"rule_zero_result_seats"."seat"');
    // Qualified in the subquery, and skipped once the viewer logged a game from the table since the result was saved.
    expect(text).toMatch(/dg\.rule_zero_table_id = \$\d/);
    expect(text).toContain('"rule_zero_result_seats"."started_at" = $2');
    expect(params[0]).toBe(TABLE);
    expect(params).toContain("user_a");
  });
});

describe("gameLoggedQuery (Undo's refusal)", () => {
  it("asks for one game's rows that any seat player has logged from this table since the save, aliased and qualified", () => {
    const started = new Date("2026-11-21T03:00:00.000Z");
    const { sql: text, params } = gameLoggedQuery(TABLE, started).toSQL();
    expect(text).toContain('"rule_zero_result_seats"."table_id" = $1');
    expect(text).toContain('"rule_zero_result_seats"."started_at" = $2');
    // Unqualified, these would compare a column to itself and never find a log (AGENTS.md, correlated subqueries).
    expect(text).toContain('dg.user_id = "rule_zero_result_seats".user_id');
    expect(text).toContain('dg.rule_zero_table_id = "rule_zero_result_seats".table_id');
    expect(text).toContain('dg.rule_zero_game_at = "rule_zero_result_seats".started_at');
    expect(params[0]).toBe(TABLE);
  });
});

describe("gameLoggerQuery (the U3 note's read)", () => {
  it("joins the viewer's seat and circle in the same statement, and the logger's name only while they are in the table's circle", () => {
    const { sql: text, params } = gameLoggerQuery("user_a", TABLE, new Date("2026-11-21T03:00:00.000Z")).toSQL();
    expect(text).toContain('inner join "rule_zero_seats" "viewer_seat" on ("viewer_seat"."table_id" = "rule_zero_tables"."id" and "viewer_seat"."user_id" = $');
    expect(flat(text)).toContain(VIEWER_CIRCLE);
    expect(text).not.toContain("viewer_in");
    expect(text).toContain('"deck_games"."rule_zero_table_id" = "rule_zero_result_seats"."table_id"');
    expect(flat(text)).toContain('left join "social_profiles" on ("social_profiles"."user_id" = "rule_zero_result_seats"."user_id" and (case when "rule_zero_tables".pod_id is null then ("rule_zero_result_seats"."user_id" = "rule_zero_tables".set_by');
    expect(text).toContain('left join "friend_links" "logger_friend" on ("logger_friend"."user_id" = $');
    expect(params.filter((p) => p === "user_a")).toHaveLength(5);
  });
});

// Readiness F1: the "Logged by" note never names a non-friend at a pod-less table, nor carries their public id.
describe("loggerOf", () => {
  const row = { seat: 2, at: 0, userId: "user_max", publicId: "pub_max", displayName: "Max Power", podId: null, friend: null };
  it("draws a non-friend logger at a pod-less table by initials, with no public id", () => {
    const out = loggerOf(row, "user_a");
    expect(out.you).toBe(false);
    if (out.you) return;
    expect(out.publicId).toBeNull();
    expect(out.name === null ? null : plain(out.name)).toBe("MP");
  });
  it("keeps the name and public id for a friend, or at a pod table", () => {
    for (const r of [{ ...row, friend: "user_max" }, { ...row, podId: "d0000000-0000-4000-8000-000000000001" }]) {
      const out = loggerOf(r, "user_a");
      if (out.you) throw new Error("not the viewer");
      expect(out.publicId).toBe("pub_max");
      expect(out.name === null ? null : plain(out.name)).toBe("Max Power");
    }
  });
});

describe("pickGameQuery (which game the Log opens on)", () => {
  it("without a game, takes the viewer's newest played game they have not logged, inside the kept window", () => {
    const { sql: text, params } = pickGameQuery("user_a", TABLE, null).toSQL();
    expect(text).toContain('"rule_zero_result_seats"."user_id" = $2');
    expect(text).toContain("interval '7 days' > now()");
    expect(text).toContain('not exists');
    expect(text).toContain('dg.rule_zero_game_at = "rule_zero_result_seats".started_at');
    expect(text).toContain('order by "rule_zero_result_seats"."started_at" desc limit $');
    expect(text.slice(text.indexOf(" where "))).not.toContain("extract(epoch");
    expect(params.slice(0, 2)).toEqual([TABLE, "user_a"]);
  });

  it("with a game, compares whole epoch milliseconds as a number, never a string", () => {
    // 2026-11-21T03:00:00.123Z: the tracker stores `new Date(ms)`, which Postgres keeps as microseconds.
    const ms = new Date("2026-11-21T03:00:00.123Z").getTime();
    const { sql: text, params } = pickGameQuery("user_a", TABLE, ms).toSQL();
    // Compared as the timestamp itself (the index's column), built from the ms, never as a string.
    expect(text.slice(text.indexOf(" where "))).toMatch(/"rule_zero_result_seats"\."started_at" = \$\d/);
    expect(params.some((p) => (p instanceof Date ? p.getTime() : typeof p === "string" ? Date.parse(p) : NaN) === ms)).toBe(true);
    expect(params.some((p) => typeof p === "string" && p === String(ms))).toBe(false);
  });

  it("a game's id survives the trip through the database's microseconds", () => {
    // The roster's started_at is a JS Date (whole ms). Postgres holds it as microseconds since the epoch; extract
    // gives seconds, times 1000 is the ms again, up to float noise that `round` removes.
    for (const iso of ["2026-11-21T03:00:00.000Z", "2026-11-21T03:00:00.123Z", "2026-11-21T03:00:00.999Z", "2030-02-28T23:59:59.001Z"]) {
      const ms = new Date(iso).getTime();
      const micros = ms * 1000;
      const seconds = micros / 1_000_000;
      expect(Math.round(seconds * 1000)).toBe(ms);
    }
  });
});
