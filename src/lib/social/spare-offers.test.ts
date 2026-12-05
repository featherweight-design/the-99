import { PgDialect } from "drizzle-orm/pg-core";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { spareRequests } from "../../db/schema";
import { acceptedOffersQuery, acceptedTradeCardsQuery, answerOfferQuery, incomingOffersQuery, offerCopies, offererQuery, offerRefusal, withdrawOfferQuery } from "./spare-offers";
import {
  answerAskerQuery, answerQuery, clearQuery, incomingAsksQuery, myAsksQuery, waitingAsksCountQuery, withdrawQuery,
  unseenAnswersCountQuery, markAnswerSeenQuery, withdrawForInsteadQuery,
} from "./spare-requests";
import { hiddenHistoryCountQuery, requestHistoryQuery } from "./request-history";
import { dismissQuery } from "./feed-dismiss";
import { answeredRequestIdQuery } from "./your-requests";

const NOW = new Date("2026-11-22T12:00:00Z");
const ID = "44444444-4444-4444-8444-444444444444";
const render = (q: Parameters<PgDialect["sqlToQuery"]>[0]) => new PgDialect().sqlToQuery(q).sql;

describe("offerCopies", () => {
  it("is min(spare, still wanted), at least 1", () => {
    expect(offerCopies(3, 2)).toBe(2);
    expect(offerCopies(1, 4)).toBe(1);
    expect(offerCopies(5, 0)).toBe(1);
  });
});

describe("the offer statements", () => {
  it("name the holder-initiated direction and qualify their aliases", () => {
    for (const q of [withdrawOfferQuery("o", ID, NOW), offererQuery("w", ID), answerOfferQuery("w", ID, "yes", NOW)]) {
      expect(render(q)).toContain("initiated_by = 'holder'");
    }
    expect(render(withdrawOfferQuery("o", ID, NOW))).toContain("wor.holder_user_id = $");
    expect(render(answerOfferQuery("w", ID, "no", NOW))).toContain("aor.asker_user_id = $");
  });
});

describe("every ask statement leaves offers alone", () => {
  it("filters initiated_by = 'asker'", () => {
    const asks = [
      answerAskerQuery("h", ID), answerQuery("h", ID, "yes", NOW), incomingAsksQuery("h", NOW), waitingAsksCountQuery("h", NOW),
      myAsksQuery("a", NOW), withdrawQuery("a", ID, NOW), clearQuery("a", ID, NOW), unseenAnswersCountQuery("a", NOW),
      markAnswerSeenQuery("a", ID, NOW), withdrawForInsteadQuery("a", ID, ID, "h", NOW), requestHistoryQuery("a", "asked", null),
      requestHistoryQuery("a", "received", null), hiddenHistoryCountQuery("a"), dismissQuery("h", { kind: "ask", requestId: ID }),
      answeredRequestIdQuery("a", ID),
    ];
    for (const q of asks) expect(render(q)).toContain("initiated_by = 'asker'");
  });
});

describe("E1: the one-open index spans both directions", () => {
  it("stays (asker, card) where open, so an offer collides with the wanter's own ask", () => {
    const idx = getTableConfig(spareRequests).indexes.find((i) => i.config.name === "spare_requests_one_open");
    expect(idx?.config.unique).toBe(true);
    expect(idx?.config.columns.map((c) => ("name" in c ? c.name : ""))).toEqual(["asker_user_id", "oracle_id"]);
    expect(idx?.config.where).toBeDefined();
  });
});

describe("offerRefusal keeps a friend's other requests private", () => {
  const row = (over: Record<string, unknown>) => ({
    holderUserId: "me", status: "open" as const, createdAt: NOW, answeredAt: null, initiatedBy: "holder" as const, ...over,
  });
  it("an open request with someone else reads not-spare, never asked", () => {
    expect(offerRefusal([row({ holderUserId: "other" })], "me", NOW)).toBe("not-spare");
    expect(offerRefusal([row({ holderUserId: "other", initiatedBy: "asker" })], "me", NOW)).toBe("not-spare");
  });
  it("the offerer's own open offer reads asked", () => {
    expect(offerRefusal([row({})], "me", NOW)).toBe("asked");
  });
  it("a No to this offerer inside the cooldown reads declined; nothing open and no No is clear", () => {
    expect(offerRefusal([row({ status: "no", answeredAt: NOW })], "me", NOW)).toBe("declined");
    expect(offerRefusal([], "me", NOW)).toBeNull();
  });
});

describe("incomingOffersQuery", () => {
  const q = render(incomingOffersQuery("wanter", NOW)).replace(/\s+/g, " ");
  it("reads the reader as the asker of holder-initiated, open, unexpired rows through the live friendship", () => {
    expect(q).toContain(`where ior.asker_user_id = $`);
    expect(q).toContain(`and ior.initiated_by = 'holder' and ior.status = 'open'`);
    expect(q).toContain(`join "friend_links" ifl on ifl.user_id = ior.asker_user_id and ifl.friend_user_id = ior.holder_user_id`);
  });
  it("qualifies the wishlist subquery on the alias and leaves out a hidden offer", () => {
    // Both sides of the asker's wishlist (cart on your wishlist), each correlated on the offer row's alias.
    expect(q).toContain(`from "wishlist_items" hw where hw.user_id in (select ior.asker_user_id) and hw.oracle_id = ior.oracle_id`);
    expect(q).toContain(`from "wishlist_synced" sw where sw.user_id in (select ior.asker_user_id) and sw.oracle_id = ior.oracle_id`);
    expect(q).toContain(`(select max(iw.quantity) from (select coalesce(uh.user_id, us.user_id)`);
    expect(q).toContain(`idd.user_id = ior.asker_user_id and idd.key = 'ask:' || ior.id::text`);
  });
});

describe("acceptedOffersQuery (the wanter's side of an accepted offer)", () => {
  const q = acceptedOffersQuery("viewer", [ID]).toSQL();
  it("reads the viewer as the asker of a holder-initiated Yes that is not cleared", () => {
    expect(q.sql).toContain('"spare_requests"."asker_user_id" = $');
    expect(q.sql).toContain('"spare_requests"."initiated_by" = $');
    expect(q.sql).toContain('"spare_requests"."status" = $');
    expect(q.sql).toContain('"spare_requests"."asker_cleared_at" is null');
    expect(q.params).toEqual(expect.arrayContaining(["viewer", "holder", "yes", ID]));
  });
  it("joins the viewer's own friendship row to the holder in the same statement", () => {
    expect(q.sql).toContain('"friend_links"."user_id" = $');
    expect(q.sql).toContain('"friend_links"."friend_user_id" = "spare_requests"."holder_user_id"');
  });
});

describe("acceptedTradeCardsQuery (one-sided confirm)", () => {
  const q = new PgDialect().sqlToQuery(acceptedTradeCardsQuery("user_v", "4b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", ["5c7a1d3e-1111-4111-8111-111111111111"])).sql.replace(/\s+/g, " ");

  it("holds the giver's cards on an accepted trade only until the giver's own side confirms", () => {
    expect(q).toContain("atr.status = 'accepted'");
    expect(q).toMatch(/and \(case when atr\.proposer_user_id = \$\d+ then atr\.proposer_confirmed_at else atr\.recipient_confirmed_at end\) is null/);
  });
});
