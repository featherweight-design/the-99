// Friend trades' reads (PR 4): every statement names the viewer as a party AND joins the live friendship to the other
// party in the same statement, every column is qualified by its alias, and the sheet hands back the round's
// `offered_at` at millisecond precision, the `seenAt` a counter and an answer compare against.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: { execute: vi.fn() } }));
vi.mock("./spares", () => ({ loadCommittedCopies: vi.fn(async () => ({})), loadFriendSpares: vi.fn(async () => []), loadFriendSpareList: vi.fn() }));
vi.mock("./held-prints", async (orig) => ({ ...(await orig<typeof import("./held-prints")>()), loadHeldPrints: vi.fn(async () => new Map()) }));
vi.mock("./access", () => ({ resolveFriend: vi.fn(), loadFriend: vi.fn() }));
vi.mock("../decks/price-query", () => ({ loadPrices: vi.fn() }));
vi.mock("../decks/deck-need", () => ({ loadDecksNeeding: vi.fn(async () => ({ byCard: {}, decks: [] })) }));
vi.mock("./spare-requests", async (orig) => ({ ...(await orig<typeof import("./spare-requests")>()), readShownAsks: vi.fn(async () => []), deriveMyAsks: vi.fn(() => []) }));

import { db } from "../../db";
import { loadPrices } from "../decks/price-query";
import { isThirdPartyName } from "../person-name/brand";
import { loadDecksNeeding } from "../decks/deck-need";
import { loadFriend, resolveFriend } from "./access";
import { loadHeldPrints } from "./held-prints";
import { loadCommittedCopies, loadFriendSpareList, loadFriendSpares } from "./spares";
import { deriveMyAsks, readShownAsks } from "./spare-requests";
import { MAX_SPARES_BATCH } from "./client-rules";
import {
  loadOfferedTo, loadOwnSparesFor, loadTradeMarks, loadWishlistTrade, tradeMarksQuery, tradeYoursLiveQuery, loadPromisedTo, promisedToQuery, loadTrade, loadTradeSheet, loadTradeRows, loadTradesWith, offeredToQuery, tradeRowsQuery, tradesWaitingQuery, tradesWaitingWith,
  tradePrices, tradePricesOf, tradeViewCardsQuery, tradeViewQuery,
} from "./trade-reads";
import { tradeOpenFloor } from "./trade-rules";
import { ownPublicIdQuery } from "./trades";

const NOW = new Date("2026-11-27T12:00:00Z");
const T = "2b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const A = "0b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const B = "1b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const C = "3b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const PF = "6b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const PV = "5b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
const SEEN = "2026-11-26T09:30:00.123Z";

const render = (q: SQL) => {
  const { sql, params } = new PgDialect().sqlToQuery(q);
  return { q: sql.replace(/\s+/g, " "), params };
};
const exec = vi.mocked(db.execute);
const rows = (r: unknown[]) => ({ rows: r }) as never;

/** The statement reads only the viewer's trades, through the live friendship to the other party. */
function expectScoped(q: string, t: string, fl: string) {
  expect(q).toContain(`(${t}.proposer_user_id = $`);
  expect(q).toContain(`or ${t}.recipient_user_id = $`);
  expect(q).toMatch(new RegExp(`join "friend_links" ${fl} on ${fl}\\.user_id = \\$\\d+ and ${fl}\\.friend_user_id = case when ${t}\\.proposer_user_id = \\$\\d+ then ${t}\\.recipient_user_id else ${t}\\.proposer_user_id end`));
}

const head = (over: Record<string, unknown> = {}) => ({
  id: T, status: "open", round: 1, proposer_user_id: "v", recipient_user_id: "f", created_at: "2026-11-26T09:30:00.123Z",
  ended_by_user_id: null, proposer_marked_at: null, recipient_marked_at: null, from_request_id: null,
  offered_at: SEEN, friend_user_id: "f", public_id: PF, display_name: "Colin",
  commander_oracle_id: null, commander_name: null, commander_art: null, own_public_id: PV, ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  // Every card still spare by default: the viewer ("v") sees the friend's, the friend ("f") sees the viewer's.
  vi.mocked(loadFriendSpares).mockImplementation(async (receiver, ids) =>
    ids.map((id) => ({ oracleId: id, spare: 1, friend: { publicId: receiver === "v" ? PF : PV } })) as never);
  vi.mocked(loadCommittedCopies).mockResolvedValue({});
  vi.mocked(loadHeldPrints).mockResolvedValue(new Map());
  vi.mocked(loadPrices).mockResolvedValue({ prices: new Map(), newestAsOf: null } as never);
  vi.mocked(loadDecksNeeding).mockResolvedValue({ byCard: {}, decks: [] });
});

