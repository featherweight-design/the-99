import { describe, expect, it } from "vitest";

import { collapse, messagesFor, postRank, RULES_RANK, toMessage, type PushItem } from "./message";
import { pushCopy } from "../copy/push";
import type { DropSale } from "../feed/drop-lines";

const set = (key: string, name: string, batch = "run-1"): PushItem => ({ kind: "new-set", key, batch, name, cards: 281, href: `/collection/sets/${key}` });
const precon = (key: string, name: string, batch = "run-1"): PushItem => ({ kind: "new-precon", key, batch, name, owned: 31, of: 100, href: `/decks/precons/${key}` });
const drop = (key: string, card: string, batch = "run-1"): PushItem => ({ kind: "price-drop", key, batch, oracleId: `o-${key}`, card, wasCents: 840, nowCents: 510, image: `img-${key}` });
const match = (key: string, friend: string, publicId: string, card = "Ghoulcaller Gisa", batch = "w-1"): PushItem => ({ kind: "trade-match", key, batch, friend, publicId, oracleId: `o-${key}`, card, image: `img-${key}`, askable: false });
const ask = (key: string, friend = "Peter"): PushItem => ({ kind: "spare-request", key, batch: key, friend, card: "Lathliss, Dragon Queen", image: null });
const answer = (key: string, friend: string, said: "yes" | "no"): PushItem => ({ kind: "spare-request", key, batch: key, friend, card: "Lathliss, Dragon Queen", image: null, answer: said });
const post = (key: string, title: string, kind: "secret-lair" | "commander-decklists" | "wizards-news" = "secret-lair", over: Partial<{ excerpt: string | null; image: string | null; drop: { date: string | null; at: string | null; preQueueAt: string | null; zone: string | null } | null }> = {}): PushItem =>
  ({ kind, key: `post:${key}`, batch: `${kind}:2026-10-29`, title, excerpt: "A drop of five.", image: "https://images.ctfassets.net/h.jpg", href: `/out/wizards/${key}`, ...over });
const combo = (key: string, batch = "u-1"): PushItem => ({ kind: "combo", key, batch, oracleId: `o-${key}`, variantId: "1-2", a: "Thassa's Oracle", b: "Demonic Consultation", added: "Demonic Consultation", image: `img-${key}` });

const tradeItem = (key: string, friend: string): PushItem => ({ kind: "trade", key, batch: "t-1", friend, publicId: "p-1", trade: "t1", event: "offer", theirs: "Sol Ring", yours: "Arcane Signet", image: null });

describe("a trade push (friend trades PR 2)", () => {
  it("lands on the friend's Spares with the trade, tagged by key", () => {
    expect(toMessage([tradeItem("k1", "Ann")])).toMatchObject({ route: "/friends/p-1/spares?trade=t1", tag: "trade:k1" });
  });
  it("never folds two trade items into one push", () => {
    expect(collapse([tradeItem("k1", "Ann"), tradeItem("k2", "Bo")], "live")).toHaveLength(2);
  });
});

