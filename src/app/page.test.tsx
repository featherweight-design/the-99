// Home's arrivals banner (upcoming precons, plan PR 3): no longer read (the feed carries new precons) and handed to the
// dashboard as a null `arrivals`. Every other loader is stubbed; what is asserted is the element the page returns and
// whether the banner was read.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fragment, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { landingCopy } from "../lib/copy/landing";
import { openSignUpCopy } from "../lib/copy/open-sign-up";

const stub = vi.hoisted(() => ({
  env: {} as Record<string, string>,
  uniqueCards: 10,
  decks: [] as unknown[],
  arrivals: vi.fn(),
  receipt: vi.fn(),
  homeFriends: vi.fn(),
  tables: vi.fn(async () => []),
  logGames: vi.fn(async () => []),
  drops: vi.fn(async () => []),
  inviteCount: vi.fn(),
  tourSeen: null as Date | null,
  admin: false,
  noteDue: vi.fn(async (..._a: unknown[]) => false),
  respend: vi.fn(async (..._a: unknown[]) => undefined),
  redirect: vi.fn((to: string): never => { throw new Error(`redirect:${to}`); }),
  loadFeed: vi.fn(),
  feedOffer: vi.fn(async (..._a: unknown[]): Promise<unknown> => null),
  pool: vi.fn(async () => ({ collection: new Map() })),
  feedAfter: vi.fn(() => async () => {}),
  after: vi.fn(),
  userId: "user_1" as string | null,
  landing: vi.fn(async (): Promise<unknown> => null),
  signUpIsOpen: vi.fn(async () => false),
  landingMeta: vi.fn(async (): Promise<unknown> => null),
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), after: stub.after }));
vi.mock("../lib/feed/upcoming", async (orig) => ({ ...(await orig<object>()), loadUpcomingDrops: stub.drops }));
vi.mock("../lib/zone/server", () => ({ resolveZone: async () => null }));
vi.mock("../lib/feed/home", async (orig) => ({ ...(await orig<object>()), loadHomeFeed: stub.loadFeed, loadFeedOffer: stub.feedOffer, homeFeedAfter: stub.feedAfter }));

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: stub.userId }) }));
vi.mock("./landing-entry", () => ({ SignedOutLanding: stub.landing, signUpIsOpen: stub.signUpIsOpen, landingMetadata: stub.landingMeta }));
vi.mock("@clerk/nextjs", () => ({ SignInButton: () => null }));
vi.mock("../lib/flags/request", () => ({ requestFlags: async () => stub.env as NodeJS.ProcessEnv }));
vi.mock("../lib/cache/page-cache", () => ({
  cachePageForUser: async (_u: string, _p: string, k: string[], load: (env: NodeJS.ProcessEnv) => Promise<{ value: unknown }>, env: NodeJS.ProcessEnv) =>
    (cacheKeys.seen.push(k), (await load(env)).value),
}));
vi.mock("../lib/home/summary", () => ({
  getCollectionStats: async () => ({ totalCards: stub.uniqueCards, uniqueCards: stub.uniqueCards }),
  getCollectionLastUpdated: async () => null,
}));
vi.mock("../lib/decks/read", () => ({ listDecksWithStats: async () => stub.decks }));
vi.mock("../lib/recs/ranked-list", () => ({ getRankedList: async () => ({ items: [], degraded: false }) }));
const cacheKeys = vi.hoisted(() => ({ seen: [] as string[][] }));
const rollup = vi.hoisted(() => ({ load: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({})), store: vi.fn(async (..._a: unknown[]): Promise<string | null> => "manapool") }));
vi.mock("../lib/decks/shopping-rollup", () => ({ loadShoppingRollup: rollup.load }));
vi.mock("../lib/stores/preference", () => ({ readerStoreOrNull: rollup.store }));
const tradeAsk = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<null> => null));
vi.mock("../lib/social/trade-ask", () => ({ loadTradeAsk: tradeAsk }));
vi.mock("../lib/recs/home-novelty", () => ({ loadUnplayedCounts: async () => null }));
vi.mock("../lib/recs/ready-to-build", () => ({ readySlice: () => ({ shown: [] }) }));
vi.mock("../lib/collection/owned-printings", () => ({ withOwnedCardArt: async () => [] }));
vi.mock("../lib/recs/recommend", () => ({ loadCollectionPool: stub.pool }));
vi.mock("../lib/decks/availability-query", () => ({ loadAvailability: async () => new Map() }));
vi.mock("../lib/commanders/in-use", () => ({ receiptCountsByCommander: () => new Map() }));
vi.mock("../lib/home/commitments", () => ({ commitmentFigures: () => null }));
vi.mock("../lib/precons/banner", () => ({ loadArrivalsBanner: stub.arrivals }));
vi.mock("../lib/precons/pick-receipt-read", () => ({ readPickReceipt: stub.receipt }));
vi.mock("../lib/social/home-friends", () => ({ loadHomeFriends: stub.homeFriends }));
vi.mock("../lib/invites/read", () => ({ loadInviteCount: stub.inviteCount }));
vi.mock("../lib/social/rule-zero-home", () => ({ loadHomeTables: stub.tables }));
vi.mock("../lib/social/rule-zero-log-home", async (orig) => ({ ...(await orig<object>()), loadHomeLogGames: stub.logGames }));
vi.mock("../lib/admin/access", async (orig) => ({ ...(await orig<object>()), isAdmin: () => stub.admin }));
vi.mock("./friends/sender-profile", () => ({ ensureSenderProfile: stub.respend }));
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), redirect: stub.redirect }));
vi.mock("../lib/discovery/tester-note", async (orig) => ({ ...(await orig<object>()), testerNoteDue: stub.noteDue }));
const reward = vi.hoisted(() => ({ note: vi.fn(async (..._a: unknown[]): Promise<unknown> => null), state: vi.fn(async (..._a: unknown[]): Promise<unknown> => null) }));
vi.mock("../lib/rewards/launch-note", async (orig) => ({ ...(await orig<object>()), readLaunchNote: reward.note }));
vi.mock("../lib/rewards/read", () => ({ readRewardsState: reward.state }));
vi.mock("../lib/discovery/tour", async (orig) => ({
  ...(await orig<object>()),
  readTourSeen: async () => stub.tourSeen,
}));

