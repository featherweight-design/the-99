import { describe, expect, it } from "vitest";

import type { FeedView } from "../feed/home";
import { named } from "../person-name/mint";
import { toPushItem } from "./to-push-item";

const card = { oracleId: "o1", name: "Jace, Multiverse Architect", image: "img", art: null, colorIdentity: null };
const view = (over: Partial<FeedView>): FeedView => ({
  key: "k1", kind: "price-drop", at: "2026-10-22T00:00:00.000Z", unseen: true, card, friend: null, href: null, opens: null, outbound: null,
  name: null, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...over,
});
const friend = { publicId: "p-colin", displayName: named("Colin") };

describe("a feed view as a push item", () => {
  it("price drop: the card and both figures", () => {
    expect(toPushItem(view({ drop: { fromCents: 840, toCents: 510, printing: null }, opens: "o1" }), "b")).toEqual({
      kind: "price-drop", key: "k1", batch: "b", oracleId: "o1", card: card.name, wasCents: 840, nowCents: 510, image: "img", printing: null,
    });
  });
  it("price drop on a precon: the deck, with no card needed", () => {
    const precon = { name: "Doom Prevails", alertCents: 7000, toCents: 6950, fromCents: null, quantity: 2, url: "https://manapool.com/x", file: null };
    expect(toPushItem(view({ card: null, precon }), "b")).toEqual({
      kind: "price-drop", key: "k1", batch: "b", card: "Doom Prevails", wasCents: null, nowCents: 6950, image: null, precon: { alertCents: 7000, quantity: 2 },
    });
  });
  it("trade match: the friend and the card", () => {
    expect(toPushItem(view({ kind: "trade-match", friend }), "b")).toMatchObject({ kind: "trade-match", friend: "Colin", publicId: "p-colin", oracleId: card.oracleId, card: card.name });
  });
  it("trade match: carries whether its tap asks", () => {
    expect(toPushItem(view({ kind: "trade-match", friend, askable: true }), "b")).toMatchObject({ kind: "trade-match", askable: true });
    expect(toPushItem(view({ kind: "trade-match", friend }), "b")).toMatchObject({ kind: "trade-match", askable: false });
  });
  it("spare request: the friend and the card", () => {
    expect(toPushItem(view({ kind: "spare-request", friend }), "b")).toMatchObject({ kind: "spare-request", friend: "Colin", card: card.name });
    expect(toPushItem(view({ kind: "spare-request", friend }), "b")).not.toHaveProperty("answer");
  });
  it("spare request answer: carries the answer", () => {
    expect(toPushItem(view({ kind: "spare-request", friend, answer: "no" }), "b")).toMatchObject({ kind: "spare-request", answer: "no" });
  });
  it("spare share: the friend and the event, no card, or nothing without the event", () => {
    expect(toPushItem(view({ kind: "spare-share", card: null, friend, spareShare: { event: "ask" } }), "b")).toEqual({
      kind: "spare-share", key: "k1", batch: "b", friend: "Colin", publicId: "p-colin", event: "ask",
    });
    expect(toPushItem(view({ kind: "spare-share", card: null, friend }), "b")).toBeNull();
    expect(toPushItem(view({ kind: "spare-share", card: null, spareShare: { event: "granted" } }), "b")).toBeNull();
  });
  it("trade: the friend, the event and both card lists, or nothing without the trade", () => {
    const c = (name: string) => ({ ...card, name });
    const trade = { id: "t1", event: "offer" as const, theirs: [c("A"), c("B"), c("C")], yours: [c("D")] };
    expect(toPushItem(view({ kind: "trade", friend, trade, card: c("A") }), "b")).toEqual({
      kind: "trade", key: "k1", batch: "b", friend: "Colin", publicId: "p-colin", trade: "t1", event: "offer", theirs: "A, B, and 1 more", yours: "D", image: "img",
    });
    expect(toPushItem(view({ kind: "trade", friend }), "b")).toBeNull();
    expect(toPushItem(view({ kind: "trade", trade }), "b")).toBeNull();
  });
  it("combo: the two pieces, the piece added and the piece Home opens", () => {
    expect(toPushItem(view({ kind: "combo", opens: "o9", combo: { pieces: ["A", "B"], added: "B", variantId: "1-2" } }), "b")).toMatchObject({
      kind: "combo", oracleId: "o9", variantId: "1-2", a: "A", b: "B", added: "B",
    });
  });
  it("is null where a notification would be half-worded", () => {
    expect(toPushItem(view({ drop: { fromCents: 1, toCents: 1, printing: null }, card: null }), "b")).toBeNull(); // the card is gone
    expect(toPushItem(view({ drop: null }), "b")).toBeNull(); // no price pair
    expect(toPushItem(view({ kind: "trade-match", friend: null }), "b")).toBeNull(); // the friend is gone
    expect(toPushItem(view({ kind: "combo", combo: null }), "b")).toBeNull();
    // Valid combo data and `opens`, but the piece's card is gone from the catalog: dropped like every other stored kind.
    expect(toPushItem(view({ kind: "combo", card: null, opens: "o9", combo: { pieces: ["A", "B"], added: "B", variantId: "1-2" } }), "b")).toBeNull();
  });
  it("new set: its name, card count and page (PR 3c)", () => {
    expect(toPushItem(view({ kind: "new-set", key: "set:dsk", name: "Duskmourn", setSize: 286, href: "/collection/sets/dsk" }), "b")).toEqual({
      kind: "new-set", key: "set:dsk", batch: "b", name: "Duskmourn", cards: 286, href: "/collection/sets/dsk",
    });
  });
  it("new precon: its name, the cards owned of its total and its page (PR 3c)", () => {
    expect(toPushItem(view({ kind: "new-precon", key: "precon:X", name: "Death Toll", owned: { owned: 37, of: 100 }, href: "/decks/precons/X" }), "b")).toEqual({
      kind: "new-precon", key: "precon:X", batch: "b", name: "Death Toll", owned: 37, of: 100, href: "/decks/precons/X",
    });
  });
  it("a set or precon missing a part of its words is dropped, never sent title-only", () => {
    // No card count yet (no printing has art): still a push, so it is never settled as gone and lost.
    expect(toPushItem(view({ kind: "new-set", key: "set:dsk", name: "Duskmourn", setSize: null, href: "/collection/sets/dsk" }), "b")).toMatchObject({ kind: "new-set", cards: null });
    expect(toPushItem(view({ kind: "new-set", name: null, setSize: 286, href: "/collection/sets/dsk" }), "b")).toBeNull();
    expect(toPushItem(view({ kind: "new-precon", name: "Death Toll", owned: null, href: "/decks/precons/X" }), "b")).toBeNull();
  });
  it("a Wizards post: its title, summary, hero and out route (Announcements UI 3b)", () => {
    const post = { title: "Secret Lair x Jaws", summary: "A drop of five.", hero: "https://images.ctfassets.net/h.jpg", lists: null };
    expect(toPushItem(view({ kind: "secret-lair", key: "post:abc", card: null, post, outbound: "/out/wizards/abc" }), "b")).toEqual({
      kind: "secret-lair", key: "post:abc", batch: "b", title: "Secret Lair x Jaws", excerpt: "A drop of five.", image: "https://images.ctfassets.net/h.jpg", href: "/out/wizards/abc", drop: null,
    });
    // A drop's announced sale rides along for its words (Hugh, 2026-12-21); another kind's never does.
    const sale = { date: "2026-12-16", at: "2026-12-16T17:00:00.000Z", preQueueAt: "2026-12-16T16:00:00.000Z", zone: "America/Los_Angeles" };
    expect(toPushItem(view({ kind: "secret-lair", key: "post:abc", card: null, post: { ...post, sale }, outbound: "/out/wizards/abc" }), "b")).toMatchObject({ drop: sale });
    expect(toPushItem(view({ kind: "wizards-news", key: "post:n", card: null, post: { ...post, sale }, outbound: "/out/wizards/n" }), "b")).toMatchObject({ drop: null });
    expect(toPushItem(view({ kind: "wizards-news", key: "post:n", card: null, post: { ...post, summary: null, hero: null }, outbound: "/out/wizards/n" }), "b")).toMatchObject({ excerpt: null, image: null });
  });
  it("a Wizards post with no press (an address off magic.wizards.com) is dropped, never sent landing nowhere", () => {
    const post = { title: "T", summary: null, hero: null, lists: null };
    expect(toPushItem(view({ kind: "commander-decklists", key: "post:x", card: null, post, outbound: null }), "b")).toBeNull();
    expect(toPushItem(view({ kind: "commander-decklists", key: "post:x", card: null, post: null, outbound: "/out/wizards/x" }), "b")).toBeNull();
  });
});
