import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_VIEW } from "@/test/env-view";

// `run` stamps the contract it WROTE under on the pending row `startRun` inserts. This drives the
// real `writeSynopsisFor` up to that insert (which throws a sentinel to stop the run) and reads the
// `contractVersion` off the values, so a wiring slip between `factsWithSource` and `startRun` is
// seen. The unit tests beside it cover each half; nothing else covers the join.

const STOP = new Error("stop after the insert");
const state = vi.hoisted(() => ({
  topSelects: [] as unknown[][],
  txSelects: [] as unknown[][],
  inserted: [] as Record<string, unknown>[],
  /** What the run row settled with, when the insert is let through. */
  settled: [] as Record<string, unknown>[],
  insertGoes: false,
  groups: [] as { name: string; cards: { oracleId: string; name: string }[]; copies: number; main: boolean }[],
  labels: null as (() => Promise<Map<string, unknown>>) | null,
}));

// A drizzle-shaped chain: every builder method returns it, and awaiting it pops the next queued result.
function chain(queue: unknown[][]): unknown {
  const c: unknown = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === "then") return (res: (v: unknown) => void) => res(queue.shift() ?? []);
      return () => c;
    },
  });
  return c;
}
const tx = {
  select: () => chain(state.txSelects),
  insert: () => ({
    values: (v: Record<string, unknown>) => {
      state.inserted.push(v);
      return { returning: () => (state.insertGoes ? Promise.resolve([{ id: "run-1" }]) : Promise.reject(STOP)) };
    },
  }),
  update: () => ({
    set: (v: Record<string, unknown>) => {
      state.settled.push(v);
      return { where: () => ({ returning: async () => [{ callId: "call-1" }] }) };
    },
  }),
};
vi.mock("../../db", () => ({
  db: {
    select: () => chain(state.topSelects),
    transaction: (cb: (t: typeof tx) => unknown) => cb(tx),
  },
}));
vi.mock("./combo-facts", () => ({ loadComboFacts: async () => null }));
vi.mock("../staples/universal", () => ({ loadUniversalStaples: async () => new Set<string>() }));
vi.mock("../labels/read", () => ({ readLabels: () => state.labels!() }));
vi.mock("./reaper", () => ({ reapSynopses: async () => undefined }));
vi.mock("./method-notice", async (orig) => ({
  ...(await orig<typeof import("./method-notice")>()),
  freeRunsFor: async () => ({ attempts: 0, succeeded: false }),
}));
vi.mock("../model/allowance", async (orig) => ({
  ...(await orig<typeof import("../model/allowance")>()),
  reserveModelCall: async () => ({ id: "call-1" }),
  settleModelCall: async () => undefined,
}));
// The legality withhold (`holdsIllegalCard`, then `liveOffendingIds` under the lock): a legal deck.
vi.mock("../notices/read", async (orig) => ({
  ...(await orig<typeof import("../notices/read")>()),
  holdsIllegalCard: async () => false,
  liveOffendingIds: async () => [],
}));
vi.mock("../notices/overview", async (orig) => ({
  ...(await orig<typeof import("../notices/overview")>()),
  overviewDataMovedFor: async () => false,
}));
// The deck's main group, which the stub's plan does not name. Empty unless a test sets it.
vi.mock("../how-deck-wins/groups", async (orig) => ({
  ...(await orig<typeof import("../how-deck-wins/groups")>()),
  readGroups: async () => state.groups,
}));
vi.mock("../how-deck-wins/usual", () => ({ readUsual: async () => [] }));
vi.mock("../profile/load", async (orig) => ({
  ...(await orig<typeof import("../profile/load")>()),
  readProfileHead: async () => ({ head: true }),
}));

const profile = {
  commanderOracleIds: ["id-Kratos"],
  cards: ["Kratos", "Heliod", "Thor", "Boar", "Sif"].map((name) => ({
    oracleId: `id-${name}`, name, typeLine: "Card", cmc: 1, quantity: 1, layout: "normal",
  })),
  counts: { landCapable: 37 },
  roles: { counts: { ramp: 11 }, cards: { ramp: [], draw: [], removal: [], wipes: [], land: [] } },
  colours: { identity: ["R"], unproducible: [] },
  brackets: { comboReach: { tutors: [], reaches: [] }, twoCardCombos: [] },
} as never;
const analyzedAt = new Date("2026-10-11T10:00:00Z");
vi.mock("../profile/stored", async (orig) => ({
  ...(await orig<typeof import("../profile/stored")>()),
  readStoredReading: async () => ({ fresh: true, profile, analyzedAt }),
  sameList: () => true,
}));