const { default: RawHomePage, generateMetadata } = await import("./page");
const { Dashboard } = await import("../components/home/dashboard");
const { FirstRunChecklist } = await import("../components/home/first-run");
const { PreconPickReceipt } = await import("../components/home/precon-pick-receipt");
const { HomeTour } = await import("../components/discovery/home-tour");
const { CheckInPrompt } = await import("../components/feedback/check-in-prompt");
const { RefreshOnReturn } = await import("../components/shell/refresh-on-return");

// A dashboard Home always ends in two mounts that draw nothing on arrival, the tour's (`?tour=1`, always on) and the
// refresh on a return: the other tests read the page itself, so this hands them the element before the mounts. The tour's own tests call `RawHomePage`.
const HomePage: typeof RawHomePage = async (...args) => {
  const page = (await RawHomePage(...args)) as ReactElement<{ children?: ReactElement[] }>;
  const kids = page.type === Fragment ? ([] as ReactElement[]).concat(page.props.children ?? []) : [];
  return kids.length === 3 && kids[1]?.type === HomeTour && kids[2]?.type === RefreshOnReturn ? kids[0] : page;
};
const { TesterNote } = await import("../components/about/reference/tester-note");
const { LaunchNoteOnHome } = await import("../components/about/reference/launch-note");
const { TESTER_NOTE_PREVIEW } = await import("../lib/discovery/tester-note-preview");
const { PushLanding } = await import("../components/push/push-landing");
const { DeletedToast } = await import("../components/landing/deleted-toast");

const BANNER = { lines: [{ kind: "set", code: "trc", name: "Star Trek Commander", revealed: 15 }], href: "/decks/precons?sort=newest#announced", keys: ["trc"] };
const ON = {};