describe("the statements", () => {
  it("reads the sheet's head through the party and the friendship, offered_at to the millisecond", () => {
    const { q, params } = render(tradeViewQuery("v", T));
    expectScoped(q, "vtr", "vfl");
    expect(q).toContain(`to_char(date_trunc('milliseconds', vrd.offered_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as offered_at`);
    expect(q).toContain("join \"trade_rounds\" vrd on vrd.trade_id = vtr.id and vrd.round = vtr.round");
    expect(q).toContain("left join \"trade_rounds\" vpr on vpr.trade_id = vtr.id and vpr.round = vtr.round - 1");
    expect(q).toContain("vpr.offered_at as previous_at");
    expect(q).toContain("join \"social_profiles\" vfp on vfp.user_id = vfl.friend_user_id");
    expect(q).toContain("vfp.public_id::text as public_id");
    expect(q).toContain("where vtr.id = $");
    expect(params).toContain(T);
  });

  it("reads the cards again through the party and the friendship, the current and previous rounds only", () => {
    const { q } = render(tradeViewCardsQuery("v", T));
    expect(q).toContain("ctc.round in (ctr.round, ctr.round - 1)");
    expect(q).toContain("cc.type_line");
    expect(q).toContain("(ctr.proposer_user_id = $");
    expect(q).toMatch(/exists \(select 1 from "friend_links" cfl where cfl\.user_id = \$\d+ and cfl\.friend_user_id = case when ctr\.proposer_user_id/);
  });

  it("lists only the viewer's uncleared trades, the current round's cards aliased in the subquery", () => {
    const { q, params } = render(tradeRowsQuery("v", null, NOW));
    expectScoped(q, "ltr", "lfl");
    expect(q).toContain("(case when ltr.proposer_user_id = $");
    expect(q).toContain("then ltr.proposer_cleared_at else ltr.recipient_cleared_at end) is null");
    expect(q).toContain("where ltc.trade_id = ltr.id and ltc.round = ltr.round");
    expect(q).not.toContain("lfp.public_id = $");
    expect(params.at(-1)).toBe(200);
    // Live trades sort ahead of ended ones, so the 200 cap never drops a trade still waiting on someone.
    expect(q).toContain("order by (ltr.status = 'accepted' or (ltr.status = 'open' and ltr.created_at > $");
    expect(params).toContain(tradeOpenFloor(NOW).toISOString());
    expect(render(tradeRowsQuery("v", PF, NOW)).q).toContain("and lfp.public_id = $");
  });

  it("finds the viewer's own side of open, unexpired trades for the picker's already-offered mark", () => {
    const { q, params } = render(offeredToQuery("v", [A, B], NOW));
    expectScoped(q, "otr", "ofl");
    expect(q).toContain("otr.status = 'open' and otr.created_at > $");
    expect(q).toContain("otc.side = (case when otr.proposer_user_id = $");
    expect(q).toMatch(/otc\.oracle_id in \(\$\d+::uuid, \$\d+::uuid\)/);
    expect(params).toContain(tradeOpenFloor(NOW).toISOString());
  });

  it("finds the viewer's own Yes rows per card, each through the live friendship to its asker", () => {
    const { q, params } = render(promisedToQuery("v", [A, B]));
    expect(q).toMatch(/join "friend_links" pfl on pfl\.user_id = \$\d+ and pfl\.friend_user_id = psr\.asker_user_id/);
    expect(q).toMatch(/where psr\.holder_user_id = \$\d+ and psr\.status = 'yes' and psr\.asker_cleared_at is null/);
    expect(q).toMatch(/psr\.oracle_id in \(\$\d+::uuid, \$\d+::uuid\)/);
    // Every column is qualified: Drizzle drops the table name in a single-table projection.
    expect(q).not.toMatch(/[ (]"?(oracle_id|copies|answered_at|created_at)"? /);
    expect(q).not.toContain("asker_user_id as");
    expect(params.filter((x) => x === "v")).toHaveLength(2);
  });

  it("reads the strip's waiting facts through the friendship", () => {
    const { q } = render(tradesWaitingQuery("v"));
    expectScoped(q, "wtr", "wfl");
    // Traded counts too: a reader's own unconfirmed Traded row waits on them (one-sided confirm).
    expect(q).toContain("wtr.status in ('open', 'accepted', 'traded')");
  });
});

describe("loadTrade", () => {
  it("refuses a malformed id before any read", async () => {
    expect(await loadTrade("v", "nope", "manapool", NOW)).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });

  it("is null for a trade with another friend than the page's, before the cards are read", async () => {
    exec.mockResolvedValueOnce(rows([head()]));
    expect(await loadTrade("v", T, "manapool", NOW, PV)).toBeNull();
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it("is null for a trade the viewer cannot reach", async () => {
    exec.mockResolvedValueOnce(rows([]));
    expect(await loadTrade("v", T, "manapool", NOW)).toBeNull();
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it("hands back the round's offered_at as seenAt, the sides from the viewer's seat, and what they may press", async () => {
    exec.mockResolvedValueOnce(rows([head({ round: 2, recipient_user_id: "v", proposer_user_id: "f", previous_at: "2026-11-24T10:00:00Z" })]));
    exec.mockResolvedValueOnce(rows([
      { round: 1, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: null },
      { round: 1, side: "recipient", oracle_id: C, name: "Cultivate", image_uri: null },
      { round: 2, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: null },
      { round: 2, side: "recipient", oracle_id: B, name: "Brainstorm", image_uri: "b.jpg", type_line: "Instant", color_identity: ["U"], cmc: 1 },
    ]));
    const view = await loadTrade("v", T, "manapool", NOW);
    expect(view?.offeredAt).toBe(SEEN);
    expect(view?.previousAt?.toISOString()).toBe("2026-11-24T10:00:00.000Z");
    expect(view?.tradedAt).toBeNull();
    // Round 2 is the recipient's (the viewer's) own counter.
    expect(view?.state).toBe("yours");
    expect(view?.cards.yours).toEqual([{ oracleId: B, name: "Brainstorm", imageUri: "b.jpg", typeLine: "Instant", colorIdentity: ["U"], cmc: 1 }]);
    expect(view?.cards.theirs.map((c) => c.oracleId)).toEqual([A]);
    expect(view?.cards.previous?.yours.map((c) => c.oracleId)).toEqual([C]);
    expect(view?.can.withdraw).toBe(true);
    expect(view?.can.accept).toBe(false);
    expect(view?.friend.publicId).toBe(PF);
    expect(isThirdPartyName(view?.friend.displayName)).toBe(true);
    expect(JSON.stringify(view)).not.toContain('"f"');
  });

  it("hands the reader's own mark time as markedAt and no tradedAt while the friend has not marked", async () => {
    exec.mockResolvedValueOnce(rows([head({ status: "accepted", proposer_user_id: "v", recipient_user_id: "f", proposer_marked_at: "2026-11-25T08:00:00Z" })]));
    exec.mockResolvedValueOnce(rows([{ round: 1, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: null }]));
    const view = await loadTrade("v", T, "manapool", NOW);
    expect(view?.markedAt?.toISOString()).toBe("2026-11-25T08:00:00.000Z");
    expect(view?.tradedAt).toBeNull();
  });

  it("marks the cards no longer spare, each as its receiver sees it, and holds Yes", async () => {
    exec.mockResolvedValueOnce(rows([head({ proposer_user_id: "f", recipient_user_id: "v" })]));
    exec.mockResolvedValueOnce(rows([
      { round: 1, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: null },
      { round: 1, side: "recipient", oracle_id: B, name: "Brainstorm", image_uri: null },
    ]));
    // The viewer still sees B as their own spare from the friend's seat; A is gone from the friend.
    vi.mocked(loadFriendSpares).mockImplementation(async (receiver) =>
      (receiver === "f" ? [{ oracleId: B, spare: 1, friend: { publicId: PV } }] : []) as never);
    const view = await loadTrade("v", T, "manapool", NOW);
    expect(view?.gone).toEqual([A]);
    expect(view?.state).toBe("look");
    expect(view?.can.accept).toBe(false);
    expect(view?.can.decline).toBe(true);
  });

  it("draws the printing on the trade at its own price, and says when its owner has another to spare", async () => {
    const SF = "8b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
    exec.mockResolvedValueOnce(rows([head({ proposer_user_id: "f", recipient_user_id: "v" })]));
    exec.mockResolvedValueOnce(rows([
      { round: 1, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: "cmm.jpg", set_code: "cmm", collector_number: "5", finish: "foil", scryfall_id: SF, set_name: "Commander Masters" },
      { round: 1, side: "recipient", oracle_id: B, name: "Brainstorm", image_uri: null },
    ]));
    vi.mocked(loadHeldPrints).mockImplementation(async (_v, _h, ids) =>
      new Map(ids.map((id) => [id, [{ key: "mh2|1|nonfoil", setCode: "mh2", setName: "MH2", number: "1", finish: "nonfoil" as const, imageUri: null, scryfallId: null, kept: false }]])));
    vi.mocked(loadPrices).mockResolvedValue({ prices: new Map(), newestAsOf: null, named: new Map() } as never);
    const view = await loadTrade("v", T, "manapool", NOW);
    expect(view?.cards.theirs[0]).toMatchObject({ print: { setCode: "cmm", setName: "Commander Masters", number: "5", finish: "foil" }, cents: null, another: true });
    expect(view?.gone).toEqual([A]);
    expect(view?.cards.yours[0]).not.toHaveProperty("print");
    expect(vi.mocked(loadPrices).mock.calls[0]).toEqual([[A, B], [], [SF], "manapool"]);
  });

  it("reads no spares for an ended trade, and draws bare totals when prices fail", async () => {
    exec.mockResolvedValueOnce(rows([head({ status: "declined", ended_by_user_id: "f" })]));
    exec.mockResolvedValueOnce(rows([{ round: 1, side: "proposer", oracle_id: A, name: "Arcane Signet", image_uri: null }]));
    vi.mocked(loadPrices).mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const view = await loadTrade("v", T, "manapool", NOW);
    expect(view?.state).toBe("ended");
    expect(view?.prices).toEqual({ store: "manapool", cents: {}, dated: null });
    expect(loadFriendSpares).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

const listRow = (over: Record<string, unknown> = {}) => ({
  id: T, status: "open", round: 1, proposer_user_id: "f", recipient_user_id: "v", created_at: "2026-11-26T09:30:00Z",
  ended_by_user_id: null, proposer_marked_at: null, recipient_marked_at: null, at: "2026-11-26T09:30:00Z",
  cards: [{ side: "proposer", oracle_id: A, name: "Arcane Signet" }, { side: "recipient", oracle_id: B, name: "Brainstorm" }],
  friend_user_id: "f", public_id: PF, display_name: "Colin", commander_oracle_id: null, commander_name: null, commander_art: null,
  ...over,
});

describe("the rows", () => {
  it("sorts what waits on the reader first and names the cards from the reader's seat", async () => {
    const mine = "7b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b";
    exec.mockResolvedValueOnce(rows([
      listRow({ id: mine, proposer_user_id: "v", recipient_user_id: "f", at: "2026-11-27T09:00:00Z" }),
      listRow(),
    ]));
    exec.mockResolvedValueOnce(rows([{ public_id: PV }]));
    const { rows: out, rest, restWaiting } = await loadTradeRows("v", { limit: 1 }, NOW);
    expect(out.map((r) => r.id)).toEqual([T]);
    expect(out[0].row.state).toBe("offer");
    expect(out[0].theirs).toEqual(["Arcane Signet"]);
    expect(out[0].yours).toEqual(["Brainstorm"]);
    expect(rest).toBe(1);
    expect(restWaiting).toBe(0);
  });

  it("holds a new trade with a friend while the reader's own offer to them waits (Q10)", async () => {
    exec.mockResolvedValueOnce(rows([listRow({ proposer_user_id: "v", recipient_user_id: "f" })]));
    exec.mockResolvedValueOnce(rows([{ public_id: PV }]));
    const out = await loadTradesWith("v", PF, NOW);
    expect(out.held).toBe(true);
    expect(out.waiting).toBe(false);
  });

  it("refuses a malformed friend id before any read", async () => {
    expect(await loadTradesWith("v", "x", NOW)).toEqual({ rows: [], held: false, waiting: false });
    expect(exec).not.toHaveBeenCalled();
  });
});

describe("loadOfferedTo", () => {
  it("groups the open offers per card, and reads nothing for no valid ids", async () => {
    expect(await loadOfferedTo("v", ["nope"], NOW)).toEqual({});
    expect(exec).not.toHaveBeenCalled();
    exec.mockResolvedValueOnce(rows([
      { oracle_id: A, trade_id: T, created_at: "2026-11-25T12:00:00Z", public_id: PF, display_name: "Colin", commander_oracle_id: null, commander_name: null, commander_art: null, friend_user_id: "f" },
    ]));
    const out = await loadOfferedTo("v", [A, A], NOW);
    expect(out[A]).toHaveLength(1);
    expect(out[A][0].daysLeft).toBe(12);
    expect(JSON.stringify(out)).not.toContain('"f"');
  });
});

describe("loadPromisedTo", () => {
  it("groups the Yes rows per card with the day as ISO, names a third party, and reads nothing for no valid ids", async () => {
    expect(await loadPromisedTo("v", ["nope"])).toEqual({});
    expect(exec).not.toHaveBeenCalled();
    exec.mockResolvedValueOnce(rows([
      { oracle_id: A, request_id: T, at: "2026-11-26T09:30:00.123Z", public_id: PF, display_name: "Colin", commander_oracle_id: null, commander_name: null, commander_art: null, friend_user_id: "f" },
    ]));
    const out = await loadPromisedTo("v", [A, A]);
    expect(out[A]).toHaveLength(1);
    expect(out[A][0]).toMatchObject({ requestId: T, at: "2026-11-26T09:30:00.123Z" });
    expect(isThirdPartyName(out[A][0].friend.displayName)).toBe(true);
    expect(JSON.stringify(out)).not.toContain('"f"');
  });
});

describe("tradesWaitingWith", () => {
  it("names the friends whose trade waits on the reader", async () => {
    exec.mockResolvedValueOnce(rows([
      { ...listRow(), public_id: PF },
      { ...listRow({ proposer_user_id: "v", recipient_user_id: "f" }), public_id: PV },
    ]));
    expect(await tradesWaitingWith("v", NOW)).toEqual(new Set([PF]));
  });
});

describe("loadOwnSparesFor", () => {
  it("reads nothing for someone who is not a friend", async () => {
    vi.mocked(resolveFriend).mockResolvedValue(null);
    expect(await loadOwnSparesFor("v", PF)).toBeNull();
    expect(exec).not.toHaveBeenCalled();
    expect(loadFriendSpareList).not.toHaveBeenCalled();
  });

  it("answers null, not no spares, while the friend cannot see them", async () => {
    vi.mocked(resolveFriend).mockResolvedValue("f");
    exec.mockResolvedValueOnce(rows([{ public_id: PV }]));
    vi.mocked(loadFriendSpareList).mockResolvedValue(null);
    expect(await loadOwnSparesFor("v", PF)).toBeNull();
  });

  it("reads the reader's spares as the friend sees them, with the friend's wishlist", async () => {
    vi.mocked(resolveFriend).mockResolvedValue("f");
    exec.mockResolvedValueOnce(rows([{ public_id: PV }]));
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [{ oracleId: A }] } as never);
    expect(await loadOwnSparesFor("v", PF)).toEqual([{ oracleId: A }]);
    // `seen`: any other read would send the reader cards only the friend's hidden decks need, or when and how their lines came to be.
    expect(loadFriendSpareList).toHaveBeenCalledWith("f", PV, true, "seen");
  });
});

describe("trade prices", () => {
  const asOf = new Date("2026-11-27T06:00:00Z");
  const read = {
    prices: new Map([[A, { cents: 150, foilCents: null, etchedCents: null, asOf }]]),
    newestAsOf: asOf,
  } as never;

  it("draws each id's figure from one read, null where the read has none, and the read's date", () => {
    const out = tradePricesOf(read, [A, B], "manapool", NOW);
    expect(out.store).toBe("manapool");
    expect(out.cents).toEqual({ [A]: 150, [B]: null });
    expect(out.dated).toEqual(expect.objectContaining({ behind: false }));
  });

  it("reads prices once for the ids and maps them the same way", async () => {
    vi.mocked(loadPrices).mockResolvedValue(read);
    expect(await tradePrices([A], "manapool", NOW)).toEqual(tradePricesOf(read, [A], "manapool", NOW));
    expect(loadPrices).toHaveBeenCalledTimes(1);
  });
});

describe("loadTradeSheet", () => {
  beforeEach(() => {
    exec.mockReset();
    vi.mocked(loadFriend).mockReset();
    vi.mocked(loadFriendSpareList).mockReset();
  });

  it("reads nothing for a malformed id, and nothing past the friendship for a public id that is not the viewer's friend", async () => {
    expect(await loadTradeSheet("viewer", "not-a-uuid", "manapool", NOW)).toBeNull();
    expect(loadFriend).not.toHaveBeenCalled();
    vi.mocked(loadFriend).mockResolvedValue(null);
    expect(await loadTradeSheet("viewer", PF, "manapool", NOW)).toBeNull();
    expect(loadFriend).toHaveBeenCalledWith("viewer", PF);
    expect(loadFriendSpareList).not.toHaveBeenCalled();
    expect(exec).not.toHaveBeenCalled();
  });
  it("asks for the reader's own wishlist lines on the friend's spares only, never the friend's on the reader's", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    vi.mocked(resolveFriend).mockResolvedValue("f");
    // Answered by statement, not by call order: the reads run side by side.
    const own = render(ownPublicIdQuery("v")).q;
    exec.mockImplementation((async (q: SQL) => rows(render(q).q === own ? [{ public_id: PV }] : [])) as never);
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [] } as never);
    await loadTradeSheet("v", PF, "manapool", NOW);
    expect(vi.mocked(loadFriendSpareList).mock.calls).toHaveLength(2);
    expect(vi.mocked(loadFriendSpareList).mock.calls).toEqual(expect.arrayContaining([["v", PF, true, "lines"], ["f", PV, true, "seen"]]));
  });
  it("joins the friend's spares to the reader's deck need and orders them wishlist, then deck, then name", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    exec.mockResolvedValue(rows([]));
    const spare = (oracleId: string, name: string, onWishlist = false) => ({ oracleId, name, onWishlist, spare: 1, committed: 0, committedToReader: 0 });
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [spare(A, "Plain"), spare(B, "Deck card"), spare(C, "Wish card", true)] } as never);
    const [ELVES, WIZARDS] = [{ id: "d1", name: "Elves" }, { id: "d2", name: "Wizards" }];
    vi.mocked(loadDecksNeeding).mockResolvedValue({ byCard: { [B]: [ELVES, WIZARDS] }, decks: [ELVES, WIZARDS] });
    const sheet = await loadTradeSheet("viewer", PF, "manapool", NOW);
    expect(loadDecksNeeding).toHaveBeenCalledWith("viewer");
    // The picker's Wanted groups: which decks each card is for, and the order the decks come in.
    expect(sheet?.decks).toEqual([ELVES, WIZARDS]);
    expect(sheet?.theirSpares.map((l) => l.decks)).toEqual([[], [ELVES, WIZARDS], []]);
    expect(sheet?.theirSpares.map((l) => [l.name, l.deckNeed])).toEqual([["Wish card", 0], ["Deck card", 2], ["Plain", 0]]);
  });

  it("reads no deck need for a friend with no spares", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    exec.mockResolvedValue(rows([]));
    vi.mocked(loadDecksNeeding).mockClear();
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [] } as never);
    expect((await loadTradeSheet("viewer", PF, "manapool", NOW))?.theirSpares).toEqual([]);
    expect(loadDecksNeeding).not.toHaveBeenCalled();
  });

  it("carries the reader's open asks to THIS friend, by card, with the copies asked for (addendum C6)", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    exec.mockResolvedValue(rows([]));
    const spare = (oracleId: string) => ({ oracleId, name: oracleId, onWishlist: false, spare: 3, committed: 0, committedToReader: 0 });
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [spare(A), spare(B), spare(C), spare(T)] } as never);
    const ask = (oracleId: string, holder: string, state: string, copies = 1) => ({ oracleId, holder: { publicId: holder }, state, copies });
    const stored = [{ r: "stored" }];
    vi.mocked(readShownAsks).mockResolvedValue(stored as never);
    vi.mocked(deriveMyAsks).mockReturnValue([
      ask(A, PF, "open", 2),
      // An open ask held by another friend: one ask per card, so it is not this friend's.
      ask(B, PV, "open"),
      ask(B, PF, "expired"),
      // Answered: Accepted is the friend's committed copies, never an ask.
      ask(C, PF, "yes"),
      // Unavailable is still an open ask (the Spares tab's `isOpen`).
      ask(T, PF, "unavailable"),
    ] as never);
    const sheet = await loadTradeSheet("viewer", PF, "manapool", NOW);
    // The reader's own asks, for the friend's cards (the order is the picker's, not this test's).
    const [asker, at, opts] = vi.mocked(readShownAsks).mock.calls[0];
    expect([asker, at, opts?.keepClearedDeclines, [...(opts?.oracleIds ?? [])].sort()]).toEqual(["viewer", NOW, true, [A, B, C, T].sort()]);
    // No live offers read: open and unavailable both read open, so the derivation gets none.
    const [given, , offered] = vi.mocked(deriveMyAsks).mock.calls[0];
    expect([given, [...offered]]).toEqual([stored, []]);
    expect(sheet?.asked).toEqual({ [A]: 2, [T]: 1 });
  });

  it("reads the asks in batches the asks route takes (MAX_SPARES_BATCH cards)", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    exec.mockResolvedValue(rows([]));
    const ids = Array.from({ length: MAX_SPARES_BATCH + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: ids.map((oracleId) => ({ oracleId, name: oracleId, onWishlist: false, spare: 1, committed: 0, committedToReader: 0 })) } as never);
    vi.mocked(readShownAsks).mockClear();
    await loadTradeSheet("viewer", PF, "manapool", NOW);
    expect(vi.mocked(readShownAsks).mock.calls.map(([, , o]) => o?.oracleIds?.length)).toEqual([MAX_SPARES_BATCH, 1]);
  });

  it("asks nothing about asks for a friend with no spares", async () => {
    vi.mocked(loadFriend).mockResolvedValue({ publicId: PF, displayName: "Colin", commander: null } as never);
    exec.mockResolvedValue(rows([]));
    vi.mocked(readShownAsks).mockClear();
    vi.mocked(loadFriendSpareList).mockResolvedValue({ lines: [] } as never);
    expect((await loadTradeSheet("viewer", PF, "manapool", NOW))?.asked).toEqual({});
    expect(readShownAsks).not.toHaveBeenCalled();
  });
});