describe("one item of each kind (the handoff's table)", () => {
  it("tells an offer and its answer in their own words, never as an ask", () => {
    const card = "Lathliss, Dragon Queen";
    const offer = (key: string, friend: string, said?: "yes" | "no"): PushItem => ({ kind: "spare-request", key, batch: key, friend, card, image: null, offer: true, ...(said ? { answer: said } : {}) });
    expect(toMessage([offer("o1", "Max")])).toMatchObject({ title: "Max is offering you Lathliss, Dragon Queen", body: pushCopy.one.spareOffer.body, route: "/friends", tag: "spare-request:o1" });
    expect(toMessage([offer("o2", "Colin", "yes")])).toMatchObject({ title: "Colin said yes to Lathliss, Dragon Queen" });
    expect(toMessage([offer("o3", "Chris", "no")])).toMatchObject({ title: "Chris passed on Lathliss, Dragon Queen" });
  });

  it("new set: the set's page", () => {
    const m = toMessage([set("eoe", "Edge of Eternities")]);
    expect(m).toMatchObject({ title: "Edge of Eternities is out", body: pushCopy.one.newSet.body(281), route: "/collection/sets/eoe", tag: "new-set", keys: ["eoe"] });
  });
  it("new set with no card count yet: still goes, without the figure", () => {
    const m = toMessage([{ ...set("eoe", "Edge of Eternities"), cards: null } as PushItem]);
    expect(m).toMatchObject({ title: "Edge of Eternities is out", body: pushCopy.one.newSet.body(null), route: "/collection/sets/eoe" });
  });
  it("new precon: the precon's page", () => {
    expect(toMessage([precon("ci", "Counter Intelligence")])).toMatchObject({ title: "Counter Intelligence precon is out", body: "You own 31 of its 100 cards.", route: "/decks/precons/ci" });
  });
  it("price drop: was and now, Home with the card open, the card image", () => {
    expect(toMessage([drop("a", "Jace, Multiverse Architect")])).toMatchObject({
      title: "Jace, Multiverse Architect is cheaper", body: "Was $8.40, now $5.10 at the cheapest printing.", route: "/", openCard: "o-a", openCombo: false, image: "img-a",
    });
  });
  it("precon alert: the figure asked for and how few are left, on Home, never folded with another", () => {
    const deck = (key: string, over: object = {}): PushItem => ({ kind: "price-drop", key, batch: "run-1", card: "Doom Prevails", wasCents: 7938, nowCents: 6950, image: null, precon: { alertCents: 7000, quantity: 2 }, ...over });
    const m = toMessage([deck("p1")]);
    expect(m).toMatchObject({ body: "Was $79.38, now $69.50. Your alert was for $70. Only 2 for sale.", route: "/", openCard: null, tag: "price-drop:p1" });
    expect(toMessage([deck("p1", { wasCents: null, precon: { alertCents: 7000, quantity: null } })]).body).toBe("Now $69.50. Your alert was for $70.");
    expect(collapse([deck("p1"), deck("p2"), drop("a", "Jace"), drop("b", "Dina")], "live")).toHaveLength(3);
  });
  it("trade match: the friend's page", () => {
    expect(toMessage([match("m1", "Colin", "p-colin")])).toMatchObject({ title: "Colin has a spare Ghoulcaller Gisa", body: pushCopy.one.tradeMatch.body, route: "/friends/p-colin/spares?spare=o-m1" });
  });
  it("trade match with spare requests on: the body says to ask, and the tap opens the card's sheet", () => {
    expect(toMessage([{ ...match("m1", "Colin", "p-colin"), askable: true } as PushItem])).toMatchObject({
      body: "It’s on your wishlist. Ask Colin for it.", route: "/friends/p-colin/spares?spare=o-m1",
    });
  });
  it("spare request: says where to answer, lands on Friends", () => {
    expect(toMessage([ask("r1")])).toMatchObject({ title: "Peter asks for your spare Lathliss, Dragon Queen", body: pushCopy.one.spareRequest.body, route: "/friends", tag: "spare-request:r1" });
  });
  it("an answer to the reader's own ask: who spares or keeps it, lands on Your requests, never replaces another", () => {
    expect(toMessage([answer("a1", "Colin", "yes")])).toMatchObject({ title: "Colin can spare Lathliss, Dragon Queen", body: pushCopy.one.spareOfferAnswer.yes.body, route: "/friends", tag: "spare-request:a1" });
    expect(toMessage([answer("a2", "Chris", "no")])).toMatchObject({ title: "Chris is keeping Lathliss, Dragon Queen", body: pushCopy.one.spareAnswer.no.body, route: "/friends", tag: "spare-request:a2" });
    expect(messagesFor([answer("a1", "Peter", "yes"), answer("a2", "Peter", "no")], "release")).toHaveLength(2);
  });
  it("spare share: an ask lands on the friend's page, a granted share on their Spares tab, never collapsed", () => {
    const share = (key: string, event: "ask" | "granted"): PushItem => ({ kind: "spare-share", key, batch: key, friend: "Colin", publicId: "p-colin", event });
    expect(toMessage([share("ask:1", "ask")])).toMatchObject({
      title: pushCopy.one.spareShare.title("ask", "Colin"), body: pushCopy.one.spareShare.body("ask", "Colin"), route: "/friends/p-colin#share-spares", tag: "spare-share:ask:1",
    });
    expect(toMessage([share("granted:1", "granted")])).toMatchObject({
      title: pushCopy.one.spareShare.title("granted", "Colin"), body: pushCopy.one.spareShare.body("granted", "Colin"), route: "/friends/p-colin/spares", tag: "spare-share:granted:1",
    });
    expect(messagesFor([share("ask:1", "ask"), share("ask:2", "ask")], "release")).toHaveLength(2);
  });
  it("combo: names its kind, Home with the first piece open for its combo", () => {
    expect(toMessage([combo("c1")])).toMatchObject({
      title: pushCopy.one.combo.title, body: "Thassa's Oracle + Demonic Consultation. You added Demonic Consultation.", route: "/", openCard: "o-c1", openCombo: true, openVariant: "1-2",
    });
  });
});

