import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The proxy resolves each reader's switches onto a request header; with no request here, the
// action reads the environment alone, as it did before overrides.
vi.mock("../../lib/flags/request", async () => {
  const { ENV_VIEW } = await import("@/test/env-view");
  return { requestFlags: vi.fn(async () => ENV_VIEW) };
});

// The action module imports the db client, which throws at module init without a live URL.
const stub = vi.hoisted(() => {
  // Drizzle tags every table with its SQL name, so the fake can answer a query
  // by table without the hoisted factory importing the schema.
  const nameOf = (table: unknown): string =>
    (table as Record<symbol, string>)[Symbol.for("drizzle:Name")];

  const DECK_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

  const state = {
    decks: [] as Record<string, unknown>[],
    unresolved: [] as Record<string, unknown>[],
    cards: [] as Record<string, unknown>[],
    /** `collection_items` rows the printing read answers with (deck printings). */
    collection: [] as Record<string, unknown>[],
    inserts: [] as { values: Record<string, unknown>; mode: "update" | "nothing" }[],
    deletedFrom: [] as string[],
    updates: [] as { table: string; values: Record<string, unknown> }[],
    revalidated: [] as string[],
    updatedTags: [] as string[],
    // Every WHERE the actions build, kept so the tests can prove the ownership
    // scoping is in the SQL rather than in the fake.
    wheres: [] as { table: string; condition: unknown }[],
  };

  const tx = {
    select: () => ({
      from: (table: unknown) => ({
        // A thenable that also offers `.for()`: the resolve path locks the deck
        // row so its insert of a card the deck did not hold cannot slip past a
        // concurrent commit, and awaiting the builder directly is what every
        // other read here does.
        where: (condition: unknown) => {
          const rows = () => {
            const key = nameOf(table);
            state.wheres.push({ table: key, condition });
            if (key === "decks") return state.decks;
            // touchDeck's build guard: no drafted guided build is pending here.
            if (key === "guided_builds") return [];
            if (key === "deck_unresolved_rows") return state.unresolved;
            if (key === "collection_items") return state.collection;
            return state.cards;
          };
          return {
            then: (resolve: (v: unknown) => unknown) => Promise.resolve(rows()).then(resolve),
            for: async () => rows(),
            limit: async (n: number) => rows().slice(0, n),
          };
        },
      }),
    }),
    insert: () => ({
      // importDeck inserts arrays and awaits the builder directly, while the
      // resolve path inserts one row and chains a conflict clause — so the
      // builder has to be a thenable that also offers both clauses.
      values: (values: Record<string, unknown> | Record<string, unknown>[]) => {
        const record = (mode: "update" | "nothing") => {
          for (const v of Array.isArray(values) ? values : [values]) {
            state.inserts.push({ values: v, mode });
          }
        };
        return {
          then: (resolve: (v: unknown) => unknown) => {
            record("nothing");
            return Promise.resolve(undefined).then(resolve);
          },
          returning: async () => {
            record("nothing");
            return [{ id: DECK_ID }];
          },
          onConflictDoUpdate: async () => record("update"),
          onConflictDoNothing: async () => record("nothing"),
        };
      },
    }),
    // `touchDeck` stamps the deck at the end of a resolve. Recorded rather than
    // swallowed: the rule that answering a line counts as editing the deck is
    // asserted below.
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async (condition: unknown) => {
          state.updates.push({ table: nameOf(table), values });
          state.wheres.push({ table: nameOf(table), condition });
        },
      }),
    }),
    delete: (table: unknown) => ({
      // Drizzle's builder is a thenable that also offers .returning(), and both
      // call sites are exercised, so the fake has to be both too.
      where: (condition: unknown) => {
        const record = () => {
          state.deletedFrom.push(nameOf(table));
          state.wheres.push({ table: nameOf(table), condition });
          // Whole rows, not just ids: resolve now takes the quantity it inserts
          // from the delete's RETURNING rather than from a prior read.
          return state.unresolved.splice(0, state.unresolved.length);
        };
        return {
          then: (resolve: (v: unknown) => unknown) => Promise.resolve(record()).then(resolve),
          returning: async () => record(),
        };
      },
    }),
  };

  // importDeck reads outside the transaction as well as inside it, so the client
  // answers the same queries the transaction handle does.
  const db = {
    transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    select: tx.select,
    selectDistinct: tx.select,
  };
  return { db, state, DECK_ID };
});