/** Shopping marks addendum: the live trades carrying a card to the reader, by card. */
describe("tradeMarksQuery / loadTradeMarks", () => {
  it("reads the current round's cards on the FRIEND's side, live and uncleared trades only, through the friendship", () => {
    const { q, params } = render(tradeMarksQuery("v", [A]));
    expect(q).toContain("join \"friend_links\" mfl on mfl.user_id = $");
    // Only a trade the viewer is a party to, whatever ids the caller names.
    expect(q).toMatch(/\(mtr\.proposer_user_id = \$\d+ or mtr\.recipient_user_id = \$\d+\)/);
    expect(params).toContain("v");
    expect(q).toContain("join \"trade_cards\" mtc on mtc.trade_id = mtr.id and mtc.round = mtr.round");
    expect(q).toMatch(/mtc\.side = \(case when mtr\.proposer_user_id = \$\d+ then 'recipient' else 'proposer' end\)/);
    expect(q).toContain("mtr.status in ('open', 'accepted', 'traded')");
    expect(q).toContain("proposer_cleared_at else mtr.recipient_cleared_at end) is null");
    expect(q).toContain("mfp.public_id::text as public_id");
    expect(params).toContain(A);
  });

  it("draws traded as accepted, drops an open trade past its days, and lists accepted before open, newest first", async () => {
    const fresh = new Date(NOW.getTime() - 86_400_000).toISOString();
    exec.mockResolvedValueOnce(rows([
      { id: "t-open-new", status: "open", created_at: fresh, oracle_id: A, public_id: PF },
      { id: "t-expired", status: "open", created_at: tradeOpenFloor(NOW).toISOString(), oracle_id: A, public_id: PF },
      { id: "t-traded", status: "traded", created_at: fresh, oracle_id: A, public_id: PV },
      { id: "t-accepted", status: "accepted", created_at: "2026-11-01T00:00:00Z", oracle_id: B, public_id: PF },
    ]));
    expect(await loadTradeMarks("v", [A, B], NOW)).toEqual([
      { oracleId: A, friendPublicId: PV, tradeId: "t-traded", state: "accepted" },
      { oracleId: B, friendPublicId: PF, tradeId: "t-accepted", state: "accepted" },
      { oracleId: A, friendPublicId: PF, tradeId: "t-open-new", state: "open" },
    ]);
  });

  it("refuses a batch the app would not send, before reading", async () => {
    exec.mockClear();
    expect(await loadTradeMarks("v", [])).toBeNull();
    expect(await loadTradeMarks("v", ["not-a-uuid"])).toBeNull();
    expect(await loadTradeMarks("v", Array.from({ length: MAX_SPARES_BATCH + 1 }, () => A))).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });
});