import { defaultDeps, synopsisCallSettings, writeSynopsisFor } from "./generate";
import { stubReply } from "./stub";
import { SYNOPSIS_MAX_TOKENS, SYNOPSIS_MAX_TOKENS_V8 } from "./limits";

const deps = {
  modelName: "model-v2",
  model: async () => ({ ok: false as const, errorClass: "upstream_busy" as const }),
  now: () => new Date("2026-10-11T12:00:00Z"),
};

/** Queues what one write reads, up to its insert. */
function queueReads() {
  state.topSelects = [
    [{ list: "list-1", at: analyzedAt, dirty: false, seenSeq: 0 }], // freshReading's profile row
    [], // readShownSynopsis: no overview yet
    [], // the cards' texts
  ];
  state.txSelects = [
    [{ commander: "id-Kratos", partner: null }], // the deck row
    [{ fingerprint: "list-1", profileVersion: 1, dirty: false }], // the stored reading
    [], // no overview for this list yet
  ];
  state.inserted = [];
  state.settled = [];
}

/** Runs one write and returns the contract the pending row was stamped with. */
async function stampedRow(opts: { labelsFail?: boolean }) {
  state.labels = opts.labelsFail ? async () => { throw new Error("down"); } : async () => new Map();
  state.insertGoes = false;
  queueReads();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(writeSynopsisFor("deck-1", "user-1", deps, ENV_VIEW)).rejects.toBe(STOP);
  expect(state.inserted).toHaveLength(1);
  return state.inserted[0];
}
const stampedContract = async (opts: Parameters<typeof stampedRow>[0]) => (await stampedRow(opts)).contractVersion;

describe("the contract a write stamps on its run", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  // A player deck's write is contract 13, the v2 method's stages shape, always (its switch is retired), a failed
  // label read included.
  it("stamps 13", async () => {
    expect(await stampedContract({})).toBe(13);
  });

  it("stamps 13 when the label read fails and the figures fall back", async () => {
    expect(await stampedContract({ labelsFail: true })).toBe(13);
  });
});

describe("a note saved since the list's overview was written", () => {
  const on = { ...ENV_VIEW, HOW_DECK_WINS_ENABLED: "true" } as NodeJS.ProcessEnv;
  const press = async (env: NodeJS.ProcessEnv, note: string, wins: unknown = { text: "Go wide.", parts: [] }) => {
    state.labels = async () => new Map();
    state.insertGoes = false;
    queueReads();
    state.topSelects.splice(1, 1,
      [{ id: "syn-1", fingerprint: "list-1", contractVersion: 13, createdAt: analyzedAt, content: { verdicts: [{ section: "overview", status: "ok" }], overview: "Old.", wins }, seenSeq: 0, winNote: "Go wide." }],
      [{ note, tagline: null }]);
    return writeSynopsisFor("deck-1", "user-1", deps, env);
  };

  it("writes again from the new note and stamps it, behind the switch", async () => {
    await expect(press(on, "Go tall.")).rejects.toBe(STOP);
    expect(state.inserted[0].winNote).toBe("Go tall.");
    expect((await press(on, "Go wide.")).kind).toBe("reused");
    expect((await press(ENV_VIEW, "Go tall.")).kind).toBe("reused");
    expect(state.inserted).toEqual([]);
  });

  it("writes again over an overview from before there were plans, behind the same switch", async () => {
    await expect(press(on, "Go wide.", null)).rejects.toBe(STOP);
    expect((await press(ENV_VIEW, "Go wide.", null)).kind).toBe("reused");
  });
});

describe("what was wrong with the first answer, on the run row", () => {
  it("is the first answer's, though the repair that followed passed its Overview", async () => {
    state.labels = async () => new Map();
    state.insertGoes = true;
    queueReads();
    let calls = 0;
    await writeSynopsisFor("deck-1", "user-1", {
      ...deps,
      model: async (_req, facts) => stubReply(facts, calls++ === 0 ? "partial" : "survived", false, true, true),
    }, ENV_VIEW);
    expect(calls).toBe(2);
    const [row] = state.settled as { content: { verdicts: unknown[] } | null; firstDraft: { refused: unknown[] } }[];
    expect(row.firstDraft.refused).toContainEqual({ section: "overview", reason: "unknown_card" });
    expect(row.content?.verdicts).toContainEqual(expect.objectContaining({ section: "overview", status: "ok" }));
  });
});

