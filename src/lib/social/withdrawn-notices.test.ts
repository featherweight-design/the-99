import { PgDialect } from "drizzle-orm/pg-core";
// Withdrawn notices (9.12): the read names a withdrawal only by the OTHER side, joins the live friendship on the viewer in
// the same statement, qualifies every column (a correlated subquery), carries no Clerk id out, and the cursor write
// happens only when something is unseen.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("../../db", () => ({ db: { execute: m.execute } }));

import { isThirdPartyName } from "../person-name/brand";
import { named } from "../person-name/mint";
import { loadWithdrawnNotices, markWithdrawnSeen, markWithdrawnSeenQuery, withdrawnNoticesQuery, NOTICE_LIMIT } from "./withdrawn-notices";

const NOW = new Date("2026-12-04T12:00:00Z");
const render = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => new PgDialect().sqlToQuery(q);

beforeEach(() => m.execute.mockReset());

describe("withdrawnNoticesQuery", () => {
  const { sql, params } = render(withdrawnNoticesQuery("user_1", NOW));

  it("joins the live friendship and the profile on the viewer in the same statement, in both halves", () => {
    expect(sql).toContain("join \"friend_links\" wfl on wfl.user_id = $");
    expect(sql).toContain("join \"friend_links\" wtl on wtl.user_id = $");
    expect(sql).toContain("join \"social_profiles\" wsp on wsp.user_id = wfl.friend_user_id");
    expect(sql).toContain("join \"social_profiles\" wtp on wtp.user_id = wtl.friend_user_id");
  });

  it("names only the other side's press: an ask by its asker, an offer by its holder, a trade not ended by the viewer", () => {
    expect(sql).toContain("wsr.initiated_by = 'asker' and wsr.holder_user_id = $");
    expect(sql).toContain("wsr.initiated_by = 'holder' and wsr.asker_user_id = $");
    expect(sql).toContain("wtr.ended_by_user_id <> $");
    expect(sql).toContain("wtr.status in ('withdrawn', 'rescinded')");
  });

  it("qualifies the cursor subquery on its own alias, never an unqualified column", () => {
    expect(sql).toContain("(select wup.withdrawn_seen_at from \"user_prefs\" wup where wup.user_id = $");
  });

  it("returns a public id, never a Clerk id, and caps the lines", () => {
    expect(sql).toContain("wsp.public_id::text as public_id");
    expect(sql).not.toMatch(/wsp\.user_id as|wfl\.friend_user_id as/);
    expect(params).toContain(NOTICE_LIMIT);
    expect(params).toContain("user_1");
  });
});

describe("loadWithdrawnNotices", () => {
  it("maps rows to notices with the friend's name branded and a Date", async () => {
    m.execute.mockResolvedValue({ rows: [{ key: "r1", kind: "ask", at: "2026-12-04T10:00:00Z", public_id: "pub-colin", display_name: "Colin", card: "Sol Ring" }] });
    const [n] = await loadWithdrawnNotices("user_1", NOW);
    expect(n.key).toBe("r1");
    expect(n.at).toEqual(new Date("2026-12-04T10:00:00Z"));
    expect(n.friend.publicId).toBe("pub-colin");
    expect(isThirdPartyName(n.friend.displayName)).toBe(true);
    expect(n.friend.displayName).toEqual(named("Colin"));
    expect(n.card).toBe("Sol Ring");
  });
});

describe("markWithdrawnSeen", () => {
  it("writes only when a notice is unseen, and never moves the cursor backward", () => {
    const { sql } = render(markWithdrawnSeenQuery("user_1", NOW));
    expect(sql).toContain("where exists (select * from (");
    expect(sql).toContain("where mup.withdrawn_seen_at is null or mup.withdrawn_seen_at < excluded.withdrawn_seen_at");
  });

  it("reports whether it wrote", async () => {
    m.execute.mockResolvedValueOnce({ rowCount: 1 }).mockResolvedValueOnce({ rowCount: 0 });
    expect(await markWithdrawnSeen("user_1", NOW)).toBe(true);
    expect(await markWithdrawnSeen("user_1", NOW)).toBe(false);
  });
});