/** Wishlist trade: what the friend's Wishlist tab reads with the page. */
describe("tradeYoursLiveQuery / loadWishlistTrade", () => {
  it("reads the current round's cards on the READER's side, for this friend only, through the friendship", () => {
    const { q, params } = render(tradeYoursLiveQuery("v", PF));
    expect(q).toContain("join \"friend_links\" yfl on yfl.user_id = $");
    expect(q).toMatch(/\(ytr\.proposer_user_id = \$\d+ or ytr\.recipient_user_id = \$\d+\)/);
    expect(q).toContain("join \"trade_cards\" ytc on ytc.trade_id = ytr.id and ytc.round = ytr.round");
    // The reader's own side: the inverse of the marks' friend side.
    expect(q).toMatch(/ytc\.side = \(case when ytr\.proposer_user_id = \$\d+ then 'proposer' else 'recipient' end\)/);
    expect(q).toContain("ytr.status in ('open', 'accepted', 'traded')");
    expect(q).toContain("proposer_cleared_at else ytr.recipient_cleared_at end) is null");
    expect(q).toContain("yfp.public_id = $");
    // A pile of traded trades must not push a live one past the limit.
    expect(q).toContain("order by (ytr.status = 'traded'), ytr.created_at desc");
    expect(q).toMatch(/limit \$\d+$/);
    expect(params).toContain("v");
    expect(params).toContain(PF);
  });

  it("answers null for anyone who is not a current friend, and for a malformed id without reading", async () => {
    exec.mockClear();
    expect(await loadWishlistTrade("v", "nope")).toBeNull();
    expect(exec).not.toHaveBeenCalled();
    vi.mocked(resolveFriend).mockResolvedValue(null);
    exec.mockResolvedValue(rows([]));
    expect(await loadWishlistTrade("v", PF)).toBeNull();
  });

  it("carries the cap, the live count and each card's live trade, accepted before open, expired dropped", async () => {
    vi.mocked(resolveFriend).mockResolvedValue("f");
    const fresh = new Date(NOW.getTime() - 86_400_000).toISOString();
    exec
      .mockResolvedValueOnce(rows([head({ id: "t-open", created_at: fresh }), head({ id: "t-acc", status: "accepted", created_at: "2026-11-01T00:00:00Z" })]))
      .mockResolvedValueOnce(rows([
        { id: "t-open", status: "open", created_at: fresh, oracle_id: A, public_id: PF },
        { id: "t-acc", status: "accepted", created_at: "2026-11-01T00:00:00Z", oracle_id: A, public_id: PF },
        { id: "t-expired", status: "open", created_at: tradeOpenFloor(NOW).toISOString(), oracle_id: B, public_id: PF },
      ]));
    const facts = await loadWishlistTrade("v", PF.toUpperCase(), NOW);
    expect(facts?.open).toBe(2);
    expect(facts?.yoursLive).toEqual({ [A]: { oracleId: A, friendPublicId: PF, tradeId: "t-acc", state: "accepted" } });
    // The reader proposed the fresh open trade (round 1), so their offer is unanswered: the cap holds.
    expect(facts?.held).toBe(true);
  });

  it("does not hold the cap when the friend's offer is the one waiting", async () => {
    vi.mocked(resolveFriend).mockResolvedValue("f");
    const fresh = new Date(NOW.getTime() - 86_400_000).toISOString();
    exec
      .mockResolvedValueOnce(rows([head({ id: "t-open", created_at: fresh, proposer_user_id: "f", recipient_user_id: "v" })]))
      .mockResolvedValueOnce(rows([]));
    const facts = await loadWishlistTrade("v", PF, NOW);
    expect(facts).toEqual({ held: false, open: 1, yoursLive: {} });
  });
});