describe("a Secret Lair drop's announcement names its sale (Hugh, 2026-12-21)", () => {
  // Doomsdrop: Wed Dec 16, 9 a.m. PT (17:00Z), pre-queue 8 a.m. PT.
  const DOOM: DropSale = { date: "2026-12-16", at: "2026-12-16T17:00:00.000Z", preQueueAt: "2026-12-16T16:00:00.000Z", zone: "America/Los_Angeles" };
  const doom = (over: Partial<DropSale> = {}) => post("doom", "Secret Lair Announces: Doomsdrop", "secret-lair", { drop: { ...DOOM, ...over } });
  const DENVER = { zone: "America/Denver", now: new Date("2026-12-14T17:30:00Z") };
  it("leads with the day and hour in the device's zone, then the summary", () => {
    expect(toMessage([doom()], DENVER)).toMatchObject({
      title: "Secret Lair Announces: Doomsdrop", body: "On sale Wed Dec 16 at 10 a.m. on the US store. A drop of five.", tag: "secret-lair:post:doom",
    });
  });
  it("labels the store's zone for a device that never said its zone", () => {
    expect(toMessage([doom()], { zone: null, now: DENVER.now }).body).toBe("On sale Wed Dec 16 at 9 a.m. PT on the US store. A drop of five.");
  });
  it("names the day alone when no hour is stored, and only the summary once the sale has begun", () => {
    expect(toMessage([doom({ at: null, zone: null, preQueueAt: null })], DENVER).body).toBe("On sale Wed Dec 16 on the US store. A drop of five.");
    expect(toMessage([doom()], { zone: "America/Denver", now: new Date("2026-12-16T17:00:00Z") }).body).toBe("A drop of five.");
  });
  it("leaves a post with no sale, and every other kind, on its summary", () => {
    expect(toMessage([post("x", "Secret Lair x Jaws")], DENVER).body).toBe("A drop of five.");
    expect(toMessage([post("n", "News", "wizards-news", { drop: DOOM })], DENVER).body).toBe("A drop of five.");
  });
});