beforeEach(() => {
  stub.env = { ...ON };
  stub.uniqueCards = 10;
  stub.decks = [];
  stub.arrivals.mockReset();
  stub.arrivals.mockResolvedValue(BANNER);
  stub.receipt.mockReset();
  stub.homeFriends.mockReset();
  stub.inviteCount.mockReset();
  stub.loadFeed.mockReset();
  stub.feedOffer.mockReset();
  stub.feedOffer.mockResolvedValue(null);
  stub.pool.mockClear();
  stub.feedAfter.mockClear();
  stub.after.mockReset();
  rollup.load.mockClear();
  rollup.store.mockReset();
  rollup.store.mockResolvedValue("manapool");
});

// Store choice (#3200): the Commitments row's To buy figure is read in the reader's store, never a mix.
describe("Home's store", () => {
  it("prices the shopping roll-up in the reader's store", async () => {
    rollup.store.mockResolvedValue("tcgplayer");
    await HomePage();
    expect(rollup.load).toHaveBeenCalledWith("user_1", undefined, "tcgplayer");
    // Keyed on the store, so a store change never serves the other store's cached total.
    expect(cacheKeys.seen.at(-1)?.at(-1)).toBe("tcgplayer");
  });

  it("reads the feed in the reader's store, so a price drop's press goes there", async () => {
    rollup.store.mockResolvedValue("tcgplayer");
    stub.loadFeed.mockResolvedValue({ chosen: true, items: [], lead: null, unseen: 0, on: [] });
    await HomePage();
    expect(stub.loadFeed).toHaveBeenCalledWith("user_1", expect.anything(), expect.any(Date), undefined, "tcgplayer");
  });

  it("prices a trade match's Ask sheet in the reader's store", async () => {
    rollup.store.mockResolvedValue("tcgplayer");
    stub.loadFeed.mockResolvedValue({ chosen: true, items: [], lead: null, unseen: 0, on: [] });
    tradeAsk.mockClear();
    await HomePage();
    expect(tradeAsk).toHaveBeenCalledWith([], "tcgplayer");
  });
});

// Store choice (#3200, Q1): the first-run store row, whenever the store was read (its switch retired 2026-12-21).
describe("Home's first-run store row", () => {
  const firstRun = async () => (await HomePage()) as ReactElement<{ store?: string | null }>;

  it("hands the checklist the reader's store", async () => {
    stub.uniqueCards = 0;
    rollup.store.mockResolvedValue("cardkingdom");
    const page = await firstRun();
    expect(page.type).toBe(FirstRunChecklist);
    expect(page.props.store).toBe("cardkingdom");
  });

  it("draws no row when the store read failed, and prices in Mana Pool", async () => {
    stub.uniqueCards = 0;
    rollup.store.mockResolvedValue(null);
    expect((await firstRun()).props.store).toBeNull();
    expect(cacheKeys.seen.at(-1)?.at(-1)).toBe("manapool");
  });
});

// The Choose your news row picks in place (onboarding news pick): the offer is read on a first run only, and a failed
// read leaves the row the link to Settings.
describe("Home's first-run news offer", () => {
  const firstRun = async () => (await HomePage()) as ReactElement<{ newsOffer?: string[] | null }>;

  it("hands the checklist the kinds on offer", async () => {
    stub.uniqueCards = 0;
    stub.feedOffer.mockResolvedValue(["new-set", "price-drop"]);
    const page = await firstRun();
    expect(page.type).toBe(FirstRunChecklist);
    expect(page.props.newsOffer).toEqual(["new-set", "price-drop"]);
    expect(stub.feedOffer).toHaveBeenCalledWith("user_1", expect.anything());
  });

  it("hands it null when the read fails", async () => {
    stub.uniqueCards = 0;
    stub.feedOffer.mockRejectedValue(new Error("prefs read failed"));
    expect((await firstRun()).props.newsOffer).toBeNull();
  });

  it("is not read past onboarding", async () => {
    const page = (await HomePage()) as ReactElement;
    expect(page.type).toBe(Dashboard);
    expect(stub.feedOffer).not.toHaveBeenCalled();
  });
});

