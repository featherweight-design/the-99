// Social R1's actions (PR B): each takes the READER from the session before anything else, and each maps its library result to an outcome the screen draws, so a refusal never reads as done (E12).
// A component test mocks these away, so a write that skipped the session or a mapping would pass everywhere else.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  headers: vi.fn(),
  revalidatePath: vi.fn(),
  after: vi.fn(),
  setDisplayName: vi.fn(),
  setCommander: vi.fn(),
  createInvite: vi.fn(),
  ensureProfile: vi.fn(),
  profileAgeMs: vi.fn(),
  currentUser: vi.fn(),
  revokeInvite: vi.fn(),
  redeemInvite: vi.fn(),
  spendAlreadyFriendsInvite: vi.fn(),
  declineInvite: vi.fn(),
  readInvite: vi.fn(),
  unfriend: vi.fn(),
  createPod: vi.fn(),
  renamePod: vi.fn(),
  deletePod: vi.fn(),
  addMembers: vi.fn(),
  removeMember: vi.fn(),
  leavePod: vi.fn(),
  shareSparesWith: vi.fn(),
  shareSparesWithFriend: vi.fn(),
  askFriendToShareSpares: vi.fn(),
  listOwnDeckFaces: vi.fn(),
  searchFaceCards: vi.fn(),
  listFacePrintings: vi.fn(),
  skipFacePrompt: vi.fn(),
  enforceHit: vi.fn(),
  updateUser: vi.fn(),
  ownDisplayName: vi.fn(),
  captureServerError: vi.fn(),
}));
vi.mock("../../lib/auth", () => ({ requireUserId: m.requireUserId }));
vi.mock("next/headers", () => ({ headers: m.headers }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("@clerk/nextjs/server", () => ({ currentUser: m.currentUser, clerkClient: async () => ({ users: { updateUser: m.updateUser } }) }));
// `enforceHit` lets a hit through (null) unless a test says otherwise.
vi.mock("../../lib/rate/observe", () => ({ enforceHit: async (...a: unknown[]) => (await m.enforceHit(...a)) ?? null }));
vi.mock("../../lib/sentry/capture", () => ({ captureServerError: m.captureServerError }));
class FakeClerkError extends Error {
  constructor(readonly status: number) {
    super(`clerk ${status}`);
  }
}
vi.mock("@clerk/nextjs/errors", () => ({ isClerkAPIResponseError: (e: unknown) => e instanceof FakeClerkError }));
vi.mock("../../lib/social/friends", () => ({
  setDisplayName: m.setDisplayName, ownDisplayName: m.ownDisplayName, createInvite: m.createInvite, ensureProfile: m.ensureProfile, profileAgeMs: m.profileAgeMs, revokeInvite: m.revokeInvite,
  redeemInvite: m.redeemInvite, declineInvite: m.declineInvite, readInvite: m.readInvite, unfriend: m.unfriend,
  spendAlreadyFriendsInvite: m.spendAlreadyFriendsInvite,
}));
vi.mock("../../lib/social/commander", () => ({ setCommander: m.setCommander }));
vi.mock("../../lib/social/pods", () => ({
  createPod: m.createPod, renamePod: m.renamePod, deletePod: m.deletePod, addMembers: m.addMembers,
  removeMember: m.removeMember, leavePod: m.leavePod,
}));
vi.mock("../../lib/social/spares", () => ({ shareSparesWith: m.shareSparesWith, shareSparesWithFriend: m.shareSparesWithFriend, askFriendToShareSpares: m.askFriendToShareSpares }));
vi.mock("../../lib/decks/commander-picker", () => ({
  listOwnDeckFaces: m.listOwnDeckFaces, searchFaceCards: m.searchFaceCards, listFacePrintings: m.listFacePrintings,
}));
vi.mock("../../lib/discovery/face-prompt", () => ({ skipFacePrompt: m.skipFacePrompt }));

import * as actions from "./actions";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";
const POD = "11111111-1111-4111-8111-111111111111";
const FRIEND = "22222222-2222-4222-8222-222222222222";
const headersOf = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });
const open = (over: Record<string, unknown> = {}) => ({
  state: "open", inviterName: "Ana", commander: null, self: false, alreadyFriends: false, friendsSince: null, ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.requireUserId.mockResolvedValue("user_1");
  m.profileAgeMs.mockResolvedValue(null);
  m.headers.mockResolvedValue(headersOf({ host: "staging.the-99.dev", "x-forwarded-proto": "https" }));
  m.after.mockImplementation((fn: () => void) => fn());
});