describe("a Wizards post (Announcements UI 3b; one push per post, #3894)", () => {
  it("one post: its title and summary, the hero, tagged by its own key, landing on its out route", () => {
    expect(toMessage([post("abc", "Secret Lair x Jaws")])).toEqual({
      title: "Secret Lair x Jaws", body: "A drop of five.", route: "/out/wizards/abc", tag: "secret-lair:post:abc", keys: ["post:abc"],
      openCard: null, openCombo: false, openVariant: null, image: "https://images.ctfassets.net/h.jpg",
    });
  });
  it("a post with no summary says where a tap goes; a hero not on https is never sent", () => {
    expect(toMessage([post("n1", "Release schedule", "wizards-news", { excerpt: null, image: "http://x.example/h.jpg" })])).toMatchObject({
      body: "Read it on Wizards.", image: null, tag: "wizards-news:post:n1", route: "/out/wizards/n1",
    });
  });
  it("never collapses posts, of one kind or several, live or on release: each keeps its own words, art and tag", () => {
    const posts = [post("a", "Alpha", "commander-decklists"), post("b", "Beta", "commander-decklists"), post("c", "Gamma", "wizards-news")];
    for (const mode of ["live", "release"] as const) {
      expect(messagesFor(posts, mode).map((m) => [m.tag, m.title, m.route, m.keys])).toEqual([
        ["commander-decklists:post:a", "Alpha", "/out/wizards/a", ["post:a"]],
        ["commander-decklists:post:b", "Beta", "/out/wizards/b", ["post:b"]],
        ["wizards-news:post:c", "Gamma", "/out/wizards/c", ["post:c"]],
      ]);
    }
  });
  it("cuts a trailing date from the title, and only a trailing date", () => {
    expect(toMessage([post("b", "Commander Brackets Beta Update \u2013 December 14, 2026", "wizards-news")]).title).toBe("Commander Brackets Beta Update");
    expect(toMessage([post("r", "Commander Banned and Restricted Announcement - December 14, 2026", "wizards-news")]).title).toBe("Commander Banned and Restricted Announcement");
    expect(toMessage([post("h", "The 2026 Magic: The Gathering Holiday Promo Card", "wizards-news")]).title).toBe("The 2026 Magic: The Gathering Holiday Promo Card");
    expect(toMessage([post("m", "December 14, 2026 \u2013 Release Notes", "wizards-news")]).title).toBe("December 14, 2026 \u2013 Release Notes");
  });
  it("ranks posts: other news, Secret Lair, Commander decklists, then a rules post above every kind", () => {
    expect(postRank(post("n", "The 2026 Holiday Promo Card", "wizards-news"))).toBe(0);
    expect(postRank(post("s", "Secret Lair Announces: Doomsdrop"))).toBe(1);
    expect(postRank(post("d", "Commander Decklists", "commander-decklists"))).toBe(2);
    expect(postRank(post("b", "Commander Brackets Beta Update", "wizards-news"))).toBe(RULES_RANK);
    expect(postRank(post("r", "Commander Banned and Restricted Announcement", "secret-lair"))).toBe(RULES_RANK);
    expect(postRank(drop("x", "Sol Ring"))).toBeNull();
    // A drop's sale-time push is a secret-lair item too, but never a post: it keeps the order the news happened.
    const sale: PushItem = { kind: "secret-lair", sale: true, key: "sale:c1", batch: "sale:c1", title: "Secret Lair: Brackets of Doom", onSaleAt: new Date("2026-11-09T17:00:00Z"), preQueueAt: null, zone: "America/Los_Angeles", image: null, href: "/out/wizards/c1" };
    expect(postRank(sale)).toBeNull();
  });
  it("a post handed in with another, outside collapse, stands only for itself", () => {
    expect(toMessage([post("a", "Alpha"), post("b", "Beta")]).keys).toEqual(["post:a"]);
  });
});

