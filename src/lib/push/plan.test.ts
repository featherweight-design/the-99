import { describe, expect, it } from "vitest";

import type { PushItem } from "./message";
import { planDevice, type Device, type OutboxRow } from "./plan";

const at = (iso: string) => new Date(iso);
// New York is UTC-4 in October: 21:00 is 01:00Z, 09:00 is 13:00Z.
const device: Device = { id: "d1", createdAt: at("2026-10-01T00:00:00Z"), timeZone: "America/New_York" };
const row = (id: string, created: string): OutboxRow => ({ id, itemKey: `item:${id}`, createdAt: at(created) });
const drop = (id: string, batch = "b1"): PushItem => ({ kind: "price-drop", key: `item:${id}`, batch, oracleId: `o-${id}`, card: `Card ${id}`, wasCents: 800, nowCents: 500, image: null });
const combo = (id: string, batch = "b1"): PushItem => ({ kind: "combo", key: `item:${id}`, batch, oracleId: `o-${id}`, variantId: null, a: "A", b: "B", added: "B", image: null });
const ask = (id: string): PushItem => ({ kind: "spare-request", key: `item:${id}`, batch: id, friend: "Peter", card: "Lathliss", image: null });
const post = (id: string, title: string, kind: "secret-lair" | "commander-decklists" | "wizards-news" = "wizards-news"): PushItem =>
  ({ kind, key: `item:${id}`, batch: `${kind}:2026-10-22`, title, excerpt: null, image: null, href: `/out/wizards/${id}` });
const items = (...xs: PushItem[]) => new Map(xs.map((x) => [x.key.slice(5), x]));
const NOON = at("2026-10-22T16:00:00Z"); // 12:00 in New York

describe("planDevice", () => {
  it("holds everything inside the device's held hours and covers nothing", () => {
    const night = at("2026-10-22T03:00:00Z"); // 23:00 local
    const plan = planDevice([row("1", "2026-10-22T02:00:00Z")], items(drop("1")), device, night);
    expect(plan).toEqual({ sends: [], covered: [], held: true });
  });

  it("sends what arrived in the daytime as ONE live push per kind and batch, and covers its rows", () => {
    const rows = [row("1", "2026-10-22T14:00:00Z"), row("2", "2026-10-22T14:01:00Z"), row("3", "2026-10-22T14:02:00Z")];
    const plan = planDevice(rows, items(drop("1"), drop("2"), combo("3")), device, NOON);
    expect(plan.held).toBe(false);
    expect(plan.sends.map((s) => s.message.tag)).toEqual(["price-drop", "combo"]);
    expect(plan.sends[0]?.rowIds).toEqual(["1", "2"]);
    expect(plan.sends[0]?.message.title).toBe("2 cards on your wishlist got cheaper");
    expect([...plan.covered].sort()).toEqual(["1", "2", "3"]);
  });

  it("sends what arrived overnight as ONE push per kind at the release, whatever the batch", () => {
    // Both arrived between 21:00 and 09:00 local (01:00Z to 13:00Z), in different batches.
    const rows = [row("1", "2026-10-22T03:00:00Z"), row("2", "2026-10-22T09:00:00Z")];
    const plan = planDevice(rows, items(drop("1", "a"), drop("2", "b")), device, at("2026-10-22T13:05:00Z"));
    expect(plan.sends).toHaveLength(1);
    expect(plan.sends[0]?.rowIds).toEqual(["1", "2"]);
  });

  it("keeps live and overnight arrivals of one kind as two pushes, same tag", () => {
    const rows = [row("1", "2026-10-22T03:00:00Z"), row("2", "2026-10-22T13:30:00Z")];
    const plan = planDevice(rows, items(drop("1"), drop("2")), device, NOON);
    expect(plan.sends).toHaveLength(2);
    expect(new Set(plan.sends.map((s) => s.message.tag))).toEqual(new Set(["price-drop"]));
  });

  it("sends in the order the news happened, so the newest is last and wins the tag on the device", () => {
    // A daytime drop from yesterday afternoon (live), the overnight one (release), a drop from this morning after 09:00 (live).
    const rows = [row("1", "2026-10-22T13:30:00Z"), row("2", "2026-10-22T03:00:00Z"), row("3", "2026-10-21T18:00:00Z")];
    const plan = planDevice(rows, items(drop("1", "late"), drop("2", "night"), drop("3", "early")), device, at("2026-10-22T14:00:00Z"));
    const order = plan.sends.map((s) => s.rowIds.join());
    expect(order).toEqual(["3", "2", "1"]);
  });

  it("never merges spare requests, live or on release, and sends them in the morning after a night's hold", () => {
    const rows = [row("1", "2026-10-22T03:00:00Z"), row("2", "2026-10-22T04:00:00Z")];
    expect(planDevice(rows, items(ask("1"), ask("2")), device, at("2026-10-22T13:05:00Z")).sends).toHaveLength(2);
  });

  it("covers, without sending, a row from before the device existed", () => {
    const young: Device = { ...device, createdAt: at("2026-10-22T15:00:00Z") };
    const plan = planDevice([row("1", "2026-10-22T14:00:00Z")], items(drop("1")), young, NOON);
    expect(plan.sends).toEqual([]);
    expect(plan.covered).toEqual(["1"]);
  });

  it("leaves a row with no resolved item alone: neither sent nor covered", () => {
    const plan = planDevice([row("1", "2026-10-22T14:00:00Z")], new Map(), device, NOON);
    expect(plan).toEqual({ sends: [], covered: [], held: false });
  });

  it("judges each device in its own zone", () => {
    const tokyo: Device = { ...device, id: "d2", timeZone: "Asia/Tokyo" };
    const r = [row("1", "2026-10-22T14:00:00Z")];
    // 16:00Z is 12:00 in New York (not held) and 01:00 the next day in Tokyo (held).
    expect(planDevice(r, items(drop("1")), device, NOON).held).toBe(false);
    expect(planDevice(r, items(drop("1")), tokyo, NOON).held).toBe(true);
  });
});

