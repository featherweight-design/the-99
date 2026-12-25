import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SwitchSnapshot } from "../flags/resolve";

// The Accounts loaders over mocked reads (admin plan 9b): the list's order (the allowance owner first,
// not every admin), and which ids `loadAccountPage` knows: a listed account, one named only by a
// membership, an override or `model_calls`, a stranger (null), and an unread snapshot that still finds
// a membership through `namedByRows`. The `system` sentinel is the 404 before any read.

const listAccounts = vi.fn();
const readSwitchSnapshot = vi.fn<() => Promise<SwitchSnapshot | null>>();
const loadGroupHeads = vi.fn();
const readAllowance = vi.fn();
const execute = vi.fn();
let owner: string | null = null;
let called: { one: number }[] = [];
let spend: { userId: string; micro: string }[] = [];

// One chainable select per query, answered by its projection: what each loader read is.
function select(projection: Record<string, unknown>) {
  const keys = Object.keys(projection).sort().join(",");
  const result =
    keys === "one" ? called
    : keys === "micro,userId" ? spend
    : [];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "where", "groupBy", "limit"]) chain[m] = () => chain;
  chain.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return chain;
}

vi.mock("../../db", () => ({ db: { select: (p: Record<string, unknown>) => select(p), execute: (q: unknown) => execute(q) } }));
vi.mock("./accounts", async (orig) => ({ ...(await orig<typeof import("./accounts")>()), listAccounts: () => listAccounts() }));
vi.mock("../flags/snapshot", () => ({ readSwitchSnapshot: () => readSwitchSnapshot() }));
const readAccountFeedback = vi.fn();
vi.mock("./feedback", () => ({ readAccountFeedback: (...a: unknown[]) => readAccountFeedback(...a) }));
vi.mock("./groups", () => ({ loadGroupHeads: () => loadGroupHeads() }));
// The invite reads have their own statement (`invites.ts`); here each answers an account with no invites at all.
const readEveryInvite = vi.fn();
const readAccountInvites = vi.fn();
vi.mock("./invites", () => ({ readEveryInvite: () => readEveryInvite(), readAccountInvites: (...a: unknown[]) => readAccountInvites(...a) }));
vi.mock("../model/allowance", () => ({
  readAllowance: (...a: unknown[]) => readAllowance(...a),
  freeRulesFor: async (_q: unknown, ids: string[]) => new Map(ids.map((id) => [id, { limit: 5, windowMs: 24 * 60 * 60 * 1000 }])),
  modelOwnerUserId: () => owner,
  ownerShareMicro: () => 5_000_000,
}));

const { loadAccountPage, loadAccountsList } = await import("./account-page");

const G = "11111111-1111-4111-8111-111111111111";
const HUGH = { id: "user_hugh", name: "Hugh", email: "h•••@e•••.com", named: true };
const ADAM = { id: "user_adam", name: "Adam", email: null, named: true };
const empty: SwitchSnapshot = { overrides: [], groupOf: new Map() };

beforeEach(() => {
  owner = null;
  called = [];
  spend = [];
  listAccounts.mockReset().mockResolvedValue({ accounts: [HUGH], clerk: "ok" });
  readSwitchSnapshot.mockReset().mockResolvedValue(empty);
  loadGroupHeads.mockReset().mockResolvedValue([{ id: G, name: "friends", description: null }]);
  readAllowance.mockReset().mockResolvedValue({ used: 0, limit: 5, reopensAt: null, nextAt: null });
  execute.mockReset().mockResolvedValue({ rows: [] });
  readEveryInvite.mockReset().mockResolvedValue({ balances: new Map(), open: [], edges: [] });
  readAccountInvites.mockReset().mockResolvedValue({ held: undefined, open: [], edges: [], events: [], holdsUntil: [] });
  readAccountFeedback.mockReset().mockResolvedValue(null);
});

describe("the invite figures (M1, M2)", () => {
  const now = new Date("2026-10-13T12:00:00Z");
  const later = new Date("2026-10-15T12:00:00Z");
  it("gives each listed row its invites left and waiting, and names its inviter from Clerk", async () => {
    listAccounts.mockResolvedValue({ accounts: [HUGH, ADAM], clerk: "ok" });
    readEveryInvite.mockResolvedValue({
      balances: new Map([[ADAM.id, 3]]),
      open: [{ userId: ADAM.id, kind: "email", state: "reserved", qrExpiresAt: null, holdsUntil: later }],
      edges: [{ inviter: HUGH.id, invitee: ADAM.id, kind: "email", joinedAt: now }],
    });
    const rows = (await loadAccountsList(now)).rows;
    expect(rows.find((r) => r.id === ADAM.id)!.invites).toEqual({ left: 2, waiting: 1, invitedBy: { kind: "account", id: HUGH.id, name: "Hugh", joinedAt: now } });
    expect(rows.find((r) => r.id === HUGH.id)!.invites).toEqual({ left: 0, waiting: 0, invitedBy: { kind: "founder" } });
  });

  it("draws the Invites tile fifth, and reads the account's history at the page's limit for the viewer", async () => {
    readAccountInvites.mockResolvedValue({
      held: 4, open: [], edges: [{ inviter: HUGH.id, invitee: null, kind: "qr", joinedAt: new Date(now.getTime() + 3_600_000) }],
      events: [{ at: now, actorId: "user_viewer", kind: "invites_set", userId: HUGH.id, oldValue: "1", newValue: "4" }], holdsUntil: [],
    });
    const page = (await loadAccountPage(HUGH.id, "user_viewer", later))!;
    expect(page.tiles.at(-1)).toEqual({ key: "invites", label: "Invites", figure: "4", sub: "0 waiting · 1 spent" });
    expect(readAccountInvites).toHaveBeenCalledWith(HUGH.id, 100);
    expect(page.invites.history.map((h) => h.what)).toEqual(["deleted account joined on Hugh’s invite", "You set Hugh’s invites: 1 → 4"]);
  });
});