describe("several of one kind, as one", () => {
  it("precons go to the precons list", () => {
    expect(toMessage([precon("a", "Alpha"), precon("b", "Beta")])).toMatchObject({ title: "2 new precons are out", body: "Alpha and Beta.", route: "/decks/precons", keys: ["a", "b"] });
  });
  it("sets go to the sets list", () => {
    expect(toMessage([set("a", "Alpha"), set("b", "Beta")])).toMatchObject({ title: "2 new sets are out", route: "/collection/sets" });
  });
  it("price drops: the first two names, then the count, landing on Home", () => {
    expect(toMessage([drop("a", "Jace"), drop("b", "Dina"), drop("c", "Gisa")])).toMatchObject({
      title: "3 cards on your wishlist got cheaper", body: "Jace, Dina, and 1 more.", route: "/", openCard: null,
    });
  });
  it("trade matches from one friend land on that friend; from several, on Friends", () => {
    expect(toMessage([match("1", "Colin", "p-colin"), match("2", "Colin", "p-colin"), match("3", "Colin", "p-colin")])).toMatchObject({ title: "Colin has 3 spares you want", route: "/friends/p-colin/spares" });
    expect(toMessage([match("1", "Colin", "p-colin"), match("2", "Peter", "p-peter")])).toMatchObject({ title: "2 spares you want", body: "From Colin and Peter.", route: "/friends" });
  });
  it("combos land on Home with nothing open", () => {
    expect(toMessage([combo("1"), combo("2"), combo("3"), combo("4")])).toMatchObject({ title: "You can make 4 new combos", body: pushCopy.many.combo.body, route: "/", openCard: null, openCombo: false });
  });
});

describe("collapse", () => {
  it("live: one per (kind, batch)", () => {
    const groups = collapse([drop("a", "A", "run-1"), drop("b", "B", "run-1"), drop("c", "C", "run-2"), combo("x", "u-1")], "live");
    expect(groups.map((g) => g.map((i) => i.key))).toEqual([["a", "b"], ["c"], ["x"]]);
  });
  it("release: one per kind, whatever the batch", () => {
    const groups = collapse([drop("a", "A", "run-1"), drop("c", "C", "run-2"), combo("x", "u-1")], "release");
    expect(groups.map((g) => g.map((i) => i.key))).toEqual([["a", "c"], ["x"]]);
  });
  it("a spare request is never collapsed, live or on release", () => {
    for (const mode of ["live", "release"] as const) {
      expect(messagesFor([ask("r1"), ask("r2"), ask("r3", "Colin")], mode)).toHaveLength(3);
    }
  });
  it("tags each spare request by its own key, so two asks never replace each other on the device; every other kind by its kind", () => {
    expect(messagesFor([ask("r1"), ask("r2")], "live").map((m) => m.tag)).toEqual(["spare-request:r1", "spare-request:r2"]);
    expect(toMessage([drop("a", "A")]).tag).toBe("price-drop");
  });

  it("keeps the order the first item of each group arrived", () => {
    const msgs = messagesFor([combo("x"), drop("a", "A"), combo("y")], "live");
    expect(msgs.map((m) => m.tag)).toEqual(["combo", "price-drop"]);
    expect(msgs[0]?.keys).toEqual(["x", "y"]);
  });
  it("refuses an empty group", () => {
    expect(() => toMessage([])).toThrow();
  });
});