describe("the session", () => {
  // Every action, called with arguments that would write if the session were not read first.
  const calls: [string, () => Promise<unknown>][] = [
    ["setDisplayNameAction", () => actions.setDisplayNameAction("Ana")],
    ["setCommanderAction", () => actions.setCommanderAction("o")],
    ["createInviteAction", () => actions.createInviteAction()],
    ["revokeInviteAction", () => actions.revokeInviteAction(TOKEN)],
    ["redeemInviteAction", () => actions.redeemInviteAction(TOKEN)],
    ["declineInviteAction", () => actions.declineInviteAction(TOKEN)],
    ["spendFriendLinkAction", () => actions.spendFriendLinkAction(TOKEN)],
    ["unfriendAction", () => actions.unfriendAction(FRIEND)],
    ["createPodAction", () => actions.createPodAction("Tuesday")],
    ["renamePodAction", () => actions.renamePodAction(POD, "Friday")],
    ["deletePodAction", () => actions.deletePodAction(POD)],
    ["addMembersAction", () => actions.addMembersAction(POD, [FRIEND])],
    ["removeMemberAction", () => actions.removeMemberAction(POD, FRIEND)],
    ["leavePodAction", () => actions.leavePodAction(POD)],
    ["shareSparesWithAction", () => actions.shareSparesWithAction(POD, true)],
    ["shareSparesWithFriendAction", () => actions.shareSparesWithFriendAction(FRIEND, true)],
    ["askFriendToShareSparesAction", () => actions.askFriendToShareSparesAction(FRIEND)],
    ["listDeckFacesAction", () => actions.listDeckFacesAction()],
    ["searchFaceCardsAction", () => actions.searchFaceCardsAction("plains")],
    ["listFacePrintingsAction", () => actions.listFacePrintingsAction(FRIEND)],
    ["skipFacePromptAction", () => actions.skipFacePromptAction()],
    ["setSignatureCardAction", () => actions.setSignatureCardAction(FRIEND)],
  ];

  it("covers every exported action", () => {
    const exported = Object.entries(actions).filter(([, v]) => typeof v === "function").map(([k]) => k).sort();
    expect(calls.map(([name]) => name).sort()).toEqual(exported);
  });

  it.each(calls)("%s refuses a signed-out caller, reading nothing and writing nothing", async (_n, call) => {
    m.requireUserId.mockRejectedValue(new Error("unauthenticated"));
    await expect(call()).rejects.toThrow("unauthenticated");
    for (const [key, fn] of Object.entries(m)) {
      if (["requireUserId", "after"].includes(key)) continue;
      expect(fn, key).not.toHaveBeenCalled();
    }
  });
});

