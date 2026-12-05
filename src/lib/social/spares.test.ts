// The spares grant asks its whole question in one statement on the viewer: the friendship, the friend's
// grant to a pod, the friend's own membership of it, and the viewer's. Only the emitted SQL can show all
// four are there; `probe:social` proves the answers.
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { named } from "../person-name/mint";
import { committedByTradeQuery, committedQuery, friendShareBoxQuery, listSharedPods, readerShare, sharedPodsQuery, spareCount, spareGrantDetailsQuery, spareGrantorsQuery, spareLineOrder, whoSeesQuery, loadWhoSees } from "./spares";

const VIEWER = "user_viewer";

const DIRECT = `exists (select 1 from "friend_spare_shares" ds
    where ds.user_id = "friend_links"."friend_user_id" and ds.friend_user_id = $`;
/** The pod grant: the friend's share to a pod, the friend still in it, the viewer in it too. */
const POD = [
  `from "pod_spare_shares" gs`,
  `join "pod_members" gf on gf.pod_id = gs.pod_id and gf.user_id = gs.user_id`,
  `join "pod_members" gv on gv.pod_id = gs.pod_id and gv.user_id = $`,
  `where gs.user_id = "friend_links"."friend_user_id")`,
];

describe("spareGrantorsQuery", () => {
  const q = spareGrantorsQuery(VIEWER).toSQL();

  it("starts from the viewer's own friendships", () => {
    expect(q.sql).toMatch(/where \("friend_links"\."user_id" = \$1 and \(exists/);
  });

  it("grants through a direct share to the viewer, qualified on the friend's link (Social R3 addendum)", () => {
    expect(q.sql).toContain(DIRECT);
  });

  it("or through a pod the friend shares with, is still in, and the viewer is in", () => {
    for (const part of POD) expect(q.sql).toContain(part);
    expect(q.sql).toMatch(/\) or exists \(select 1 from "pod_spare_shares" gs/);
  });

  it("binds the viewer in every part, and one row per friend without a distinct", () => {
    expect(q.params).toEqual([VIEWER, VIEWER, VIEWER]);
    expect(q.sql).not.toMatch(/distinct|group by/);
  });

  it("returns no owned count, claim or deck", () => {
    expect(q.sql).not.toMatch(/collection_items|deck/);
  });
});

describe("spareGrantDetailsQuery (R2 PR 2, Social R3 addendum)", () => {
  const q = spareGrantDetailsQuery(VIEWER).toSQL();

  it("asks the same grant as the grantors read, on the viewer", () => {
    expect(q.sql).toMatch(/where \("friend_links"\."user_id" = \$3 and \(exists/);
    expect(q.sql).toContain(DIRECT);
    for (const part of POD) expect(q.sql).toContain(part);
    expect(q.params).toEqual([VIEWER, VIEWER, VIEWER, VIEWER, VIEWER]);
  });

  it("says whether the share is direct", () => {
    expect(q.sql).toContain(`"commander_card"."art_crop_uri"), ${DIRECT}1)`);
  });

  it("names the pods the grant holds through, in name order, and none for a direct-only share", () => {
    expect(q.sql).toContain(`coalesce((select array_agg(gp.name order by gp.name, gp.id) from "pod_spare_shares" gs`);
    expect(q.sql).toContain(`join "pods" gp on gp.id = gs.pod_id`);
    expect(q.sql).toContain(`where gs.user_id = "friend_links"."friend_user_id"), '{}'::text[])`);
  });

  it("draws the friend's face from their own profile, one row per friend", () => {
    expect(q.sql).toContain(`left join "cards" "commander_card" on "commander_card"."oracle_id" = "social_profiles"."commander_oracle_id"`);
    expect(q.sql).not.toMatch(/group by|distinct/);
  });

  it("returns no owned count, claim or deck", () => {
    expect(q.sql).not.toMatch(/collection_items|deck/);
  });
});

describe("sharedPodsQuery", () => {
  it("lists only grants on pods the viewer is still in", () => {
    const q = sharedPodsQuery(VIEWER).toSQL();
    expect(q.sql).toMatch(/"pod_members"\."pod_id" = "pod_spare_shares"\."pod_id" and "pod_members"\."user_id" = \$\d+/);
    expect(q.sql).toMatch(/where "pod_spare_shares"\."user_id" = \$\d+/);
  });
});

describe("listSharedPods (E5)", () => {
  it("answers the shared-pods query's rows, read through the reader it is given", async () => {
    const rows = [{ podId: "p1", name: "Table" }];
    const calls: string[] = [];
    const chain: Record<string, unknown> = {};
    for (const m of ["from", "innerJoin", "where", "orderBy"]) chain[m] = () => { calls.push(m); return chain; };
    chain.then = (resolve: (v: unknown) => void) => resolve(rows);
    const reader = { select: () => chain, selectDistinct: () => chain } as never;
    await expect(listSharedPods(VIEWER, reader)).resolves.toEqual([{ podId: "p1", name: named("Table") }]);
    expect(calls).toEqual(["from", "innerJoin", "innerJoin", "where", "orderBy"]);
  });
});

describe("spareCount (Q12)", () => {
  it("is what no deck, committed or draft, asks for", () => {
    expect(spareCount({ owned: 4, hard: 1, soft: 1 })).toBe(2);
  });

  it("gives nothing for a copy only a draft wants", () => {
    expect(spareCount({ owned: 1, hard: 0, soft: 1 })).toBe(0);
  });

  it("never goes below zero when decks ask for more than exist", () => {
    expect(spareCount({ owned: 1, hard: 2, soft: 1 })).toBe(0);
  });
});

describe("spareLineOrder", () => {
  const line = (name: string, onWishlist: boolean, oracleId = name) => ({ oracleId, name, imageUri: null, typeLine: "Creature", colorIdentity: [], spare: 1, committed: 0, committedToReader: 0, onWishlist });

  it("puts the viewer's wishlist cards first, then orders by name", () => {
    const lines = [line("Arcane Signet", false), line("Sol Ring", true), line("Birds of Paradise", false), line("Ghalta", true)];
    expect([...lines].sort(spareLineOrder).map((l) => l.name)).toEqual(["Ghalta", "Sol Ring", "Arcane Signet", "Birds of Paradise"]);
  });

  it("breaks a name tie by id", () => {
    expect([line("Forest", false, "b"), line("Forest", false, "a")].sort(spareLineOrder).map((l) => l.oracleId)).toEqual(["a", "b"]);
  });
});

describe("committedQuery (accepted asks leave the trade)", () => {
  const { sql, params } = new PgDialect().sqlToQuery(committedQuery(VIEWER, "user_holder"));
  const q = sql.replace(/\s+/g, " ");

  it("joins the viewer's own friendship row to the holder, and the holder's to the asker, in the same statement", () => {
    expect(q).toContain(`join "friend_links" cfl on cfl.user_id = $2 and cfl.friend_user_id = csr.holder_user_id`);
    expect(q).toContain(`join "friend_links" cal on cal.user_id = csr.holder_user_id and cal.friend_user_id = csr.asker_user_id`);
  });

  it("counts every Yes the holder gave any friend, an ask or an offer, not yet cleared, by card, and never who it went to", () => {
    expect(q).toContain("where csr.holder_user_id = $3 and csr.status = 'yes' and csr.asker_cleared_at is null");
    expect(q).not.toContain("initiated_by");
    expect(q).toMatch(/^select csr\.oracle_id, sum\(csr\.copies\)::int as copies, coalesce\(sum\(csr\.copies\) filter \(where csr\.asker_user_id = \$1\), 0\)::int as to_reader from/);
    expect(q).toMatch(/group by csr\.oracle_id$/);
    expect(params).toEqual([VIEWER, VIEWER, "user_holder"]);
  });

  it("splits out only the viewer's own share (Accepted), compared to the viewer's id and never returned as an asker", () => {
    expect(q.match(/asker_user_id = \$\d/g)).toEqual(["asker_user_id = $1"]);
    expect(q).not.toMatch(/asker_user_id as|, csr\.asker_user_id/);
  });

  it("leaves out only the exempt Yes (a trade's own, Make it a trade)", () => {
    const ex = new PgDialect().sqlToQuery(committedQuery(VIEWER, "user_holder", "4b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b"));
    expect(ex.sql.replace(/\s+/g, " ")).toContain("and csr.asker_cleared_at is null and csr.id <> $4::uuid group by csr.oracle_id");
    expect(ex.params).toEqual([VIEWER, VIEWER, "user_holder", "4b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b"]);
    expect(q).not.toContain("csr.id <>");
  });
});

describe("committedByTradeQuery (an accepted trade commits its cards)", () => {
  const { sql, params } = new PgDialect().sqlToQuery(committedByTradeQuery(VIEWER, "user_holder"));
  const q = sql.replace(/\s+/g, " ");

  it("reads only accepted trades, so rescinded, declined, withdrawn, traded, expired and open ones hold nothing", () => {
    expect(q).toContain("where ttr.status = 'accepted'");
    expect(q).not.toMatch(/'open'|'traded'|'rescinded'/);
  });

  it("releases the holder's cards once the holder's own side has confirmed (one-sided confirm), so a giver with 2 spares who gave 1 and confirmed holds 0", () => {
    expect(q).toContain("and (case when ttr.proposer_user_id = $");
    expect(q).toMatch(/then ttr\.proposer_confirmed_at else ttr\.recipient_confirmed_at end\) is null group by/);
  });

  it("joins the viewer's friendship to the holder and the holder's to the other party, in the same statement", () => {
    expect(q).toContain(`join "friend_links" tvl on tvl.user_id = $`);
    expect(q).toContain(`join "friend_links" tol on tol.user_id = $`);
  });

  it("counts the holder's giving side of the current round by card, and never names the other party", () => {
    expect(q).toContain("ttc.round = ttr.round");
    expect(q).toMatch(/^select ttc\.oracle_id, count\(\*\)::int as copies, count\(\*\) filter \(where .* = \$\d+\)::int as to_reader from/);
    expect(q).toMatch(/group by ttc\.oracle_id$/);
    expect(q).not.toMatch(/select [^;]*(proposer_user_id|recipient_user_id) as/);
    expect(params).toContain(VIEWER);
    expect(params).toContain("user_holder");
  });
});

describe("readerShare: the reader's part of the committed copies, after every other friend's Yes", () => {
  it("is every committed copy when the reader holds every Yes", () => {
    expect(readerShare({ copies: 2, toReader: 2 }, 2)).toBe(2);
  });
  it("is none when another friend's Yes uses up a spare the Yes rows outnumber", () => {
    expect(readerShare({ copies: 3, toReader: 1 }, 1)).toBe(0);
  });
  it("is the remainder when the spare covers both", () => {
    expect(readerShare({ copies: 3, toReader: 2 }, 3)).toBe(2);
  });
  it("is none with no Yes", () => {
    expect(readerShare(undefined, 0)).toBe(0);
  });
});

describe("friendShareBoxQuery (Social R3 addendum, the box)", () => {
  const FRIEND = "00000000-0000-4000-8000-000000000001";
  const q = friendShareBoxQuery(VIEWER, FRIEND).toSQL();

  it("reads only the viewer's own friendship with that public id", () => {
    expect(q.sql).toContain(`where ("friend_links"."user_id" = $5 and "social_profiles"."public_id" = $6) limit $7`);
    expect(q.params).toEqual([VIEWER, VIEWER, VIEWER, VIEWER, VIEWER, FRIEND, 1]);
  });

  it("reads the VIEWER's direct share with the friend, qualified on the link (the viewer is the sharer)", () => {
    expect(q.sql).toContain(`where ds.user_id = $1 and ds.friend_user_id = "friend_links"."friend_user_id")`);
  });

  it("names the viewer's pods that reach the friend: the viewer's share, the friend a member", () => {
    expect(q.sql).toContain(`coalesce((select array_agg(gp.name order by gp.name, gp.id) from "pod_spare_shares" gs`);
    expect(q.sql).toContain(`join "pod_members" gv on gv.pod_id = gs.pod_id and gv.user_id = "friend_links"."friend_user_id"`);
    expect(q.sql).toContain(`where gs.user_id = $2), '{}'::text[])`);
  });

  it("reads the friend's OPEN ask to the viewer, and the viewer's last ask to the friend open or closed", () => {
    expect(q.sql).toContain(`where ta.asker_user_id = "friend_links"."friend_user_id" and ta.sharer_user_id = $3 and ta.closed_at is null)`);
    expect(q.sql).toContain(`where ma.asker_user_id = $4 and ma.sharer_user_id = "friend_links"."friend_user_id")`);
    expect(q.sql).not.toMatch(/ma\.closed_at/);
  });

  it("reads no spares", () => {
    expect(q.sql).not.toMatch(/collection_items|deck/);
  });
});

describe("whoSeesQuery (Social R3 addendum, Settings' Who sees them)", () => {
  const q = whoSeesQuery(VIEWER).toSQL();

  it("lists only the viewer's own friends: a pod member who is not a friend is never read", () => {
    expect(q.sql).toMatch(/from "friend_links" inner join "social_profiles" on "social_profiles"."user_id" = "friend_links"."friend_user_id"/);
    expect(q.sql).toMatch(/where \("friend_links"."user_id" = \$\d+ and /);
    expect(q.params.every((p) => p === VIEWER)).toBe(true);
  });

  it("reads the viewer's direct share with each friend, qualified on the link (the viewer is the sharer)", () => {
    expect(q.sql).toMatch(/where ds\.user_id = \$\d+ and ds\.friend_user_id = "friend_links"\."friend_user_id"\)/);
  });

  it("names the viewer's pods that reach each friend, and keeps a friend reached only through a pod", () => {
    expect(q.sql).toContain(`coalesce((select array_agg(gp.name order by gp.name, gp.id) from "pod_spare_shares" gs`);
    expect(q.sql).toContain(`join "pod_members" gv on gv.pod_id = gs.pod_id and gv.user_id = "friend_links"."friend_user_id"`);
    expect(q.sql).toMatch(/or exists \(\(?select 1 from "pod_spare_shares" gs/);
  });

  it("reads each friend's OPEN ask to the viewer, and keeps a friend who only asked", () => {
    const ask = /where wa\.asker_user_id = "friend_links"\."friend_user_id" and wa\.sharer_user_id = \$\d+ and wa\.closed_at is null\)/g;
    expect(q.sql.match(ask)).toHaveLength(2);
    expect(q.sql).toMatch(/wa\.closed_at is null\) is not null\)/);
  });

  it("reads no spares", () => {
    expect(q.sql).not.toMatch(/collection_items|deck/);
  });
});

describe("loadWhoSees: one row per friend, grouped where they see", () => {
  const row = (name: string, direct: boolean, pods: string[], askedAt: Date | null) => ({
    publicId: `pid-${name}`, displayName: name, commanderOracleId: null, commanderName: null, commanderArt: null, direct, pods, askedAt,
  });
  const readerOf = (rows: unknown[]) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["from", "innerJoin", "leftJoin", "where", "orderBy"]) chain[m] = () => chain;
    chain.then = (resolve: (v: unknown) => void) => resolve(rows);
    return { select: () => chain } as never;
  };
  const NOW = new Date("2026-11-28T12:00:00Z");

  it("puts a direct share under Directly, a pod-only friend under the pods, and an ask only when neither", async () => {
    const who = await loadWhoSees(VIEWER, NOW, "UTC", readerOf([
      row("Ada", true, ["Friday"], new Date("2026-11-27T12:00:00Z")),
      row("Bo", false, ["Thursday", "Friday"], new Date("2026-11-26T12:00:00Z")),
      row("Cy", false, ["Friday"], null),
      row("Di", false, [], new Date("2026-11-26T09:00:00Z")),
    ]));
    expect(who.direct.map((f) => f.publicId)).toEqual(["pid-Ada"]);
    expect(who.throughPods.map((f) => f.publicId)).toEqual(["pid-Bo", "pid-Cy"]);
    expect(who.asks.map((f) => [f.publicId, f.days])).toEqual([["pid-Di", 2]]);
    // The pods behind the pod-only friends, once each, in name order; Ada's Friday counts through Bo and Cy, not her.
    expect(who.pods).toEqual([named("Friday"), named("Thursday")]);
  });

  it("counts an ask's days in the reader's zone", async () => {
    // 01:00Z on the 28th is still the 27th in Los Angeles: one day in UTC, none there.
    const at = new Date("2026-11-27T23:00:00Z");
    const late = new Date("2026-11-28T01:00:00Z");
    expect((await loadWhoSees(VIEWER, late, "UTC", readerOf([row("Di", false, [], at)]))).asks[0].days).toBe(1);
    expect((await loadWhoSees(VIEWER, late, "America/Los_Angeles", readerOf([row("Di", false, [], at)]))).asks[0].days).toBe(0);
  });

  it("never counts an ask below 0 days, even stamped after the server's clock", async () => {
    const who = await loadWhoSees(VIEWER, NOW, "UTC", readerOf([row("Di", false, [], new Date("2026-11-29T13:00:00Z"))]));
    expect(who.asks[0].days).toBe(0);
  });
});