describe("a seat notice (Rule 0 revisions, item 6)", () => {
  const T1 = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const T2 = "7a1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const seat = (tableId: string, deck: string | null = null): PushItem => ({ kind: "rule_zero_seat", key: `table:${tableId}`, batch: `table:${tableId}`, tableId, host: "Colin", pod: "Thursday night", deck });

  it("says who seated you, lands on the table, and carries no image", () => {
    expect(toMessage([seat(T1)])).toEqual({
      title: "Colin seated you", body: "At Thursday night’s table. Pick your deck there.", route: `/friends/table/${T1}`,
      tag: `rule_zero_seat:table:${T1}`, keys: [`table:${T1}`], openCard: null, openCombo: false, openVariant: null, image: null,
    });
  });
  it("names the deck the seat already holds", () => {
    expect(toMessage([seat(T1, "Atraxa")]).body).toBe("At Thursday night’s table, with Atraxa.");
  });
  describe("past 40 characters (Rule 0 defaults)", () => {
    const wide = (host: string, pod: string, deck: string | null = null) => toMessage([{ ...seat(T1, deck), host, pod } as PushItem]);
    const len = (t: string) => Array.from(t).length;
    it("keeps the shipped title at exactly 40", () => {
      const m = wide("Colin", "x".repeat(12));
      expect(len(m.title)).toBe(40);
      expect(m.title).toBe(`Colin seated you at ${"x".repeat(12)}’s table`);
      expect(m.body).toBe(pushCopy.one.seat.body(null));
    });
    it("splits at 41: the pod and deck move to the body", () => {
      const m = wide("Colin", "x".repeat(13), "Atraxa");
      expect(m.title).toBe("Colin seated you");
      expect(m.body).toBe(`At ${"x".repeat(13)}’s table, with Atraxa.`);
    });
    it("names no deck in the split body when none is held", () => {
      expect(wide("Colin", "x".repeat(13)).body).toBe(`At ${"x".repeat(13)}’s table. Pick your deck there.`);
    });
    it("cuts a lone long host with an ellipsis, to exactly 40", () => {
      const m = wide("H".repeat(60), "Pod");
      expect(len(m.title)).toBe(40);
      expect(m.title).toBe(`${"H".repeat(28)}… seated you`);
      expect(m.body).toBe("At Pod’s table. Pick your deck there.");
    });
    it("leaves a host whose split title is exactly 40 uncut", () => {
      const host = "H".repeat(29);
      expect(wide(host, "Pod").title).toBe(`${host} seated you`);
    });
    it("counts an emoji host by code point and never splits a surrogate pair", () => {
      const m = wide("😀".repeat(40), "Pod");
      expect(len(m.title)).toBe(40);
      expect(m.title).toBe(`${"😀".repeat(28)}… seated you`);
    });
  });
  it("at a pod-less (friends) table says only who seated you, with the plain body (F5)", () => {
    const m = toMessage([{ ...seat(T1), pod: null } as PushItem]);
    expect(m.title).toBe(pushCopy.one.seat.splitTitle("Colin"));
    expect(m.body).toBe(pushCopy.one.seat.body(null));
    expect(toMessage([{ ...seat(T1, "Atraxa"), pod: null } as PushItem]).body).toBe(pushCopy.one.seat.body("Atraxa"));
  });
  it("is never collapsed, live or in the morning: two tables are two pushes", () => {
    expect(messagesFor([seat(T1), seat(T2)], "live")).toHaveLength(2);
    expect(messagesFor([seat(T1), seat(T2)], "release")).toHaveLength(2);
  });
});

