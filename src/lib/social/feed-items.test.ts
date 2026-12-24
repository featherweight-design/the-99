import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { storedFeedBranch } from "./feed-items";

const { sql, params } = new PgDialect().sqlToQuery(storedFeedBranch("viewer_1", ["trade-match", "combo", "spare-request"], new Date("2026-10-22T12:00:00Z")));
const q = sql.replace(/\s+/g, " ");

describe("storedFeedBranch", () => {
  it("reads only the viewer's own rows of the kinds asked for", () => {
    expect(q).toMatch(/where fi\.user_id = \$1 and fi\.kind = any\(\$2::text\[\]\)/);
    expect(params).toEqual(["viewer_1", ["trade-match", "combo", "spare-request"], ["spare-request", "trade", "spare-share", "secret-lair", "commander-decklists", "wizards-news", "lore", "release"], "2026-10-08T12:00:00.000Z", "2026-10-08T12:00:00.000Z"]);
  });

  it("left joins the reader's prefs and gates each kind on its effective enabledAt: the stamp, else always for a default-on kind not declined (G4)", () => {
    expect(q).toContain(`from "feed_items" fi left join "user_prefs" fup on fup.user_id = fi.user_id`);
    expect(q).toContain(`and fi.created_at > coalesce((fup.feed_kinds ->> fi.kind)::timestamptz, case when fi.kind = any($3::text[]) and not (fi.kind = any(coalesce(fup.feed_kinds_declined, '{}'::text[]))) then '-infinity'::timestamptz end)`);
  });

  it("keeps a spare request only while its ask is open and inside its fourteen days, by the request id it was keyed on (a uuid, so the primary key is used) and the reader as holder", () => {
    expect(q).toContain(`and (fi.kind <> 'spare-request' or exists ( select 1 from "spare_requests" fsr where fsr.id = (case when fi.kind = 'spare-request' then fi.dedupe_key::uuid end) and fsr.initiated_by = (case when fi.data ->> 'offer' is not null then 'holder' else 'asker' end)`);
    expect(q).toContain(`else fsr.status = 'open' and (case when fi.data ->> 'offer' is not null then fsr.asker_user_id else fsr.holder_user_id end) = fi.user_id and fsr.created_at >`);
  });

  it("keeps an ANSWER to the reader's own ask while that ask still holds the answer it reports and is not cleared, the reader as asker", () => {
    expect(q).toContain(`then fsr.status = fi.data ->> 'answer' and (case when fi.data ->> 'offer' is not null then fsr.holder_user_id else fsr.asker_user_id end) = fi.user_id and (fi.data ->> 'offer' is not null or fsr.asker_cleared_at is null) else`);
  });

  it("keeps a spares ask while it is the pair's current ask, open with no grant yet (a pod share answers it) or answered by a share that stands; a granted while that share stands (Social R3 addendum A2)", () => {
    expect(q).toContain(`and (fi.kind <> 'spare-share' or (case when fi.data ->> 'event' = 'ask' then exists ( select 1 from "spare_share_asks" fsa where fsa.asker_user_id = fi.friend_user_id and fsa.sharer_user_id = fi.user_id and fsa.ask_id::text = fi.data ->> 'ask' and ((fsa.closed_at is null and not (exists (`);
    expect(q).toContain(`"pod_spare_shares"`);
    expect(q).toContain(`when fi.data ->> 'event' = 'granted' then exists ( select 1 from "friend_spare_shares" fss where fss.user_id = fi.friend_user_id and fss.friend_user_id = fi.user_id) else false end))`);
  });

  it("keeps a trade item only while its event still stands, the reader a party and the item's friend the other party (friend trades PR 2)", () => {
    // Compared as text, never cast: a malformed row reads as not standing instead of failing the whole feed.
    expect(q).toContain(`and (fi.kind <> 'trade' or exists ( select 1 from "trades" ft where ft.id::text = fi.data ->> 'trade' and (ft.proposer_user_id = fi.user_id or ft.recipient_user_id = fi.user_id) and fi.friend_user_id = (case when ft.proposer_user_id = fi.user_id then ft.recipient_user_id else ft.proposer_user_id end)`);
    // An offer or counter: open, on the round the item names, offered by the other party, inside its fourteen days.
    expect(q).toContain(`then ft.status = 'open' and ft.round::text = fi.data ->> 'round' and ft.offered_by_user_id <> fi.user_id and ft.created_at > $5::timestamptz`);
    expect(q).toContain(`when fi.data ->> 'event' = 'accept' then ft.status in ('accepted', 'traded') when fi.data ->> 'event' = 'decline' then ft.status = 'declined' else false end`);
    expect(q).not.toMatch(/fi\.data ->> 'trade'\)::uuid|fi\.data ->> 'round'\)::int/);
  });

  it("re-joins the live spare grant for a trade match: the friendship, then spares.ts' own grant (a direct share, or a pod share with both in that pod)", () => {
    expect(q).toContain(`(fi.kind = 'trade-match' and exists ( select 1 from "friend_links" gl where gl.user_id = fi.user_id and gl.friend_user_id = fi.friend_user_id and (exists (select 1 from "friend_spare_shares" ds where ds.user_id = gl.friend_user_id and ds.friend_user_id = gl.user_id) or exists (select 1 from "pod_spare_shares" gs join "pod_members" gf on gf.pod_id = gs.pod_id and gf.user_id = gs.user_id join "pod_members" gv on gv.pod_id = gs.pod_id and gv.user_id = gl.user_id join "pods" gp on gp.id = gs.pod_id where gs.user_id = gl.friend_user_id)))`);
  });

  it("drops a trade match once the friend keeps that card back: a not-exists on spare_keep, aliased and qualified", () => {
    expect(q).toContain(`where gs.user_id = gl.friend_user_id))) and not exists ( select 1 from "spare_keep" sk where sk.user_id = fi.friend_user_id and sk.oracle_id = fi.oracle_id)`);
  });

  it("drops a trade match once the reader no longer wants the card: neither side of their own wishlist still stands", () => {
    expect(q).toContain(`and exists ( select 1 from (select coalesce(uh.user_id, us.user_id) as user_id`);
    expect(q).toContain(`from "wishlist_items" hw where hw.user_id in (select fi.user_id) and hw.oracle_id = fi.oracle_id`);
    expect(q).toContain(`from "wishlist_synced" sw where sw.user_id in (select fi.user_id) and sw.oracle_id = fi.oracle_id`);
  });

  it("drops a trade match once every copy the friend can spare is promised, and keeps one with no spare count yet", () => {
    expect(q).toContain(`and (fi.data ->> 'spare' is null or (fi.data ->> 'spare')::int > (select coalesce(sum(cc.copies), 0) from (`);
    expect(q).toContain(`where csr.holder_user_id = fi.friend_user_id and csr.status = 'yes' and csr.asker_cleared_at is null`);
    expect(q).toContain(`where ttr.status = 'accepted' and (ttr.proposer_user_id = fi.friend_user_id or ttr.recipient_user_id = fi.friend_user_id)`);
    expect(q).toContain(`cc where cc.oracle_id = fi.oracle_id)`);
  });

  it("holds any other friend-naming row to the friendship, and a row naming no friend to nothing", () => {
    expect(q).toContain(`or (fi.kind <> 'trade-match' and exists ( select 1 from "friend_links" gl where gl.user_id = fi.user_id and gl.friend_user_id = fi.friend_user_id))`);
    expect(q).toContain("(fi.friend_user_id is null or (sp.public_id is not null and (");
  });

  it("names the friend by public id and display name, never the Clerk id", () => {
    expect(q).toContain("sp.public_id::text as friend_public_id, sp.display_name as friend_name");
    expect(q).not.toMatch(/fi\.friend_user_id as/);
  });

  it("types every column as the catalog branches do, so the union matches (a uuid against null::text is refused)", () => {
    expect(q).toContain("sp.public_id::text as friend_public_id");
    expect(q).not.toMatch(/sp\.public_id as/);
  });
});
