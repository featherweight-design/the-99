import { drizzle } from "drizzle-orm/neon-serverless";
import { beforeEach, describe, expect, it, vi } from "vitest";

const availability = vi.hoisted(() => ({ map: new Map<string, { free: number }>() }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: async () => availability.map }));
vi.mock("../decks/price-query", () => ({ loadPrices: async () => ({ prices: new Map(), newestAsOf: null }) }));

import type { StrategyCard } from "../strategy/score";
import { OWNED_BY_JOB_MAX } from "./limits";
import { jobsDone, ownedByJobQuery, readOwnedByJob, requestedStrategies, type JobKeys, type OwnedByJobArgs } from "./owned-by-job";

const card = (oracleText: string, over: Partial<StrategyCard> = {}): StrategyCard =>
  ({ typeLine: "Instant", manaValue: 4, keywords: [], quantity: 1, oracleText, themes: [], ...over });
const keys = (over: Partial<JobKeys> = {}): JobKeys => ({ requested: [], focuses: [], top: [], ...over });
const SWEEP = "Sulfurous Blast deals 2 damage to each creature and each player.";

describe("requestedStrategies", () => {
  it.each([
    ["anything I own that would help Drain or Burn", ["burn", "drain"]],
    ["More goblins please", ["typal:Goblin"]],
    ["lean into +1/+1 counters and proliferate", ["counters", "proliferate"]],
    ["make the deck faster", []],
    // Asked for less of, or for it to go.
    ["fewer tokens, more lifegain", ["lifegain"]],
    ["stop using tokens", []],
    ["No infinite combos or extra turns or stax", []],
    ["more artifact removal", []],
    ["protect me from mill", []],
    ["My friend plays goblins, help me beat them", []],
    ["enough burn already", []],
    // A lack asks for more, and a "no" about something else is not about the strategy.
    ["I don't have enough tokens", ["tokens"]],
    ["Not enough burn", ["burn"]],
    ["I have no lifegain", ["lifegain"]],
    ["cut lands for burn", ["burn"]],
    ["I want less removal and more tokens", ["tokens"]],
    ["More elf cards", ["typal:Elf"]],
    ["the Goblin staples that support Krenko", ["typal:Goblin"]],
    ["Mount a comeback, heads up, eyes on card draw. God this is slow", []],
    ["Don\u2019t add burn", []],
    ...["no more tokens", "I don't want more tokens", "stop adding more artifacts", "I don't want to play tokens", "no need for tokens", "swap out tokens",
      "move away from tokens", "I don't like burn", "I don't want tokens", "my opponent plays tokens"].map((ask): [string, string[]] => [ask, []]),
    ["replace tokens with burn", ["burn"]],
    // A word that often refuses, in a plain ask.
    ["make my opponents discard", ["discard"]],
    ["make opponents mill cards", ["mill"]],
    ["protect my tokens", ["tokens"]],
    ["remove lands, add tokens", ["tokens"]],
    ["I want graveyard hate and tokens", ["tokens", "graveyardHate"]],
    ["add the missing cards", []],
    // Everyday words that are also creature types.
    ["we wall off the board and ally with a scout", []],
  ])("%s", (request, want) => expect(requestedStrategies(request)).toEqual(want));
});

describe("jobsDone", () => {
  it("lists a card for a strategy the request names, damage to every player included", () => {
    expect(jobsDone(card(SWEEP), keys({ requested: ["burn"] }))).toMatchObject({ requested: 1, does: ["burn"] });
    // On the focus the ring's own count decides, which leaves this card out.
    expect(jobsDone(card(SWEEP), keys({ focuses: ["burn"] }))).toBeNull();
    expect(jobsDone(card("Deals 3 damage to any target."), keys({ requested: ["burn"] }))).toBeNull();
  });
  it("lists a card on the focus, or on two top strategies, never on one", () => {
    const drains = card("", { themes: ["drain", "tokens"] });
    expect(jobsDone(drains, keys({ focuses: ["drain"] }))).toMatchObject({ focuses: 1, does: ["drain"] });
    expect(jobsDone(drains, keys({ top: ["drain", "goad"] }))).toBeNull();
    expect(jobsDone(drains, keys({ top: ["drain", "tokens"] }))).toMatchObject({ top: 2 });
  });
});

const args: OwnedByJobArgs = {
  userId: "u1", deckId: "d1", commanderOracleIds: ["c1"], colorIdentity: ["B", "R"], inDeck: new Set(["x1"]),
  limits: { capCents: null, sets: [] }, store: "tcgplayer" as OwnedByJobArgs["store"], keys: keys({ requested: ["burn"] }), exclude: new Set(),
};

describe("ownedByJobQuery", () => {
  it("qualifies every correlated read, and asks for no commander's list", () => {
    const { sql } = ownedByJobQuery(drizzle.mock(), args).toSQL();
    expect(sql).toContain('csc.oracle_id = "cards".oracle_id');
    expect(sql).toContain('ci.oracle_id = "cards".oracle_id');
    expect(sql).toContain('twin.oracle_id <> "cards".oracle_id');
    expect(sql).not.toMatch(/exists \(select 1 from "commander_support_cards"/);
  });
});

describe("readOwnedByJob", () => {
  const row = (name: string, identityInclusion: number | null = null, oracleText = SWEEP) => ({
    oracleId: name, name, manaCost: "{2}{R}{R}", oracleText, layout: "normal", typeLine: "Instant", manaValue: 4, keywords: [], quantity: 1,
    labels: null, labelModel: null, promptVersion: null, inputHash: null,
    verifiedThemes: null, judgedModel: null, judgedVersion: null, judgedHash: null, identityInclusion,
  });
  const reader = (rows: ReturnType<typeof row>[]) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["from", "leftJoin", "where"]) chain[m] = () => chain;
    chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(rows).then(res, rej);
    return { select: () => chain } as unknown as Parameters<typeof readOwnedByJob>[1];
  };
  beforeEach(() => { availability.map = new Map(); });

  it("offers a card on no list at all, after the ones other decks play, and says what it does", async () => {
    const { cards, complete } = await readOwnedByJob(args, reader([row("Unlisted"), row("Played", 40), row("Draws", 90, "Draw a card.")]));
    expect(cards.map((c) => c.name)).toEqual(["Played", "Unlisted"]);
    expect(cards[1]).toMatchObject({ text: SWEEP, does: ["Burn"] });
    expect(complete).toBe(true);
  });
  it("leaves out a card another list offers and one with no free copy, and puts a spare copy first in a tie", async () => {
    availability.map = new Map([["A held", { free: 0 }], ["B spare", { free: 1 }]]);
    const rows = [row("A held"), row("B spare"), row("Offered")];
    const exclude = new Set(["Offered"]);
    expect((await readOwnedByJob({ ...args, exclude }, reader(rows))).cards.map((c) => c.name)).toEqual(["B spare"]);
    const withHeld = { ...args, exclude, limits: { ...args.limits, otherDecks: true } };
    expect((await readOwnedByJob(withHeld, reader(rows))).cards.map((c) => c.name)).toEqual(["B spare", "A held"]);
  });
  it("stops at its cap and says the list was cut", async () => {
    const { cards, complete } = await readOwnedByJob(args, reader(Array.from({ length: OWNED_BY_JOB_MAX + 1 }, (_, i) => row(`Card ${i}`))));
    expect(cards).toHaveLength(OWNED_BY_JOB_MAX);
    expect(complete).toBe(false);
  });
});