describe("the brief correction", () => {
  const USAGE = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  /** One write whose first answer fails its Overview alone; `fix` answers the correction. */
  const write = async (fix: NonNullable<Parameters<typeof writeSynopsisFor>[2]>["fix"]) => {
    state.labels = async () => new Map();
    state.insertGoes = true;
    queueReads();
    let calls = 0;
    await writeSynopsisFor("deck-1", "user-1", { ...deps, model: async (req, facts) => { calls += 1; return stubReply(facts, "partial", false, true, true, [], req.wins); }, fix }, ENV_VIEW);
    const [row] = state.settled as { content: { overview: string | null; verdicts: { section: string; status: string }[] } | null }[];
    return { calls, content: row.content };
  };
  const overviewOf = (content: Awaited<ReturnType<typeof write>>["content"]) => content?.verdicts.find((v) => v.section === "overview")?.status;

  it("is asked for the parts that failed instead of a second whole answer", async () => {
    const asked: (readonly string[])[] = [];
    const { calls, content } = await write(async (req) => { asked.push(req.parts); return { ok: true, value: { overview: "[[Kratos]] leads this deck." }, usage: USAGE }; });
    expect(calls).toBe(1);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("overview");
    expect(content?.overview).toBe("[[Kratos]] leads this deck.");
    expect(overviewOf(content)).toBe("ok");
  });

  it("leaves the first answer when the call fails or throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(overviewOf((await write(async () => ({ ok: false, errorClass: "upstream_busy" }))).content)).toBe("refused");
    expect(overviewOf((await write(async () => { throw new Error("down"); })).content)).toBe("refused");
  });
});

describe("the plan's one more try", () => {
  const USAGE = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  const second = { text: "Make them fight, then swing.", parts: [{ label: "Make them fight", cards: ["Sif"] }, { label: "Swing", cards: ["Boar"] }] };
  const write = async (plan: NonNullable<Parameters<typeof writeSynopsisFor>[2]>["plan"]) => {
    state.labels = async () => new Map();
    state.groups = [{ name: "Goad and forced attacks", cards: [{ oracleId: "id-Sif", name: "Sif" }], copies: 1, main: true }];
    state.insertGoes = true;
    queueReads();
    try {
      await writeSynopsisFor("deck-1", "user-1", { ...deps, model: async (req, facts) => stubReply(facts, "survived", false, true, true, [], req.wins), plan }, ENV_VIEW);
    } finally {
      state.groups = [];
    }
    return (state.settled as { content: { wins?: { text: string } } | null }[])[0].content;
  };

  it("is asked for what the draft left out, and stored when it has it", async () => {
    const asked: string[] = [];
    const content = await write(async (req) => { asked.push(req.user); return { ok: true, value: { wins: second }, usage: USAGE }; });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Left out: Goad and forced attacks");
    expect(content?.wins?.text).toBe(second.text);
  });

  it("leaves the draft when the call fails or throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const draft = "Build a board early, then turn it on the table before anyone can recover.";
    expect((await write(async () => ({ ok: false, errorClass: "upstream_busy" })))?.wins?.text).toBe(draft);
    expect((await write(async () => { throw new Error("down"); }))?.wins?.text).toBe(draft);
  });
});

// Decided 2026-10-11: the model is tied to the contract. Contract 7 was never measured on Sonnet 5.5, so it keeps
// its own model, which the eval harness still runs it on.
describe("the model each contract runs on", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it("keeps contract 7 on Sonnet 5 at low, its own ceiling, not streamed", () => {
    expect(synopsisCallSettings(false)).toEqual({ model: "claude-sonnet-5", effort: "low", maxTokens: SYNOPSIS_MAX_TOKENS, stream: false });
  });

  it("runs the v2 contracts on Sonnet 5.5 at medium, streamed under the larger ceiling", () => {
    expect(synopsisCallSettings(true)).toEqual({ model: "claude-sonnet-5-5", effort: "medium", maxTokens: SYNOPSIS_MAX_TOKENS_V8, stream: true });
    expect(SYNOPSIS_MAX_TOKENS_V8).toBe(16_000);
  });

  it("records the deps' model on the run", async () => {
    expect((await stampedRow({})).model).toBe("model-v2");
  });

  // What a live run records and `synopsisBills` prices must be the model contract 13 calls, never contract 7's.
  it("names contract 13's model on a live run's deps", () => {
    vi.stubEnv("SYNOPSIS_LIVE", "1");
    try {
      expect(defaultDeps().modelName).toBe(synopsisCallSettings(true).model);
      expect(defaultDeps().modelName).not.toBe(synopsisCallSettings(false).model);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