describe("Home's arrivals banner", () => {
  it("is neither read nor handed to the dashboard: new precons are the feed's", async () => {
    const page = (await HomePage()) as ReactElement<{ arrivals: unknown }>;
    expect(page.type).toBe(Dashboard);
    expect(page.props.arrivals).toBeNull();
    expect(stub.arrivals).not.toHaveBeenCalled();
  });

  it("neither reads nor draws it on the first-run checklist (H7)", async () => {
    stub.uniqueCards = 0;
    const page = (await HomePage()) as ReactElement;
    expect(page.type).toBe(FirstRunChecklist);
    expect(stub.arrivals).not.toHaveBeenCalled();
  });

});

describe("Home's tester-note preview", () => {
  const noteIn = (node: unknown): ReactElement<{ preview?: boolean; tourDue: boolean }> | undefined => {
    const el = node as ReactElement<{ children?: unknown }> | null;
    if (!el || typeof el !== "object") return undefined;
    if (el.type === TesterNote) return el as ReactElement<{ preview?: boolean; tourDue: boolean }>;
    return ([] as unknown[]).concat(el.props?.children ?? []).map(noteIn).find(Boolean);
  };
  const visit = async (query: Record<string, string>) => noteIn(await RawHomePage({ searchParams: Promise.resolve(query) }));
  const ASKED = { [TESTER_NOTE_PREVIEW.param]: TESTER_NOTE_PREVIEW.value };

  beforeEach(() => {
    stub.admin = false;
    stub.noteDue.mockReset();
    stub.noteDue.mockResolvedValue(false);
  });
  afterEach(() => {
    stub.admin = false;
    stub.noteDue.mockReset();
    stub.noteDue.mockResolvedValue(false);
  });

  it("shows the note to an admin who asks, as a preview with no tour lead-in, without reading the due state", async () => {
    stub.admin = true;
    const note = await visit(ASKED);
    expect(note?.props.preview).toBe(true);
    expect(note?.props.tourDue).toBe(false);
    expect(stub.noteDue).not.toHaveBeenCalled();
  });

  it("ignores the parameter for anyone who is not an admin", async () => {
    expect(await visit(ASKED)).toBeUndefined();
    expect(stub.noteDue).toHaveBeenCalledWith("user_1");
  });

  it("draws no note for an admin who does not ask", async () => {
    stub.admin = true;
    expect(await visit({})).toBeUndefined();
  });

  it("still draws the real note, not a preview, when it is due and nothing is asked", async () => {
    stub.noteDue.mockResolvedValue(true);
    const note = await visit({});
    expect(note).toBeDefined();
    expect(note?.props.preview).toBeFalsy();
  });
});

describe("Home's tester note for a sign-up the webhook has not reached yet", () => {
  beforeEach(() => {
    stub.env = ON;
    stub.noteDue.mockReset();
    stub.noteDue.mockResolvedValue(false);
    stub.respend.mockReset();
    stub.respend.mockResolvedValue(undefined);
    stub.redirect.mockClear();
  });
  afterEach(() => {
    stub.uniqueCards = 10;
    stub.respend.mockReset();
    stub.respend.mockResolvedValue(undefined);
  });

  it("runs the spend on a first run with no note due, and loads Home again, query kept, when the note is due after it", async () => {
    stub.uniqueCards = 0;
    stub.noteDue.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(RawHomePage({ searchParams: Promise.resolve({ tour: "1" }) })).rejects.toThrow("redirect:/?tour=1");
    expect(stub.respend).toHaveBeenCalledWith("user_1", { onlyNew: true });
  });

  it("draws the first run as before when the note is still not due after the spend", async () => {
    stub.uniqueCards = 0;
    expect(((await HomePage()) as ReactElement).type).toBe(FirstRunChecklist);
    expect(stub.respend).toHaveBeenCalledWith("user_1", { onlyNew: true });
    expect(stub.redirect).not.toHaveBeenCalled();
  });

  it("skips the spend when the note is already due, and on the dashboard", async () => {
    stub.uniqueCards = 0;
    stub.noteDue.mockResolvedValue(true);
    await HomePage();
    stub.uniqueCards = 10;
    stub.noteDue.mockResolvedValue(false);
    await HomePage();
    expect(stub.respend).not.toHaveBeenCalled();
  });
});