describe("a game to log (log reminder, PR 3)", () => {
  const T1 = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const T2 = "7a1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const len = (t: string) => Array.from(t).length;
  const log = (tableId: string, gameMs: number, over: Partial<Extract<PushItem, { kind: "rule_zero_log" }>> = {}): PushItem => ({
    kind: "rule_zero_log", key: `game:${tableId}:${gameMs}`, batch: tableId, tableId, gameMs, deckId: "d1", deck: "Atraxa", pod: "Thursday night", result: { kind: "won", winner: "Colin" }, ...over,
  });

  it("names the winner and the pod, opens the game's Log form, and carries no image", () => {
    expect(toMessage([log(T1, 1000)])).toEqual({
      title: "Colin won at Thursday night’s table", body: "Log your game: Atraxa and every seat are filled in.",
      route: `/decks/d1?tab=games&table=${T1}&game=1000`, tag: `rule_zero_log:${T1}`, keys: [`game:${T1}:1000`], openCard: null, openCombo: false, openVariant: null, image: null,
    });
  });
  it("words a draw, a win of the reader's, and an undrawn winner", () => {
    expect(toMessage([log(T1, 1, { result: { kind: "draw" } })]).title).toBe("A draw at Thursday night’s table");
    expect(toMessage([log(T1, 1, { result: { kind: "you", winner: "You" } })]).title).toBe("You won at Thursday night’s table");
    expect(toMessage([log(T1, 1, { result: { kind: "unknown" } })]).title).toBe("Your game at Thursday night’s table");
  });
  it("splits past 40 characters: the pod moves to the body", () => {
    const m = toMessage([log(T1, 1, { pod: "The Friday night pod at the shop" })]);
    expect(m.title).toBe("Colin won. Log your game");
    expect(m.body).toBe("From The Friday night pod at the shop’s table. Atraxa and every seat are filled in.");
  });
  it("cuts a winner only when the split title is itself too long", () => {
    const m = toMessage([log(T1, 1, { pod: "The Friday night pod at the shop", result: { kind: "won", winner: "W".repeat(60) } })]);
    expect(len(m.title)).toBeLessThanOrEqual(40);
    expect(m.title).toMatch(/^W+… won\. Log your game$/);
  });
  it("merges one table's games into one push that opens Home, oldest first, in both modes", () => {
    const m = messagesFor([log(T1, 2000, { result: { kind: "won", winner: "Sam" } }), log(T1, 1000)], "live");
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ title: "2 games at Thursday night’s table", body: "Colin won, then Sam did. Log both: every seat is filled in.", route: "/", tag: `rule_zero_log:${T1}` });
    expect(messagesFor([log(T1, 2000), log(T1, 1000)], "release")).toHaveLength(1);
  });
  it("keeps two tables as two pushes, each with its own tag", () => {
    const m = messagesFor([log(T1, 1000), log(T2, 1000)], "live");
    expect(m.map((x) => x.tag).sort()).toEqual([`rule_zero_log:${T1}`, `rule_zero_log:${T2}`].sort());
  });
  it("at a pod-less (friends) table names no table: the split title and plain body", () => {
    const one = toMessage([log(T1, 1, { pod: null })]);
    expect(one.title).toBe(pushCopy.one.log.splitTitle({ kind: "won", winner: "Colin" }, "Colin"));
    expect(one.body).toBe(pushCopy.one.log.body("Atraxa"));
    const two = toMessage([log(T1, 1, { pod: null }), log(T1, 2, { pod: null })]);
    expect(two.title).toBe(pushCopy.one.log.many.splitTitle(2));
    expect(two.title).not.toContain("table");
  });
  it("names no winners for three or more games", () => {
    const m = toMessage([log(T1, 1), log(T1, 2), log(T1, 3)]);
    expect(m.title).toBe("3 games at Thursday night’s table");
    expect(m.body).toBe(pushCopy.one.log.many.body({ kind: "won", winner: "Colin" }, null));
  });
});

const lore = (slug: string, title: string, batch = "lore-1"): PushItem => ({ kind: "lore", key: `lore:${slug}`, batch, title, hook: `${title}, the hook.`, image: `art-${slug}`, href: `/lore/${slug}` });

describe("a Card of the week push (Lore handoff, push is the reader's pick)", () => {
  it("names the piece and lands on its page", () => {
    expect(toMessage([lore("rootha", "Rootha is still chasing the moment")])).toMatchObject({
      title: pushCopy.one.lore.title("Rootha is still chasing the moment"),
      body: pushCopy.one.lore.body("Rootha is still chasing the moment, the hook."),
      route: "/lore/rootha",
      keys: ["lore:rootha"],
    });
  });

  it("names the newest piece when a run that waited holds two", () => {
    const m = toMessage([lore("rootha", "Week one"), lore("killian", "Week two")]);
    expect(m).toMatchObject({ route: "/lore/killian", title: pushCopy.one.lore.title("Week two"), keys: ["lore:rootha", "lore:killian"] });
  });
});

const release = (code: string, name: string, fitDecks?: number): PushItem => ({ kind: "release", key: `release:${code}`, batch: `release-${code}`, name, fitDecks, decks: 4, image: `art-${code}`, href: `/release/${code}` });