describe("loadAccountsList", () => {
  it("puts the allowance owner first, then A to Z, even when another admin sorts earlier", async () => {
    owner = HUGH.id;
    // `listAccounts` puts every admin first; Adam (an admin, not the owner) arrives ahead of Hugh.
    listAccounts.mockResolvedValue({ accounts: [ADAM, HUGH, { id: "user_bea", name: "Bea", email: null, named: true }], clerk: "ok" });
    const list = await loadAccountsList(new Date("2026-10-13T12:00:00Z"));
    expect(list.rows.map((r) => r.id)).toEqual(["user_hugh", "user_adam", "user_bea"]);
  });

  it("reads memberships on their own when the snapshot is unread, never drawing a real group as none", async () => {
    readSwitchSnapshot.mockResolvedValue(null);
    listAccounts.mockResolvedValue({ accounts: [HUGH], clerk: "ok" });
    execute.mockResolvedValue({ rows: [{ user_id: HUGH.id, group_id: G }] });
    expect((await loadAccountsList()).rows[0].group).toMatchObject({ id: G });
  });

  it("orders A to Z with no owner set", async () => {
    listAccounts.mockResolvedValue({ accounts: [HUGH, ADAM], clerk: "ok" });
    expect((await loadAccountsList()).rows.map((r) => r.id)).toEqual(["user_adam", "user_hugh"]);
  });
});

describe("loadAccountPage", () => {
  it("answers null for the system sentinel, reading nothing", async () => {
    expect(await loadAccountPage("system", "user_viewer")).toBeNull();
    expect(listAccounts).not.toHaveBeenCalled();
    expect(readSwitchSnapshot).not.toHaveBeenCalled();
  });

  it("draws a listed account by its Clerk name", async () => {
    const page = await loadAccountPage(HUGH.id, "user_viewer");
    expect(page).toMatchObject({ id: HUGH.id, name: "Hugh", email: "h•••@e•••.com", overridesRead: true, group: null });
  });

  it("carries the account's feedback counts with its age, or null when it sent none (C8)", async () => {
    expect((await loadAccountPage(HUGH.id, "user_viewer"))!.feedback).toBeNull();
    const now = new Date("2026-12-20T12:00:00Z");
    readAccountFeedback.mockResolvedValue({ problems: 2, checkIns: 1, open: 1, newest: "2026-12-20T10:00:00.000Z", href: "/admin/feedback?account=x" });
    const page = (await loadAccountPage(HUGH.id, "user_viewer", now))!;
    expect(readAccountFeedback).toHaveBeenCalledWith(HUGH.id);
    expect(page.feedback).toMatchObject({ problems: 2, checkIns: 1, open: 1, newestAgo: "2h ago" });
  });

  it("draws an account known only by a membership, with its group", async () => {
    readSwitchSnapshot.mockResolvedValue({ overrides: [], groupOf: new Map([["user_ghost", G]]) });
    expect(await loadAccountPage("user_ghost", "user_viewer")).toMatchObject({ name: "Account ·host", group: { id: G, name: "friends" } });
  });

  it("draws an account known only by an account override", async () => {
    readSwitchSnapshot.mockResolvedValue({
      overrides: [{ switchName: "PUSH_ENABLED", scope: "user", groupId: null, userId: "user_ghost", value: "on" }],
      groupOf: new Map(),
    });
    expect(await loadAccountPage("user_ghost", "user_viewer")).toMatchObject({ id: "user_ghost" });
  });

  it("draws an account known only by its model_calls rows", async () => {
    called = [{ one: 1 }];
    expect(await loadAccountPage("user_ghost", "user_viewer")).toMatchObject({ id: "user_ghost" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("answers null for an id nothing names", async () => {
    expect(await loadAccountPage("user_stranger", "user_viewer")).toBeNull();
  });

  it("with the snapshot unread, still finds a membership and its group through their own reads, and says the overrides did not load", async () => {
    readSwitchSnapshot.mockResolvedValue(null);
    execute.mockImplementation(async (q: SQL) => {
      const text = new PgDialect().sqlToQuery(q).sql;
      if (text.includes("union all")) return { rows: [{ "?column?": 1 }] };
      return { rows: [{ user_id: "user_ghost", group_id: G }] };
    });
    const page = await loadAccountPage("user_ghost", "user_viewer");
    expect(page).toMatchObject({ id: "user_ghost", overridesRead: false, group: { id: G } });
    execute.mockResolvedValue({ rows: [] });
    expect(await loadAccountPage("user_stranger", "user_viewer")).toBeNull();
  });
});

describe("windowWhere", () => {
  it("counts a player's own unfunded presses only, as readAllowance does", async () => {
    const { PgDialect } = await import("drizzle-orm/pg-core");
    const { windowWhere } = await import("./account-page");
    const q = new PgDialect().sqlToQuery(windowWhere(new Date("2026-10-13T12:00:00Z"))!);
    expect(q.sql).toContain('"model_calls"."origin" = $');
    expect(q.params).toContain("player");
    // A week back, the longest free window: each account's own rule drops what its window does not hold.
    expect(q.params).toContain("2026-10-06T12:00:00.000Z");
    expect(q.sql).toContain('"model_calls"."credit_grant_id" is null');
  });
});