describe("Home's precon pick receipt (no-collection entry S5)", () => {
  const RECEIPT = { entryIds: ["e1"], names: ["Abzan Armor"], copies: 100, tokens: 10 };
  const visit = async (query: Record<string, string>) =>
    (await HomePage({ searchParams: Promise.resolve(query) })) as ReactElement<{ children: ReactElement[] }>;

  it("reads the claim from the ledger and draws the strip over the dashboard", async () => {
    stub.env = ON;
    stub.receipt.mockResolvedValue(RECEIPT);
    const page = await visit({ precons: "e1" });
    expect(stub.receipt).toHaveBeenCalledWith("user_1", "e1");
    expect(page.props.children[0].type).toBe(PreconPickReceipt);
    expect(page.props.children[1].type).toBe(Dashboard);
  });

  it("draws the dashboard alone when the claim reads as nothing or the read fails", async () => {
    stub.env = ON;
    stub.receipt.mockResolvedValue(null);
    expect((await visit({ precons: "forged" })).type).toBe(Dashboard);
    stub.receipt.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await visit({ precons: "e1" })).type).toBe(Dashboard);
    expect((await visit({})).type).toBe(Dashboard);
  });
});

describe("Home's ways in at zero cards (no-collection entry S1, S12)", () => {
  const visit = async () =>
    (await HomePage({ searchParams: Promise.resolve({}) })) as ReactElement<{ noCards?: boolean }>;

  it("hands an account with no cards and no decks first run, whose step 1 draws the ways group", async () => {
    stub.uniqueCards = 0;
    expect((await visit()).type).toBe(FirstRunChecklist);
  });

  it("marks the dashboard as having no cards when the account has decks and none", async () => {
    stub.uniqueCards = 0;
    stub.decks = [{ id: "d1" }];
    expect((await visit()).props.noCards).toBe(true);
    stub.uniqueCards = 4;
    expect((await visit()).props.noCards).toBe(false);
  });
});

describe("Home's No decks yet door (discovery R3 E1)", () => {
  // HELP_ME_CHOOSE_ENABLED is retired: the door always draws, so the page hands the dashboard no switch for it,
  // even with the variable set to its kill value.
  it("hands the dashboard no Help me choose switch, whatever the variable says", async () => {
    stub.env = { ...ON, HELP_ME_CHOOSE_ENABLED: "off" };
    const page = (await HomePage()) as ReactElement<Record<string, unknown>>;
    expect(page.type).toBe(Dashboard);
    expect(page.props).not.toHaveProperty("helpMeChoose");
  });
});

describe("The first-run checklist's Friends row (Discovery R3·3)", () => {
  const FRIENDS = {
    you: null,
    friends: [{ publicId: "pub-colin", displayName: "Colin", commander: null }],
    links: [{ token: "t1", createdAt: new Date("2026-10-16T00:00:00Z"), expiresAt: new Date("2026-10-23T00:00:00Z") }],
  };
  type Row = { friends: unknown[]; links: unknown[]; now: string; invites: unknown } | null;
  const visit = async () => (await HomePage({ searchParams: Promise.resolve({}) })) as ReactElement<{ friends?: Row }>;

  it("hands first run the friends and links read per request", async () => {
    stub.uniqueCards = 0;
    stub.homeFriends.mockResolvedValue(FRIENDS);
    stub.inviteCount.mockResolvedValue(null);
    const page = await visit();
    expect(page.type).toBe(FirstRunChecklist);
    expect(stub.homeFriends).toHaveBeenCalledWith("user_1", expect.any(Date));
    expect(page.props.friends).toMatchObject({ friends: FRIENDS.friends, links: FRIENDS.links, invites: null });
    expect(typeof page.props.friends?.now).toBe("string");
    // Invites follow friends (their own switch is retired): the count is read beside the friends; none, and the row's
    // press makes a link.
    expect(stub.inviteCount).toHaveBeenCalledWith("user_1", expect.any(Date));
  });

  it("hands first run the invite count (addendum G4), and none when it cannot be read", async () => {
    stub.uniqueCards = 0;
    stub.homeFriends.mockResolvedValue(FRIENDS);
    const count = { left: 3, waiting: 0, liveQr: false, qrUntil: null, out: false };
    stub.inviteCount.mockResolvedValue(count);
    expect((await visit()).props.friends?.invites).toBe(count);
    stub.inviteCount.mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await visit()).props.friends?.invites).toBeNull();
    warn.mockRestore();
  });

  it("draws no row when the read fails", async () => {
    stub.uniqueCards = 0;
    stub.homeFriends.mockRejectedValue(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await visit();
    err.mockRestore();
    expect(page.type).toBe(FirstRunChecklist);
    expect(page.props.friends).toBeNull();
  });
});

