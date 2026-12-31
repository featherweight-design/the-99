// The Home log reminder's read (log reminder 2b): raw SQL, so its shape is pinned here. The window fragments render
// `"rule_zero_tables"."col"`, which means the table is joined unaliased; an alias would make every one of them an
// unknown column at run time, and nothing else would catch it before staging.
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { candidateGamesQuery, trackedGamesQuery } from "./rule-zero-log-home";

const q = new PgDialect().sqlToQuery(candidateGamesQuery("user_viewer"));

describe("candidateGamesQuery", () => {
  it("reads only the viewer's own results, at a table still in its keep window, in its circle", () => {
    expect(q.sql).toContain("rs.user_id = $");
    expect(q.sql.replace(/\s+/g, " ")).toContain("(case when rule_zero_tables.pod_id is null then ($");
    expect(q.sql).not.toContain("viewer_in");
    expect(q.sql).toContain('"rule_zero_tables"."expires_at" + interval \'7 days\' > now()');
    // An open table's games are listed too: several games in one night, with the table still set.
    expect(q.sql).not.toContain("closed_at");
    expect(q.params).toContain("user_viewer");
  });

  it("joins the tables unaliased, so the window fragments resolve", () => {
    expect(q.sql).toMatch(/join rule_zero_tables on rule_zero_tables\.id = rs\.table_id/);
    expect(q.sql).not.toMatch(/rule_zero_tables t\b/);
  });

  it("leaves out a logged game and a hidden one, each by the game's own millisecond id, qualified on both sides", () => {
    expect(q.sql).toContain("dg.rule_zero_game_at = rs.started_at");
    expect(q.sql).toContain("dg.user_id = rs.user_id");
    expect(q.sql).toContain("h.game_ms = round(extract(epoch from rs.started_at) * 1000)::bigint");
    expect(q.sql).toContain("h.user_id = rs.user_id");
    expect(q.sql).toContain("h.table_id = rs.table_id");
    expect(q.sql).toMatch(/order by rs\.started_at desc/);
  });
});

describe("trackedGamesQuery", () => {
  const t = new PgDialect().sqlToQuery(trackedGamesQuery("user_viewer"));
  const flat = t.sql.replace(/\s+/g, " ");

  it("reads only the viewer's own saved, unhidden games inside their week, with no grant", () => {
    expect(flat).toContain("tg.user_id = $1");
    expect(flat).toContain("tg.hidden_at is null");
    expect(flat).toContain("tg.saved_at > now() - make_interval(days => $2)");
    expect(t.params).toEqual(["user_viewer", 7, 48]);
    expect(flat).not.toContain("friend");
  });

  it("leaves out a logged game by its own row, qualified on both sides", () => {
    expect(flat).toContain("dg.user_id = tg.user_id and dg.tracker_game_id = tg.id");
  });

  it("keeps a game whose deck is gone, and never joins another reader's deck", () => {
    expect(flat).toContain("left join decks d on d.id = tg.deck_id and d.user_id = tg.user_id");
  });
});