describe("planDevice, the seat notice and the overnight hold (Rule 0 revisions, item 6)", () => {
  const TABLE_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const TABLE_B = "7a1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  const seat = (tableId: string): PushItem => ({ kind: "rule_zero_seat", key: `table:${tableId}`, batch: `table:${tableId}`, tableId, host: "Colin", pod: "Thursday night", deck: null });
  const seatRow = (id: string, created: string): OutboxRow => ({ id, itemKey: `table:${id}`, createdAt: at(created) });
  const night = at("2026-10-22T03:00:00Z"); // 23:00 in New York, inside the held hours

  it("sends a seat notice at 23:00 local, when every other kind is held", () => {
    const plan = planDevice([seatRow("s1", "2026-10-22T02:55:00Z")], new Map([["s1", seat(TABLE_A)]]), device, night);
    expect(plan.sends).toHaveLength(1);
    expect(plan.sends[0]?.message.route).toBe(`/friends/table/${TABLE_A}`);
    expect(plan.sends[0]?.rowIds).toEqual(["s1"]);
    expect(plan.covered).toEqual(["s1"]);
  });

  it("still holds the other kinds beside it, covering only the seat row", () => {
    const rows = [seatRow("s1", "2026-10-22T02:55:00Z"), row("1", "2026-10-22T02:50:00Z")];
    const plan = planDevice(rows, new Map([["s1", seat(TABLE_A)], ["1", drop("1")]]), device, night);
    expect(plan.sends.map((s) => s.message.tag)).toEqual([`rule_zero_seat:table:${TABLE_A}`]);
    expect(plan.covered).toEqual(["s1"]);
  });

  it("never merges two tables into one push", () => {
    const rows = [seatRow("a", "2026-10-22T14:00:00Z"), seatRow("b", "2026-10-22T14:01:00Z")];
    const map = new Map([["a", seat(TABLE_A)], ["b", seat(TABLE_B)]]);
    expect(planDevice(rows, map, device, NOON).sends).toHaveLength(2);
  });
});

describe("planDevice, a drop's sale push (drop alerts)", () => {
  const sale: PushItem = {
    kind: "secret-lair", sale: true, key: "item:s1", batch: "item:s1", title: "Secret Lair x Avatar", onSaleAt: at("2026-11-09T17:00:00Z"),
    preQueueAt: at("2026-11-09T16:00:00Z"), zone: "America/Los_Angeles", image: null, href: "/out/wizards/s1",
  };
  const send = (timeZone: string) => planDevice([row("s1", "2026-11-09T15:45:00Z")], items(sale), { ...device, timeZone }, at("2026-11-09T15:50:00Z")).sends[0]?.message;

  it("says the hour in the device's own zone, unlabelled", () => {
    expect(send("America/New_York")?.title).toBe("Pre-queue opens at 11 a.m.");
    expect(send("America/Chicago")?.title).toBe("Pre-queue opens at 10 a.m.");
  });
  it("reads the store's zone, labelled, for the default UTC and for a zone the runtime does not know", () => {
    expect(send("UTC")?.title).toBe("Pre-queue opens at 8 a.m. PT");
    expect(send("Mars/Olympus")?.title).toBe("Pre-queue opens at 8 a.m. PT");
  });

  it("sends a run's Wizards posts one each, after the other news, lowest rank first, so a rules post is the last sent (#3894)", () => {
    // The rules post arrived FIRST; the promo and a drop after it. A price drop in the same run keeps its time order, ahead of the posts.
    const rows = [row("1", "2026-10-22T14:00:00Z"), row("2", "2026-10-22T14:01:00Z"), row("3", "2026-10-22T14:02:00Z"), row("4", "2026-10-22T14:03:00Z")];
    const plan = planDevice(rows, items(post("1", "Commander Brackets Beta Update"), post("2", "Holiday Promo Card"), post("3", "Secret Lair: Doomsdrop", "secret-lair"), drop("4")), device, NOON);
    expect(plan.sends.map((s) => s.rowIds.join())).toEqual(["4", "2", "3", "1"]);
    expect(new Set(plan.sends.map((s) => s.message.tag)).size).toBe(4);
    expect([...plan.covered].sort()).toEqual(["1", "2", "3", "4"]);
  });

  it("orders the morning release of posts by rank too, and posts of one rank by when they happened", () => {
    const rows = [row("1", "2026-10-22T03:00:00Z"), row("2", "2026-10-22T04:00:00Z"), row("3", "2026-10-22T05:00:00Z"), row("4", "2026-10-22T13:30:00Z")];
    const plan = planDevice(rows, items(post("1", "Commander Banned and Restricted Announcement"), post("2", "News A"), post("3", "News B"), post("4", "Commander Brackets Beta Update")), device, at("2026-10-22T14:00:00Z"));
    expect(plan.sends.map((s) => s.rowIds.join())).toEqual(["2", "3", "1", "4"]);
  });
});