describe("The tour taken again (Discovery R3·2)", () => {
  type Tourish = ReactElement<{ tour?: boolean; children?: ReactElement[] }>;
  const visit = async () => (await RawHomePage({ searchParams: Promise.resolve({ tour: "1" }) })) as Tourish;
  const tourIn = (page: Tourish) =>
    ([] as ReactElement[]).concat(page.props.children ?? []).find((c) => c?.type === HomeTour) as ReactElement<{ due: boolean; mode: string; precons: boolean; credits: unknown }> | undefined;

  beforeEach(() => {
    stub.tourSeen = new Date("2026-10-16T00:00:00Z");
  });

  it("mounts the dashboard's tour, never due", async () => {
    const page = await visit();
    const tour = tourIn(page);
    // No welcome lot in this stub, so no strip and no Credits stop: the run keeps its six.
    expect(tour?.props).toEqual({ due: false, mode: "dashboard", precons: false, credits: null });
  });

  it("lets a first-run Home whose tour is spent take it again", async () => {
    stub.uniqueCards = 0;
    stub.decks = [];
    const page = await visit();
    expect(page.type).toBe(FirstRunChecklist);
    expect(page.props.tour).toBe(false);
  });
});

describe("Home's feed visit writes (menu and Home PR 6)", () => {
  it("schedules the seen write after a feed that loaded", async () => {
    stub.loadFeed.mockResolvedValue({ chosen: true, on: [], items: [], lead: null, total: 0 });
    await HomePage();
    expect(stub.after).toHaveBeenCalledTimes(1);
  });

  it("schedules none when the feed could not be read: the cursor must not clear what was never drawn", async () => {
    stub.loadFeed.mockRejectedValue(new Error("catalog lookup failed"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await HomePage();
    err.mockRestore();
    expect(stub.after).not.toHaveBeenCalled();
  });

  // One after another, these reads were half of Home's time.
  it("starts every per-request read before any of them answers", async () => {
    const release: (() => void)[] = [];
    const held = <T,>(value: T) => () => new Promise<T>((resolve) => { release.push(() => resolve(value)); });
    stub.homeFriends.mockImplementation(held(null));
    stub.inviteCount.mockImplementation(held(null));
    stub.loadFeed.mockImplementation(held({ chosen: true, on: [], items: [], lead: null, total: 0 }));
    stub.noteDue.mockImplementationOnce(held(false));
    for (const read of [stub.tables, stub.logGames, stub.drops]) read.mockImplementationOnce(held([]));
    const page = HomePage();
    await vi.waitFor(() => expect(release).toHaveLength(7));
    for (const answer of release) answer();
    expect(((await page) as ReactElement).type).toBe(Dashboard);
  });

  it("never loads the collection's scoring pool: Ready to build is not on Home, the feed replaces it", async () => {
    stub.loadFeed.mockResolvedValue({ chosen: true, items: [], lead: null, total: 0 });
    await HomePage();
    expect(stub.pool).not.toHaveBeenCalled();
  });
});

describe("Home with push (push PR 5)", () => {
  const PUSH = { ...ON, PUSH_ENABLED: "true" };
  const FEED = { chosen: true, items: [], lead: null, unseen: 0, on: [] };

  it("hands the dashboard push when the switch is on and the feed was read", async () => {
    stub.env = { ...PUSH };
    stub.loadFeed.mockResolvedValue(FEED);
    const page = (await HomePage()) as ReactElement<{ pushVisit?: string | null }>;
    expect(page.type).toBe(Dashboard);
    expect(page.props.pushVisit).toEqual(expect.any(String));
  });

  it("hands it no push with the switch off, or after a failed feed read", async () => {
    stub.loadFeed.mockResolvedValue(FEED);
    stub.env = { ...PUSH, PUSH_ENABLED: "" };
    expect(((await HomePage()) as ReactElement<{ pushVisit?: string | null }>).props.pushVisit).toBeNull();
    stub.env = { ...PUSH };
    stub.loadFeed.mockRejectedValue(new Error("feed read failed"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const page = (await HomePage()) as ReactElement<{ pushVisit?: string | null }>;
    err.mockRestore();
    expect(page.props.pushVisit).toBeNull();
  });

  it("mounts the landing beside a first-run checklist with push on, and nothing with it off", async () => {
    stub.uniqueCards = 0;
    stub.env = { ...PUSH };
    const on = (await HomePage()) as ReactElement<{ children: ReactElement[] }>;
    expect(on.props.children.map((c) => c.type)).toEqual([FirstRunChecklist, PushLanding]);
    stub.env = { ...PUSH, PUSH_ENABLED: "" };
    expect(((await HomePage()) as ReactElement).type).toBe(FirstRunChecklist);
  });
});

describe("Home's check-in (flyer trial PR 6)", () => {
  const kids = async () => {
    const page = (await RawHomePage()) as ReactElement<{ children?: ReactElement[] }>;
    return ([] as ReactElement[]).concat(page.props.children ?? []);
  };

  it("mounts the prompt, outside the cached payload, only while FEEDBACK_ENABLED is on for the reader", async () => {
    stub.env = { FEEDBACK_ENABLED: "true" };
    expect((await kids()).some((c) => c?.type === CheckInPrompt)).toBe(true);
    stub.env = {};
    expect((await kids()).some((c) => c?.type === CheckInPrompt)).toBe(false);
  });
});

describe("Home signed out (public landing PR 4a)", () => {
  beforeEach(() => {
    stub.userId = null;
    stub.landing.mockReset();
  });
  afterEach(() => {
    stub.userId = "user_1";
  });

  // Either signed-out page carries the after-delete toast (account settings call 10), which draws only on `?deleted=1`.
  const parts = (el: unknown) => ([] as unknown[]).concat((el as ReactElement<{ children: unknown }>).props.children) as ReactElement[];

  it("draws the landing when its entry returns one, with the after-delete toast", async () => {
    const landing = { type: "landing" };
    stub.landing.mockResolvedValue(landing);
    const page = await RawHomePage();
    expect(parts(page)[0]).toBe(landing);
    expect(parts(page)[1].type).toBe(DeletedToast);
  });

  it("draws the short sign-in page, unchanged, when the landing is off, with the after-delete toast", async () => {
    stub.landing.mockResolvedValue(null);
    const page = await RawHomePage();
    expect(parts(page)[0].type).toBe(DeletedToast);
    expect(parts(page)[1].type).toBe("section");
    expect(stub.landing).toHaveBeenCalledTimes(1);
  });

  it("the short sign-in page stops saying invite-only once anyone can make an account", async () => {
    stub.userId = null;
    stub.landing.mockResolvedValue(null);
    expect(renderToStaticMarkup(await HomePage())).toContain(landingCopy.fallback.invite);
    stub.signUpIsOpen.mockResolvedValueOnce(true);
    const html = renderToStaticMarkup(await HomePage());
    expect(html).toContain(openSignUpCopy.fallback);
    expect(html).not.toContain(landingCopy.fallback.invite);
  });

  it("never asks for the landing when a reader is signed in", async () => {
    stub.userId = "user_1";
    await HomePage();
    expect(stub.landing).not.toHaveBeenCalled();
  });
});

describe("Home's generateMetadata (landing metadata)", () => {
  beforeEach(() => {
    stub.landingMeta.mockReset();
  });
  afterEach(() => {
    stub.userId = "user_1";
  });

  it("is empty for a signed-in reader, and never asks for the landing's", async () => {
    stub.userId = "user_1";
    stub.landingMeta.mockResolvedValue({ title: "landing" });
    expect(await generateMetadata()).toEqual({});
    expect(stub.landingMeta).not.toHaveBeenCalled();
  });

  it("is empty while the landing's switch is off", async () => {
    stub.userId = null;
    stub.landingMeta.mockResolvedValue(null);
    expect(await generateMetadata()).toEqual({});
  });

  it("is the landing's metadata signed out with the switch on", async () => {
    stub.userId = null;
    const meta = { title: "landing" };
    stub.landingMeta.mockResolvedValue(meta);
    expect(await generateMetadata()).toBe(meta);
  });
});

describe("Home's launch note and earned credits (reward credits)", () => {
  type El = ReactElement<Record<string, unknown> & { children?: unknown }>;
  const flat = (node: unknown): El[] => {
    if (Array.isArray(node)) return node.flatMap(flat);
    if (!node || typeof node !== "object" || !("type" in node)) return [];
    const el = node as El;
    return [el, ...(el.type === Fragment ? flat(el.props.children) : [])];
  };
  const visit = async () => flat(await RawHomePage({ searchParams: Promise.resolve({}) }));
  const STATE = { done: [], toolsTried: 0, weekDone: false };
  beforeEach(() => {
    stub.noteDue.mockReset();
    stub.noteDue.mockResolvedValue(false);
    stub.env = { FEEDBACK_ENABLED: "true" };
    reward.note.mockReset();
    reward.note.mockResolvedValue(null);
    reward.state.mockReset();
    reward.state.mockResolvedValue(null);
  });

  it("opens the note over Home, and holds the check-in form behind it", async () => {
    reward.note.mockResolvedValue({ bonus: 12, weekly: true });
    const drawn = await visit();
    expect(drawn.find((el) => el.type === LaunchNoteOnHome)?.props).toMatchObject({ bonus: 12, weekly: true, preview: false });
    expect(drawn.find((el) => el.type === CheckInPrompt)?.props.quiet).toBe(true);
  });

  it("opens the testers' note alone when both are due, and neither when neither is", async () => {
    reward.note.mockResolvedValue({ bonus: 12, weekly: true });
    stub.noteDue.mockResolvedValue(true);
    expect((await visit()).some((el) => el.type === LaunchNoteOnHome)).toBe(false);
    reward.note.mockResolvedValue(null);
    stub.noteDue.mockResolvedValue(false);
    const drawn = await visit();
    expect(drawn.some((el) => el.type === LaunchNoteOnHome)).toBe(false);
    expect(drawn.find((el) => el.type === CheckInPrompt)?.props.quiet).toBe(false);
  });

  it("hands the list to Home until it is hidden, and draws Home when its read fails", async () => {
    const rewards = async () => (await visit()).find((el) => el.type === Dashboard)?.props.rewards;
    reward.state.mockResolvedValue({ state: STATE, hidden: false });
    expect(await rewards()).toEqual(STATE);
    reward.state.mockResolvedValue({ state: STATE, hidden: true });
    expect(await rewards()).toBeNull();
    vi.spyOn(console, "error").mockImplementation(() => {});
    reward.state.mockRejectedValue(new Error("db"));
    expect(await rewards()).toBeNull();
  });

  it("answers the feedback row's link on a first-run Home, which asks nothing by itself", async () => {
    stub.uniqueCards = 0;
    const first = async (params: Record<string, string>) => flat(await RawHomePage({ searchParams: Promise.resolve(params) }));
    expect((await first({})).some((el) => el.type === CheckInPrompt)).toBe(false);
    expect((await first({ feedback: "1" })).find((el) => el.type === CheckInPrompt)?.props.askedOnly).toBe(true);
  });
});
