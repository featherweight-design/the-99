// The spares grant asks its whole question in one statement on the viewer: the friendship, the friend's
// grant to a pod, the friend's own membership of it, and the viewer's. Only the emitted SQL can show all
// four are there; `probe:social` proves the answers.
import { describe, expect, it } from "vitest";
import { named } from "../person-name/mint";
import { listSharedPods, sharedPodsQuery, spareCount, spareGrantDetailsQuery, spareGrantorsQuery, spareLineOrder } from "./spares";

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
  const line = (name: string, onWishlist: boolean, oracleId = name) => ({ oracleId, name, imageUri: null, typeLine: "Creature", colorIdentity: [], spare: 1, onWishlist });

  it("puts the viewer's wishlist cards first, then orders by name", () => {
    const lines = [line("Arcane Signet", false), line("Sol Ring", true), line("Birds of Paradise", false), line("Ghalta", true)];
    expect([...lines].sort(spareLineOrder).map((l) => l.name)).toEqual(["Ghalta", "Sol Ring", "Arcane Signet", "Birds of Paradise"]);
  });

  it("breaks a name tie by id", () => {
    expect([line("Forest", false, "b"), line("Forest", false, "a")].sort(spareLineOrder).map((l) => l.oracleId)).toEqual(["a", "b"]);
  });
});