// The catalog importDeck matches against. Mocked rather than read, because the
// fake db answers a select by table and the catalog query selects columns.
const catalog = vi.hoisted(() => {
  // Uuids rather than readable slugs: the actions validate the shape of every id
  // they are handed before querying, so a slug would exercise that refusal
  // instead of the deck the test means to describe.
  let n = 0;
  const card = (over: Record<string, unknown> & { name: string }) => ({
    oracleId: `a0000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
    scryfallId: `scry-${over.name.toLowerCase().replace(/[^a-z]+/g, "-")}`,
    typeLine: "Artifact",
    oracleText: null as string | null,
    commanderLegal: true,
    colorIdentity: [] as string[],
    imageUri: null as string | null,
    ...over,
  });
  return [
    card({ name: "Sol Ring" }),
    card({
      name: "Atreus, God of War",
      typeLine: "Legendary Creature — God",
      colorIdentity: ["R", "W"],
      oracleText: "Partner—Father & son (You can have two commanders if both have Partner—Father & son.)",
    }),
    card({
      name: "Kratos, God of War",
      typeLine: "Legendary Creature — God",
      colorIdentity: ["U", "R"],
      oracleText: "Partner—Father & son (You can have two commanders if both have Partner—Father & son.)",
    }),
    card({
      name: "Ishai, Ojutai Dragonspeaker",
      typeLine: "Legendary Creature — Bird Monk",
      colorIdentity: ["W", "U"],
      oracleText: "Flying\nPartner (You can have two commanders if both have partner.)",
    }),
    card({
      name: "Wilson, Refined Grizzly",
      typeLine: "Legendary Creature — Bear Warrior",
      colorIdentity: ["G"],
      oracleText: "Choose a Background (You can have a Background as a second commander.)",
    }),
    card({ name: "Cultist of the Absolute", typeLine: "Legendary Enchantment — Background", colorIdentity: ["B"] }),
  ];
});

vi.mock("../../db", () => ({ db: stub.db }));
vi.mock("../../lib/collection/import", () => ({
  loadMatchInputs: async () => ({ catalog, indexes: {} }),
}));
const archidekt = vi.hoisted(() => ({ fetchArchidektDeck: vi.fn() }));
vi.mock("../../lib/archidekt/client", () => archidekt);
const rate = vi.hoisted(() => ({ enforceHit: vi.fn(async (): Promise<number | null> => null) }));
vi.mock("../../lib/rate/observe", () => rate);
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
// The own-these-cards add (no-collection entry): its write is `import-own.ts`'s, tested there; here the
// action's choice of path is what is held, so the two calls are recorded and answered by the test.
const own = vi.hoisted(() => ({
  importDeckOwned: vi.fn(),
  readDeckOwnLines: vi.fn(),
}));
vi.mock("../../lib/decks/import-own", () => own);
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("../../lib/collection/invalidate", () => ({ invalidateCollectionReaders: vi.fn() }));
vi.mock("../../lib/recs/warm", () => ({ warmCommanderScores: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidatePath: (p: string) => {
    stub.state.revalidated.push(p);
  },
  updateTag: (t: string) => {
    stub.state.updatedTags.push(t);
  },
}));

import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { deleteUnresolvedRow, importDeck, resolveUnresolvedRow } from "./import-actions";
import { claimSurfaces, deckSurfaces } from "../../lib/decks/revalidate";

const dialect = new PgDialect();

/** The bound parameters of the first WHERE built against `table`. */
function whereParams(table: string): unknown[] {
  const entry = stub.state.wheres.find((w) => w.table === table);
  if (!entry) throw new Error(`no query against ${table}`);
  return dialect.sqlToQuery(entry.condition as SQL).params;
}

const DECK = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ROW = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ORACLE = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const COMMANDER = "dddddddd-dddd-dddd-dddd-dddddddddddd";

function seed({
  deckOwned = true,
  rowBelongs = true,
  typeLine = "Creature — Human Wizard",
  commanderLegal = true,
}: {
  deckOwned?: boolean;
  rowBelongs?: boolean;
  typeLine?: string;
  commanderLegal?: boolean;
} = {}) {
  // An unowned deck / foreign row is modelled as the ownership-scoped query
  // returning nothing, which is exactly what Postgres does for them.
  if (deckOwned) stub.state.decks.push({ id: DECK, commanderOracleId: COMMANDER });
  if (rowBelongs) stub.state.unresolved.push({ id: ROW, quantity: 3 });
  stub.state.cards.push({ typeLine, commanderLegal });
}

beforeEach(() => {
  stub.state.decks.length = 0;
  stub.state.unresolved.length = 0;
  stub.state.cards.length = 0;
  stub.state.collection.length = 0;
  stub.state.inserts.length = 0;
  stub.state.deletedFrom.length = 0;
  stub.state.revalidated.length = 0;
  stub.state.updatedTags.length = 0;
  stub.state.wheres.length = 0;
});

describe("importDeck — printings (deck printings)", () => {
  const SOL_RING = "a0000000-0000-4000-8000-000000000001";
  const ATREUS = "a0000000-0000-4000-8000-000000000002";
  const KRATOS = "a0000000-0000-4000-8000-000000000003";
  const LIST =
    "Commander\n1 Atreus, God of War (SLD) 2212\n1 Kratos, God of War (SLD) 2213\n\nDeck\n1 Sol Ring (LTC) 284";
  const run = () => importDeck({ text: LIST, source: "paste", name: "Father and son" });
  const pickInserts = () => stub.state.inserts.filter((i) => "setCode" in i.values).map((i) => i.values);

  beforeEach(() => {
    stub.state.cards.push(...catalog);
    // Holdings: Atreus in the named printing (an older uppercase set code), Sol Ring in another.
    stub.state.collection.push(
      { oracleId: ATREUS, setCode: "SLD", collectorNumber: "2212" },
      { oracleId: SOL_RING, setCode: "c21", collectorNumber: "263" },
    );
  });

  it("makes a held printing the pick, commanders included, and counts the body's lines only", async () => {
    const result = await run();
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(pickInserts()).toEqual([
      { deckId: stub.DECK_ID, oracleId: ATREUS, setCode: "sld", collectorNumber: "2212" },
    ]);
    // The strip counts the lines its headline counts, the body's: Atreus's pick is written but not
    // counted, and of the two lines naming printings not held only Sol Ring's is a body line.
    expect(result.printingsKept).toBe(0);
    expect(result.printingsNotOwned).toBe(1);
  });

  it("writes a commander's held printing without counting it in the strip", async () => {
    stub.state.collection.push({ oracleId: KRATOS, setCode: "sld", collectorNumber: "2213" });
    const result = await run();
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(pickInserts().map((p) => p.oracleId)).toEqual([ATREUS, KRATOS]);
    // Sol Ring alone is counted: its line names LTC 284 and the player holds only C21 263.
    expect(result.printingsKept).toBe(0);
    expect(result.printingsNotOwned).toBe(1);
  });

  it("counts a body line whose printing is held as kept", async () => {
    stub.state.collection.push({ oracleId: SOL_RING, setCode: "ltc", collectorNumber: "284" });
    const result = await run();
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(result.printingsKept).toBe(1);
    expect(result.printingsNotOwned).toBe(0);
  });
});

describe("importDeck — a declared pair", () => {
  // The ids the catalog fixture above minted, in the order it declares them.
  const SOL_RING = "a0000000-0000-4000-8000-000000000001";
  const ATREUS = "a0000000-0000-4000-8000-000000000002";
  const KRATOS = "a0000000-0000-4000-8000-000000000003";
  const ISHAI = "a0000000-0000-4000-8000-000000000004";

  // The re-validation reads the commander cards back out of `cards`, so the
  // fixtures the fake answers with are the catalog rows themselves.
  const seedCards = () => stub.state.cards.push(...catalog);

  const run = (text: string) =>
    importDeck({ text, source: "paste", name: "Father and son" });

  it("writes both commanders and files neither as a deck card", async () => {
    seedCards();
    const result = await run("Commander\n1 Atreus, God of War\n1 Kratos, God of War\n\nDeck\n1 Sol Ring");
    expect(result.ok).toBe(true);

    const deckInsert = stub.state.inserts.find((i) => "commanderOracleId" in i.values);
    expect(deckInsert?.values.commanderOracleId).toBe(ATREUS);
    expect(deckInsert?.values.partnerOracleId).toBe(KRATOS);

    const cardInserts = stub.state.inserts.filter((i) => "quantity" in i.values);
    expect(cardInserts.map((i) => i.values.oracleId)).toEqual([SOL_RING]);
  });

  it("leaves partnerOracleId null for a single declared commander", async () => {
    seedCards();
    await run("Commander\n1 Atreus, God of War\n\nDeck\n1 Sol Ring");
    const deckInsert = stub.state.inserts.find((i) => "commanderOracleId" in i.values);
    expect(deckInsert?.values.partnerOracleId).toBeNull();
  });

  // A pair the paste declares is the record of a deck that exists, so it is
  // imported and the mismatch is said out loud rather than refused.
  it("accepts an illegally paired declaration and notes it", async () => {
    seedCards();
    const result = await run(
      "Commander\n1 Atreus, God of War\n1 Ishai, Ojutai Dragonspeaker\n\nDeck\n1 Sol Ring",
    );
    expect(result.notes).toContainEqual({
      kind: "illegalPairDeclared",
      primary: "Atreus, God of War",
      partner: "Ishai, Ojutai Dragonspeaker",
    });
    const deckInsert = stub.state.inserts.find((i) => "commanderOracleId" in i.values);
    expect(deckInsert?.values.partnerOracleId).toBe(ISHAI);
  });

  it("takes a declared Background beside a commander that chooses one, with no note", async () => {
    seedCards();
    const result = await run("Commander\n1 Cultist of the Absolute\n1 Wilson, Refined Grizzly\n\nDeck\n1 Sol Ring");
    expect(result.ok).toBe(true);
    expect(result.notes.some((n) => n.kind === "illegalPairDeclared")).toBe(false);
    const deckInsert = stub.state.inserts.find((i) => "commanderOracleId" in i.values);
    expect(deckInsert?.values.commanderOracleId).toBe("a0000000-0000-4000-8000-000000000005");
    expect(deckInsert?.values.partnerOracleId).toBe("a0000000-0000-4000-8000-000000000006");
  });

  // A pair the *user* picked is refused, because the picker never offered it —
  // only a crafted request can reach this.
  it("refuses an illegal pair the request supplied", async () => {
    seedCards();
    await expect(
      importDeck({
        text: "1 Sol Ring",
        source: "paste",
        name: "Nope",
        commanderOracleId: ATREUS,
        partnerOracleId: ISHAI,
      }),
    ).rejects.toThrow("commanders cannot be paired");
    expect(stub.state.inserts).toEqual([]);
  });

  it("refuses a partner that is the commander again", async () => {
    seedCards();
    await expect(
      importDeck({
        text: "1 Sol Ring",
        source: "paste",
        name: "Nope",
        commanderOracleId: ATREUS,
        partnerOracleId: ATREUS,
      }),
    ).rejects.toThrow("a deck's two commanders must be different cards");
    expect(stub.state.inserts).toEqual([]);
  });

  it("refuses a partner id that is not a uuid before it reaches a query", async () => {
    seedCards();
    await expect(
      importDeck({
        text: "1 Sol Ring",
        source: "paste",
        name: "Nope",
        commanderOracleId: ATREUS,
        partnerOracleId: "not-a-uuid",
      }),
    ).rejects.toThrow("partner not found");
    expect(stub.state.inserts).toEqual([]);
  });

  // The picker shows the declared pair pre-selected and lets the player remove
  // it. That removal is an answer, not an absence: an explicit null means one
  // commander, and only an unanswered slot falls back to what the paste said.
  it("honours an explicit null partner over the paste's declaration", async () => {
    seedCards();
    await importDeck({
      text: "Commander\n1 Atreus, God of War\n1 Kratos, God of War\n\nDeck\n1 Sol Ring",
      source: "paste",
      name: "Just Atreus",
      commanderOracleId: ATREUS,
      partnerOracleId: null,
    });
    const deckInsert = stub.state.inserts.find((i) => "commanderOracleId" in i.values);
    expect(deckInsert?.values.partnerOracleId).toBeNull();
  });
});

describe("importDeck — a CSV-shaped upload", () => {
  it("parses a clean CSV export by its recognized header and matches real cards", async () => {
    // A CSV export declares no commander — unlike a paste's `Commander` section or
    // *CMDR* flag, there is no equivalent column — so a matched legendary always
    // reaches the picker. This proves the row parsed and matched correctly rather
    // than being read, wrongly, as a one-line text decklist.
    const result = await importDeck({
      text: 'Name,Quantity\n"Atreus, God of War",1\nSol Ring,1\n',
      source: "file",
      name: "From a CSV",
    });
    if (result.ok || result.reason !== "commanderNeeded") {
      throw new Error(`expected commanderNeeded, got ${JSON.stringify(result)}`);
    }
    expect(result.candidates.map((c) => c.name)).toEqual(["Atreus, God of War"]);
  });

  it("refuses a CSV-shaped file with a bad row and writes nothing", async () => {
    const result = await importDeck({
      text: "Name,Quantity\nSol Ring,1\nForest,abc\n",
      source: "file",
      name: "Broken",
    });
    expect(result).toEqual({
      ok: false,
      reason: "csvInvalid",
      detail: 'Row 3: invalid quantity "abc"',
      notes: [],
    });
    expect(stub.state.inserts).toEqual([]);
  });
});

describe("importDeck — an Archidekt link", () => {
  const LINK = "https://archidekt.com/decks/123456/father_and_son";
  const row = (name: string, line: number) => ({ name, setCode: "", collectorNumber: "", quantity: 1, scryfallId: null, finish: "nonfoil", condition: null, line });
  const theirs = (commanderLines: number[], name = "Father and son") => ({
    kind: "deck",
    deck: { name, rows: [row("Atreus, God of War", 1), row("Kratos, God of War", 2), row("Sol Ring", 3)], commanderLines: new Set(commanderLines) },
  });
  const run = (over: Partial<Parameters<typeof importDeck>[0]> = {}) => importDeck({ text: LINK, source: "link", name: "", ...over });
  const deckInsert = () => stub.state.inserts.find((i) => "commanderOracleId" in i.values)?.values;

  beforeEach(() => {
    vi.stubEnv("ARCHIDEKT_LINKS_ENABLED", "true");
    stub.state.cards.push(...catalog);
    archidekt.fetchArchidektDeck.mockReset().mockResolvedValue(theirs([1, 2]));
    rate.enforceHit.mockReset().mockResolvedValue(null);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("writes the deck under its own name with both commanders, and says where it came from", async () => {
    expect(await run()).toMatchObject({ ok: true, link: { deckId: "123456", cards: 1 } });
    expect(archidekt.fetchArchidektDeck).toHaveBeenCalledWith("123456");
    expect(deckInsert()).toMatchObject({ name: "Father and son" });
    expect(deckInsert()?.partnerOracleId).toBeTruthy();
  });

  it("counts copies, as its headline does, in the printings it kept", async () => {
    const forests = theirs([1, 2]);
    forests.deck.rows[2] = { ...forests.deck.rows[2], quantity: 35, setCode: "ltc", collectorNumber: "284" };
    archidekt.fetchArchidektDeck.mockResolvedValue(forests);
    const { oracleId } = catalog.find((c) => c.name === "Sol Ring")!;
    stub.state.collection.push({ oracleId, setCode: "ltc", collectorNumber: "284" });
    const out = await run();
    if (!out.ok) throw new Error(out.reason);
    expect(out.printingsKept).toBe(out.link?.cards);
  });

  it("falls back to the commander's name when the deck has none", async () => {
    archidekt.fetchArchidektDeck.mockResolvedValue(theirs([1], ""));
    await run();
    expect(deckInsert()?.name).toBe("Atreus, God of War");
  });

  it("asks for a commander when the deck names none, handing over the deck's name", async () => {
    archidekt.fetchArchidektDeck.mockResolvedValue(theirs([]));
    expect(await run()).toMatchObject({ ok: false, reason: "commanderNeeded", name: "Father and son" });
    expect(stub.state.inserts).toEqual([]);
  });

  it("asks Archidekt for nothing with the switch off, over the limit, or for any other address", async () => {
    vi.stubEnv("ARCHIDEKT_LINKS_ENABLED", "");
    expect(await run()).toMatchObject({ reason: "linkNoAnswer" });
    vi.stubEnv("ARCHIDEKT_LINKS_ENABLED", "true");
    rate.enforceHit.mockResolvedValue(60);
    expect(await run()).toMatchObject({ reason: "linkNoAnswer" });
    expect(await run({ text: "https://example.com/decks/1" })).toMatchObject({ reason: "linkNotDeck" });
    expect(archidekt.fetchArchidektDeck).not.toHaveBeenCalled();
    expect(stub.state.inserts).toEqual([]);
  });

  it.each([["cantOpen", "linkCantOpen"], ["noAnswer", "linkNoAnswer"]])("answers %s with %s and writes nothing", async (kind, reason) => {
    archidekt.fetchArchidektDeck.mockResolvedValue({ kind });
    expect(await run()).toMatchObject({ ok: false, reason });
    expect(stub.state.inserts).toEqual([]);
  });
});

describe("resolveUnresolvedRow", () => {
  it("adds the card and drops the line", async () => {
    seed();
    await resolveUnresolvedRow(DECK, ROW, ORACLE);
    expect(stub.state.inserts).toEqual([
      { values: { deckId: DECK, oracleId: ORACLE }, mode: "nothing" },
    ]);
    expect(stub.state.deletedFrom).toEqual(["deck_unresolved_rows"]);
    // Answering a line is an edit: the deck the player is left looking at is
    // not the one they had, so Home's resume block must be able to say so.
    // And, in the same transaction, the deck's stored analysis goes stale (`touchDeck`).
    expect(stub.state.updates).toEqual([
      { table: "decks", values: { lastEditedAt: expect.anything() } },
      { table: "deck_profiles", values: { dirty: true } },
    ]);
    // Resolving a row puts a card in the deck, which is a claim: this deck's own
    // pages, and never a page another reader shares.
    expect(stub.state.revalidated).toEqual([
      ...claimSurfaces(DECK),
    ]);
    // And the reader's own saved lists, which every other surface a claim moves reads.
    expect(stub.state.updatedTags).toEqual(["user-lists:user_1"]);
  });

  it("leaves a non-basic already in the deck at one copy", async () => {
    seed();
    await resolveUnresolvedRow(DECK, ROW, ORACLE);
    // onConflictDoNothing is the increment guard: singleton means a repeat is a
    // no-op rather than a duplicate row.
    expect(stub.state.inserts[0].mode).toBe("nothing");
    expect(stub.state.inserts[0].values).not.toHaveProperty("quantity");
  });

  it("increments a basic land already in the deck by the line's quantity", async () => {
    seed({ typeLine: "Basic Land — Island" });
    await resolveUnresolvedRow(DECK, ROW, ORACLE);
    expect(stub.state.inserts).toEqual([
      { values: { deckId: DECK, oracleId: ORACLE, quantity: 3 }, mode: "update" },
    ]);
  });

  it("never puts the commander into the 99, but still answers the line", async () => {
    seed();
    await resolveUnresolvedRow(DECK, ROW, COMMANDER);
    expect(stub.state.inserts).toEqual([]);
    expect(stub.state.deletedFrom).toEqual(["deck_unresolved_rows"]);
  });

  it("scopes both lookups server-side", async () => {
    seed();
    await resolveUnresolvedRow(DECK, ROW, ORACLE);
    expect(whereParams("decks")).toEqual(expect.arrayContaining([DECK, "user_1"]));
    expect(whereParams("deck_unresolved_rows")).toEqual(expect.arrayContaining([ROW, DECK]));
  });

  it("rejects a row that belongs to another deck", async () => {
    seed({ rowBelongs: false });
    await expect(resolveUnresolvedRow(DECK, ROW, ORACLE)).rejects.toThrow("unresolved row not found");
    expect(stub.state.inserts).toEqual([]);
  });

  // The line is claimed by the DELETE, not by a read that a second call could
  // make before the first one finished. Two clicks landing together used to
  // both see the row, and the basic-land branch adds the line's quantity — so
  // the second one added three more Islands to a deck that had gained them once.
  it("gives the same line to only one of two concurrent resolves", async () => {
    seed({ typeLine: "Basic Land — Island" });
    await Promise.allSettled([
      resolveUnresolvedRow(DECK, ROW, ORACLE),
      resolveUnresolvedRow(DECK, ROW, ORACLE),
    ]);
    expect(stub.state.inserts).toEqual([
      { values: { deckId: DECK, oracleId: ORACLE, quantity: 3 }, mode: "update" },
    ]);
  });

  it("rejects a deck that belongs to another user", async () => {
    seed({ deckOwned: false });
    await expect(resolveUnresolvedRow(DECK, ROW, ORACLE)).rejects.toThrow("deck not found");
    expect(stub.state.inserts).toEqual([]);
    expect(stub.state.deletedFrom).toEqual([]);
  });

  // The picker's search filters to commander-legal cards, so only a crafted
  // request reaches this — which is the same reason importDeck re-validates the
  // commander the picker sent back.
  it("refuses a card that is not commander legal", async () => {
    seed({ commanderLegal: false });
    await expect(resolveUnresolvedRow(DECK, ROW, ORACLE)).rejects.toThrow(
      "card is not commander legal",
    );
    expect(stub.state.inserts).toEqual([]);
  });

  it("rejects an oracle id no card carries", async () => {
    seed();
    stub.state.cards.length = 0;
    await expect(resolveUnresolvedRow(DECK, ROW, ORACLE)).rejects.toThrow("card not found");
    // The delete is issued before this point now, so the line only survives
    // because the transaction rolls back — which the fake does not model.
    expect(stub.state.inserts).toEqual([]);
  });
});

describe("deleteUnresolvedRow", () => {
  it("deletes the row and revalidates", async () => {
    seed();
    await deleteUnresolvedRow(DECK, ROW);
    expect(stub.state.deletedFrom).toEqual(["deck_unresolved_rows"]);
    // A dropped line changes no claim, so the availability surfaces stay out.
    expect(stub.state.revalidated).toEqual(deckSurfaces(DECK));
    expect(stub.state.updatedTags).toEqual([]);
  });

  it("scopes both lookups server-side", async () => {
    seed();
    await deleteUnresolvedRow(DECK, ROW);
    expect(whereParams("decks")).toEqual(expect.arrayContaining([DECK, "user_1"]));
    expect(whereParams("deck_unresolved_rows")).toEqual(expect.arrayContaining([ROW, DECK]));
  });

  it("rejects a row that belongs to another deck", async () => {
    seed({ rowBelongs: false });
    await expect(deleteUnresolvedRow(DECK, ROW)).rejects.toThrow("unresolved row not found");
    expect(stub.state.revalidated).toEqual([]);
  });

  it("rejects a deck that belongs to another user", async () => {
    seed({ deckOwned: false });
    await expect(deleteUnresolvedRow(DECK, ROW)).rejects.toThrow("deck not found");
    expect(stub.state.deletedFrom).toEqual([]);
  });
});

describe("importDeck — I own these cards (no-collection entry)", () => {
  const SOL_RING = "a0000000-0000-4000-8000-000000000001";
  const ATREUS = "a0000000-0000-4000-8000-000000000002";
  const KRATOS = "a0000000-0000-4000-8000-000000000003";
  const ACTION = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const OWNED_DECK = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const LIST = "Commander\n1 Atreus, God of War\n1 Kratos, God of War\n\nDeck\n1 Sol Ring (LTC) 284\n1 Not A Card";
  const run = (over: { own?: boolean; actionId?: string } = {}) =>
    importDeck({ text: LIST, source: "paste", name: "Father and son", ...over });
  const deckInserts = () => stub.state.inserts.filter((i) => "commanderOracleId" in i.values);

  beforeEach(() => {
    stub.state.cards.push(...catalog);
    own.importDeckOwned.mockReset();
    own.readDeckOwnLines.mockReset();
    own.readDeckOwnLines.mockResolvedValue([{ oracleId: SOL_RING, setCode: "", condition: null, quantity: 1 }]);
    own.importDeckOwned.mockResolvedValue({ ok: true, deckId: OWNED_DECK, entryId: ACTION });
  });

  it("with own unticked, writes the deck exactly as shipped", async () => {
    const result = await run({ own: false });
    expect(result).toMatchObject({ ok: true, deckId: stub.DECK_ID });
    expect(own.importDeckOwned).not.toHaveBeenCalled();
    expect(deckInserts()).toHaveLength(1);
  });

  it("ticked, adds the body and both commanders and writes the deck only through the add", async () => {
    const result = await run({ own: true, actionId: ACTION });
    expect(result).toMatchObject({ ok: true, deckId: OWNED_DECK, unresolvedCount: 1 });
    // The plain transaction never ran: the deck is the add's to write, inside its own transaction.
    expect(deckInserts()).toHaveLength(0);
    expect(own.readDeckOwnLines).toHaveBeenCalledWith(expect.objectContaining({
      cards: [{ oracleId: SOL_RING, quantity: 1 }],
      commanderOracleIds: [ATREUS, KRATOS],
      named: [expect.objectContaining({ oracleId: SOL_RING, setCode: "ltc", collectorNumber: "284" })],
    }));
    const [userId, deck, items, actionId] = own.importDeckOwned.mock.calls[0];
    expect([userId, actionId]).toEqual(["user_1", ACTION]);
    expect(deck).toMatchObject({ commanderOracleId: ATREUS, partnerOracleId: KRATOS, unresolved: [expect.objectContaining({ rawName: "Not A Card" })] });
    expect(items).toEqual([{ oracleId: SOL_RING, setCode: "", condition: null, quantity: 1 }]);
  });

  it("ticked and refused, answers addFailed and writes no deck", async () => {
    own.importDeckOwned.mockResolvedValue({ ok: false });
    const result = await run({ own: true, actionId: ACTION });
    expect(result).toMatchObject({ ok: false, reason: "addFailed" });
    expect(deckInserts()).toHaveLength(0);
    expect(stub.state.revalidated).toEqual([]);
  });

  // A write that throws has rolled back, so it is the same refusal: never an exception at the caller.
  it("ticked and the write throws, answers addFailed", async () => {
    own.importDeckOwned.mockRejectedValue(new Error("deadlock"));
    const result = await run({ own: true, actionId: ACTION });
    expect(result).toMatchObject({ ok: false, reason: "addFailed" });
    expect(stub.state.revalidated).toEqual([]);
  });

  // With nothing held, the named Sol Ring LTC 284 is one the add brings in: it is the
  // deck's pick and the strip does not call it missing from the collection.
  it("takes a named printing the add brings in as the pick, not as missing", async () => {
    own.readDeckOwnLines.mockResolvedValue([
      { oracleId: SOL_RING, setCode: "ltc", collectorNumber: "284", scryfallId: "s1", finish: "nonfoil", condition: null, quantity: 1 },
      { oracleId: ATREUS, setCode: "", scryfallId: null, finish: "nonfoil", condition: null, quantity: 1 },
    ]);
    const result = await run({ own: true, actionId: ACTION });
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(result.printingsKept).toBe(1);
    expect(result.printingsNotOwned).toBe(0);
    const [, deck] = own.importDeckOwned.mock.calls[0];
    expect(deck.printings).toEqual([{ oracleId: SOL_RING, setCode: "ltc", collectorNumber: "284" }]);
  });

  it("ticked, refuses a missing or malformed action id before any write", async () => {
    await expect(run({ own: true })).rejects.toThrow(/action id/);
    await expect(run({ own: true, actionId: "nope" })).rejects.toThrow(/action id/);
    expect(own.importDeckOwned).not.toHaveBeenCalled();
    expect(deckInserts()).toHaveLength(0);
  });
});