describe("your name and face", () => {
  it("refuses an invalid name before writing, and says so", async () => {
    expect(await actions.setDisplayNameAction("   ")).toEqual({ ok: false, reason: "invalid" });
    expect(await actions.setDisplayNameAction("x".repeat(31))).toEqual({ ok: false, reason: "invalid" });
    expect(m.setDisplayName).not.toHaveBeenCalled();
    // A refused shape costs no hit on the display-name rule.
    expect(m.enforceHit).not.toHaveBeenCalled();
  });

  it("never reads a refused write as done", async () => {
    m.setDisplayName.mockResolvedValue(false);
    expect(await actions.setDisplayNameAction("Ana")).toEqual({ ok: false, reason: "noProfile" });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("saves the cleaned name and redraws /friends", async () => {
    m.setDisplayName.mockResolvedValue(true);
    expect(await actions.setDisplayNameAction("  Ana   B ")).toEqual({ ok: true, displayName: "Ana B" });
    expect(m.setDisplayName).toHaveBeenCalledWith("user_1", "Ana B");
    expect(m.revalidatePath).toHaveBeenCalledWith("/friends");
  });

  it("counts a name write on the display-name rule, and refuses over it, writing nothing", async () => {
    m.enforceHit.mockResolvedValue(600);
    expect(await actions.setDisplayNameAction("Ana")).toEqual({ ok: false, reason: "limited" });
    expect(m.enforceHit).toHaveBeenCalledWith("user_1", "display-name");
    expect(m.setDisplayName).not.toHaveBeenCalled();
    expect(m.updateUser).not.toHaveBeenCalled();
  });

  it("mirrors the profile's name as it stands to Clerk's firstName, clearing lastName, after the profile write", async () => {
    m.setDisplayName.mockResolvedValue(true);
    // A later rename already committed: the mirror writes the name of record, not this request's.
    m.ownDisplayName.mockResolvedValue("Ana C");
    await actions.setDisplayNameAction("  Ana   B ");
    await vi.waitFor(() => expect(m.updateUser).toHaveBeenCalledWith("user_1", { firstName: "Ana C", lastName: "" }));
    expect(m.setDisplayName.mock.invocationCallOrder[0]).toBeLessThan(m.ownDisplayName.mock.invocationCallOrder[0]);
  });

  it("runs the mirror after the response, never inside it", async () => {
    m.setDisplayName.mockResolvedValue(true);
    m.ownDisplayName.mockResolvedValue("Ana");
    const later: (() => unknown)[] = [];
    m.after.mockImplementation((fn: () => unknown) => later.push(fn));
    expect(await actions.setDisplayNameAction("Ana")).toEqual({ ok: true, displayName: "Ana" });
    expect(m.ownDisplayName).not.toHaveBeenCalled();
    expect(m.updateUser).not.toHaveBeenCalled();
    await Promise.all(later.map((fn) => fn()));
    expect(m.updateUser).toHaveBeenCalledWith("user_1", { firstName: "Ana", lastName: "" });
  });

  it("writes again when a later rename committed while the mirror was on its way", async () => {
    m.setDisplayName.mockResolvedValue(true);
    m.ownDisplayName.mockResolvedValueOnce("A").mockResolvedValueOnce("B").mockResolvedValue("B");
    await actions.setDisplayNameAction("A");
    await vi.waitFor(() => expect(m.updateUser).toHaveBeenCalledTimes(2));
    expect(m.updateUser).toHaveBeenLastCalledWith("user_1", { firstName: "B", lastName: "" });
  });

  it("never mirrors a refused write to Clerk", async () => {
    m.setDisplayName.mockResolvedValue(false);
    await actions.setDisplayNameAction("Ana");
    expect(m.updateUser).not.toHaveBeenCalled();
  });

  it("keeps the name saved when Clerk refuses the mirror, and reports it", async () => {
    m.setDisplayName.mockResolvedValue(true);
    m.ownDisplayName.mockResolvedValue("Ana");
    m.updateUser.mockRejectedValue(new Error("clerk down"));
    expect(await actions.setDisplayNameAction("Ana")).toEqual({ ok: true, displayName: "Ana" });
    await vi.waitFor(() => expect(m.captureServerError).toHaveBeenCalledWith("name-clerk-mirror", expect.any(Error)));
  });

  it("keeps quiet when Clerk refuses the name itself (a 4xx), so a refused name is not reported on every save", async () => {
    m.setDisplayName.mockResolvedValue(true);
    m.ownDisplayName.mockResolvedValue("Ana");
    m.updateUser.mockRejectedValue(new FakeClerkError(422));
    expect(await actions.setDisplayNameAction("Ana")).toEqual({ ok: true, displayName: "Ana" });
    await vi.waitFor(() => expect(m.updateUser).toHaveBeenCalled());
    await Promise.resolve();
    expect(m.captureServerError).not.toHaveBeenCalled();
  });

  it("passes the commander's refusal through", async () => {
    m.setCommander.mockResolvedValue({ ok: false, reason: "badPrinting" });
    expect(await actions.setCommanderAction("o", "p")).toEqual({ ok: false, reason: "badPrinting" });
    expect(m.setCommander).toHaveBeenLastCalledWith("user_1", "o", "p");
    m.setCommander.mockResolvedValue({ ok: true });
    expect(await actions.setCommanderAction(null)).toEqual({ ok: true });
    expect(m.setCommander).toHaveBeenLastCalledWith("user_1", null, null);
  });
});

describe("friend links", () => {
  it("addresses a new link at the request's own origin (E7)", async () => {
    const expiresAt = new Date("2026-10-22T00:00:00Z");
    m.createInvite.mockResolvedValue({ ok: true, token: TOKEN, expiresAt });
    expect(await actions.createInviteAction()).toEqual({
      ok: true, token: TOKEN, url: `https://staging.the-99.dev/friend/${TOKEN}`, expiresAt,
    });
  });

  it("makes the inviter's profile before the link, so a link made from Home before /friends is redeemable", async () => {
    m.currentUser.mockResolvedValue({ firstName: "Hugh" });
    m.createInvite.mockResolvedValue({ ok: true, token: TOKEN, expiresAt: new Date("2026-10-22T00:00:00Z") });
    await actions.createInviteAction();
    expect(m.ensureProfile).toHaveBeenCalledWith("user_1", "Hugh");
    expect(m.ensureProfile.mock.invocationCallOrder[0]).toBeLessThan(m.createInvite.mock.invocationCallOrder[0]);
  });

  it("makes no link when the origin cannot be read", async () => {
    m.headers.mockResolvedValue(headersOf({}));
    expect(await actions.createInviteAction()).toEqual({ ok: false, reason: "noOrigin" });
    expect(m.createInvite).not.toHaveBeenCalled();
  });

  it("holds at the cap", async () => {
    m.createInvite.mockResolvedValue({ ok: false, reason: "tooMany" });
    expect(await actions.createInviteAction()).toEqual({ ok: false, reason: "tooMany" });
  });

  it("reads a revoke of an ended link as done, and never revokes a malformed token", async () => {
    m.revokeInvite.mockResolvedValue(false);
    expect(await actions.revokeInviteAction(TOKEN)).toEqual({ ok: true, changed: false });
    expect(await actions.revokeInviteAction("../x")).toEqual({ ok: true, changed: false });
    expect(m.revokeInvite).toHaveBeenCalledTimes(1);
  });

  it("passes an accept's refusal through, and defers /friends on success", async () => {
    m.redeemInvite.mockResolvedValue({ ok: false, reason: "self" });
    expect(await actions.redeemInviteAction(TOKEN)).toEqual({ ok: false, reason: "self" });
    expect(m.after).not.toHaveBeenCalled();
    const ok = { ok: true, friend: { publicId: FRIEND }, alreadyFriends: false };
    m.redeemInvite.mockResolvedValue(ok);
    expect(await actions.redeemInviteAction(TOKEN)).toEqual(ok);
    expect(m.after).toHaveBeenCalledTimes(1);
    expect(m.revalidatePath).toHaveBeenCalledWith("/friends");
  });

  it("answers a refused decline from a fresh read, never as declined (E12)", async () => {
    m.declineInvite.mockResolvedValue(false);
    m.readInvite.mockResolvedValue({ state: "expired" });
    expect(await actions.declineInviteAction(TOKEN)).toEqual({ ok: false, reason: "ended" });
    m.readInvite.mockResolvedValue(null);
    expect(await actions.declineInviteAction(TOKEN)).toEqual({ ok: false, reason: "ended" });
    m.readInvite.mockResolvedValue(open({ self: true }));
    expect(await actions.declineInviteAction(TOKEN)).toEqual({ ok: false, reason: "self" });
    m.readInvite.mockResolvedValue(open());
    expect(await actions.declineInviteAction(TOKEN)).toEqual({ ok: false, reason: "failed" });
    m.declineInvite.mockResolvedValue(true);
    expect(await actions.declineInviteAction(TOKEN)).toEqual({ ok: true });
  });
});

describe("the already-friends spend (G4)", () => {
  it("spends through the spend-only write, never the accept, so a view writes no friendship", async () => {
    m.spendAlreadyFriendsInvite.mockResolvedValue(true);
    expect(await actions.spendFriendLinkAction(TOKEN)).toEqual({ ok: true, spent: true });
    expect(m.spendAlreadyFriendsInvite).toHaveBeenCalledWith("user_1", TOKEN);
    expect(m.redeemInvite).not.toHaveBeenCalled();
  });

  it("reports nothing spent when the write found no open link from a friend", async () => {
    m.spendAlreadyFriendsInvite.mockResolvedValue(false);
    expect(await actions.spendFriendLinkAction(TOKEN)).toEqual({ ok: true, spent: false });
    expect(m.redeemInvite).not.toHaveBeenCalled();
  });

  it("refuses a malformed token before any write", async () => {
    expect(await actions.spendFriendLinkAction("nope")).toEqual({ ok: true, spent: false });
    expect(m.spendAlreadyFriendsInvite).not.toHaveBeenCalled();
  });
});

describe("friends and pods", () => {
  it("says when there was no friendship to remove", async () => {
    m.unfriend.mockResolvedValue(false);
    expect(await actions.unfriendAction(FRIEND)).toEqual({ ok: false, reason: "notFriend" });
    m.unfriend.mockResolvedValue(true);
    expect(await actions.unfriendAction(FRIEND)).toEqual({ ok: true });
  });

  it("maps a pod create", async () => {
    m.createPod.mockResolvedValue(null);
    expect(await actions.createPodAction("")).toEqual({ ok: false, reason: "invalid" });
    m.createPod.mockResolvedValue({ id: POD });
    expect(await actions.createPodAction("Tuesday")).toEqual({ ok: true, podId: POD });
  });

  it("tells an invalid name from a pod the reader does not own", async () => {
    expect(await actions.renamePodAction(POD, "x".repeat(41))).toEqual({ ok: false, reason: "invalid" });
    expect(m.renamePod).not.toHaveBeenCalled();
    m.renamePod.mockResolvedValue(false);
    expect(await actions.renamePodAction(POD, "Friday")).toEqual({ ok: false, reason: "notOwner" });
    m.renamePod.mockResolvedValue(true);
    expect(await actions.renamePodAction(POD, " Friday ")).toEqual({ ok: true, name: "Friday" });
  });

  it("reads a delete or a removal that changed nothing as done", async () => {
    m.deletePod.mockResolvedValue(false);
    expect(await actions.deletePodAction(POD)).toEqual({ ok: true, changed: false });
    m.removeMember.mockResolvedValue(true);
    expect(await actions.removeMemberAction(POD, FRIEND)).toEqual({ ok: true, changed: true });
  });

  it("passes the batch add's refusal through", async () => {
    m.addMembers.mockResolvedValue({ ok: false, reason: "notFriend" });
    expect(await actions.addMembersAction(POD, [FRIEND])).toEqual({ ok: false, reason: "notFriend" });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a leave by a non-member, and names how a leave went", async () => {
    m.leavePod.mockResolvedValue("notMember");
    expect(await actions.leavePodAction(POD)).toEqual({ ok: false, reason: "notMember" });
    m.leavePod.mockResolvedValue("handedOn");
    expect(await actions.leavePodAction(POD)).toEqual({ ok: true, outcome: "handedOn" });
  });

  it("refuses sharing with a pod the reader is not in, but reads turning off as done (E12)", async () => {
    m.shareSparesWith.mockResolvedValue(false);
    expect(await actions.shareSparesWithAction(POD, true)).toEqual({ ok: false, reason: "notMember" });
    expect(await actions.shareSparesWithAction(POD, false)).toEqual({ ok: true, on: false });
    expect(m.shareSparesWith).toHaveBeenLastCalledWith("user_1", POD, false);
  });

  it("never turns sharing on from anything but true", async () => {
    m.shareSparesWith.mockResolvedValue(true);
    expect(await actions.shareSparesWithAction(POD, "true")).toEqual({ ok: true, on: false });
    expect(m.shareSparesWith).toHaveBeenLastCalledWith("user_1", POD, false);
  });

  it("refuses sharing directly with someone not a friend, but reads turning off as done (Social R3 addendum)", async () => {
    m.shareSparesWithFriend.mockResolvedValue(false);
    expect(await actions.shareSparesWithFriendAction(FRIEND, true)).toEqual({ ok: false, reason: "notFriend" });
    expect(m.after).not.toHaveBeenCalled();
    expect(await actions.shareSparesWithFriendAction(FRIEND, false)).toEqual({ ok: true, on: false });
    expect(m.shareSparesWithFriend).toHaveBeenLastCalledWith("user_1", FRIEND, false);
  });

  it("shares directly, refreshing after the response, and never turns on from anything but true", async () => {
    m.shareSparesWithFriend.mockResolvedValue(true);
    expect(await actions.shareSparesWithFriendAction(FRIEND, true)).toEqual({ ok: true, on: true });
    expect(m.shareSparesWithFriend).toHaveBeenLastCalledWith("user_1", FRIEND, true);
    expect(m.after).toHaveBeenCalled();
    expect(await actions.shareSparesWithFriendAction(FRIEND, "true")).toEqual({ ok: true, on: false });
    expect(m.shareSparesWithFriend).toHaveBeenLastCalledWith("user_1", FRIEND, false);
  });

  it("refuses an ask to share, writing nothing, until the spare-share kind is live (PR C)", async () => {
    expect(await actions.askFriendToShareSparesAction(FRIEND)).toEqual({ ok: false, reason: "unavailable" });
    expect(m.askFriendToShareSpares).not.toHaveBeenCalled();
    expect(m.after).not.toHaveBeenCalled();
  });

  describe("once the spare-share kind is live", () => {
    // `SPARE_SHARE_LIVE` is a constant, so the live mapping is reached through a fresh copy of the module that reads it true.
    const live = async () => {
      vi.resetModules();
      vi.doMock("../../lib/feed/flag", async () => ({ ...(await vi.importActual<object>("../../lib/feed/flag")), SPARE_SHARE_LIVE: true }));
      const fresh = await import("./actions");
      vi.doUnmock("../../lib/feed/flag");
      return fresh;
    };

    it("asks as the session's reader and redraws after the response", async () => {
      const a = await live();
      m.askFriendToShareSpares.mockResolvedValue({ ok: true });
      expect(await a.askFriendToShareSparesAction(FRIEND)).toEqual({ ok: true });
      expect(m.askFriendToShareSpares).toHaveBeenLastCalledWith("user_1", FRIEND);
      expect(m.after).toHaveBeenCalledTimes(1);
    });

    it("maps held with its date as a string, already and not-friend, redrawing nothing", async () => {
      const a = await live();
      const at = new Date("2026-11-20T09:00:00Z");
      m.askFriendToShareSpares.mockResolvedValueOnce({ ok: false, reason: "held", askedAt: at });
      expect(await a.askFriendToShareSparesAction(FRIEND)).toEqual({ ok: false, reason: "held", askedAt: at.toISOString() });
      m.askFriendToShareSpares.mockResolvedValueOnce({ ok: false, reason: "already" });
      expect(await a.askFriendToShareSparesAction(FRIEND)).toEqual({ ok: false, reason: "already" });
      m.askFriendToShareSpares.mockResolvedValueOnce({ ok: false, reason: "not-friend" });
      expect(await a.askFriendToShareSparesAction(FRIEND)).toEqual({ ok: false, reason: "notFriend" });
      expect(m.after).not.toHaveBeenCalled();
    });
  });
});

describe("the signature card", () => {
  const CARD = "33333333-3333-4333-8333-333333333333";
  it("reads the deck row for the session's reader", async () => {
    m.listOwnDeckFaces.mockResolvedValue([]);
    expect(await actions.listDeckFacesAction()).toEqual({ ok: true, tiles: [] });
    expect(m.listOwnDeckFaces).toHaveBeenCalledWith("user_1");
  });

  it("hands the search its query as given", async () => {
    m.searchFaceCards.mockResolvedValue([]);
    expect(await actions.searchFaceCardsAction(42)).toEqual({ ok: true, hits: [] });
    expect(m.searchFaceCards).toHaveBeenCalledWith(42);
  });

  it("refuses a printings screen for a malformed id without reading, and one the catalog has not got", async () => {
    expect(await actions.listFacePrintingsAction("nope")).toEqual({ ok: false, reason: "noCard" });
    expect(m.listFacePrintings).not.toHaveBeenCalled();
    m.listFacePrintings.mockResolvedValue(null);
    expect(await actions.listFacePrintingsAction(CARD)).toEqual({ ok: false, reason: "noCard" });
    expect(m.listFacePrintings).toHaveBeenCalledWith(CARD);
  });

  it("stops asking for the session's reader, and redraws Home", async () => {
    m.skipFacePrompt.mockResolvedValue(false);
    expect(await actions.skipFacePromptAction()).toEqual({ ok: true });
    expect(m.skipFacePrompt).toHaveBeenCalledWith("user_1");
    expect(m.revalidatePath).toHaveBeenCalledWith("/");
  });

  it("makes a profile before a pick from Home, then saves it and redraws Home, /friends after the response", async () => {
    m.profileAgeMs.mockResolvedValue(null);
    m.currentUser.mockResolvedValue({ firstName: "Sam", publicMetadata: {} });
    m.setCommander.mockResolvedValue({ ok: true });
    expect(await actions.setSignatureCardAction(CARD, null)).toEqual({ ok: true });
    expect(m.ensureProfile).toHaveBeenCalledWith("user_1", "Sam");
    expect(m.ensureProfile.mock.invocationCallOrder[0]).toBeLessThan(m.setCommander.mock.invocationCallOrder[0]);
    expect(m.setCommander).toHaveBeenCalledWith("user_1", CARD, null);
    expect(m.revalidatePath).toHaveBeenCalledWith("/");
    expect(m.after).toHaveBeenCalled();
    expect(m.revalidatePath).toHaveBeenCalledWith("/friends");
  });

  it("refuses a null card from Home without writing, and passes a refusal through", async () => {
    expect(await actions.setSignatureCardAction(null)).toEqual({ ok: false, reason: "noCard" });
    expect(m.setCommander).not.toHaveBeenCalled();
    m.profileAgeMs.mockResolvedValue(1e12);
    m.setCommander.mockResolvedValue({ ok: false, reason: "badPrinting" });
    expect(await actions.setSignatureCardAction(CARD, "x")).toEqual({ ok: false, reason: "badPrinting" });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });
});