describe("a release push (Set release R11)", () => {
  it("names the set, the reader's fitting decks and the Commander decks, and opens the release page", () => {
    expect(toMessage([release("nau", "Nauctis: The Sunken Realm", 4)])).toMatchObject({
      title: pushCopy.one.release.title("Nauctis: The Sunken Realm"),
      body: pushCopy.one.release.body(4, 4),
      route: "/release/nau",
      image: "art-nau",
      keys: ["release:nau"],
    });
  });

  it("names the newest release when a run that waited holds two", () => {
    expect(toMessage([release("nau", "Nauctis"), release("kmt", "Kamigawa")])).toMatchObject({ route: "/release/kmt", keys: ["release:nau", "release:kmt"] });
  });
});

describe("the admin push (admin redesign B7)", () => {
  const since = new Date("2026-12-21T03:00:00Z");
  const admin = (key: string, attention: Extract<PushItem, { kind: "admin_attention" }>["attention"], at = since): PushItem => ({ kind: "admin_attention", key, batch: "admin_attention", since: at, attention });
  const a = pushCopy.one.admin;

  it("counts reports and names the newest by its masked name and group, opening Today", () => {
    const msg = toMessage([admin("w1", { problems: 2, disputes: 0, newest: { kind: "problem", name: "Dana K.", group: "testers" } })]);
    expect(msg).toMatchObject({ title: a.problems.many(2), body: a.newestProblemGroup("Dana K.", "testers"), route: "/admin", tag: "admin_attention" });
  });

  it("words one dispute with its amount and the paused buying", () => {
    const msg = toMessage([admin("w1", { problems: 0, disputes: 1, newest: { kind: "dispute", amount: "$9.99", name: "Lee W." } })]);
    expect(msg).toMatchObject({ title: a.disputes.one, body: a.newestDispute("$9.99", "Lee W.") });
  });

  it("adds a night's windows into one push that says since when, in the device's zone", () => {
    const items = [
      admin("w1", { problems: 2, disputes: 0, newest: { kind: "problem", name: "Dana K.", group: null } }, new Date("2026-12-21T03:00:00Z")),
      admin("w2", { problems: 1, disputes: 1, newest: { kind: "dispute", amount: "$9.99", name: null } }, new Date("2026-12-21T05:00:00Z")),
    ];
    const [msg, ...rest] = messagesFor(items, "release", { zone: "America/Chicago", now: new Date("2026-12-21T15:00:00Z") });
    expect(rest).toEqual([]);
    expect(msg).toMatchObject({ title: a.both(a.problems.many(3), a.disputesAfter.one), body: a.since("9 p.m."), keys: ["w1", "w2"] });
  });

  it("names the weekday when the window started more than 20 hours back", () => {
    const items = [
      admin("w1", { problems: 1, disputes: 0, newest: null }, new Date("2026-12-14T21:00:00Z")),
      admin("w2", { problems: 0, disputes: 1, newest: null }, new Date("2026-12-21T12:00:00Z")),
    ];
    const [msg] = messagesFor(items, "release", { zone: "America/Chicago", now: new Date("2026-12-21T15:00:00Z") });
    expect(msg!.body).toBe(a.sinceDay("Mon", "3 p.m."));
  });

  it("never carries what a player wrote: only counts and a name reach the words", () => {
    const msg = toMessage([admin("w1", { problems: 1, disputes: 0, newest: { kind: "problem", name: null, group: null } })]);
    expect(msg).toMatchObject({ title: a.problems.one, body: a.newestSignedOut });
  });

  it("collapses to one push per kind even live", () => {
    const items = [admin("w1", { problems: 1, disputes: 0, newest: null }), { ...admin("w2", { problems: 1, disputes: 0, newest: null }), batch: "other" }];
    expect(collapse(items, "live")).toHaveLength(1);
  });
});
