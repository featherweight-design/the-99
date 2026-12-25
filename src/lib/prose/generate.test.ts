import { describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("../../db", () => ({ db: stub.db }));
vi.mock("../cache/stamp-catalog", () => ({ stampCatalogRefresh: vi.fn(async () => {}) }));

import { generateCommanderProse as generate, restampCommanderProse, type GenerateOptions, type ProseCandidate } from "./generate";
import { legacyProseInputHash, proseInputHash } from "./prompt";
import { NoTextReplyError } from "./reply-shape";

const TAGS = [{ slug: "spellslinger", label: "Spellslinger", count: 900 }];

const TEXT = "You may cast an instant or sorcery spell from your graveyard during each of your turns.";

/** The run with a fact check that passes, unless a test says otherwise. */
const generateCommanderProse = (o: Omit<GenerateOptions, "check"> & Partial<Pick<GenerateOptions, "check">>) =>
  generate({ check: async () => "PASS", ...o });

const ACCEPTED =
  "Kess decks tend to cast the same few spells twice, leaning on cheap draw and graveyard value rather than one combo line.";

function candidate(overrides: Partial<ProseCandidate> = {}): ProseCandidate {
  return {
    oracleId: "oracle-kess",
    name: "Kess, Dissident Mage",
    tags: TAGS,
    typeLine: "Legendary Creature — Human Wizard",
    oracleText: TEXT,
    prose: null,
    proseInputHash: null,
    ...overrides,
  };
}

describe("generateCommanderProse", () => {
  it("stops the whole run on a reply with no text block, after one call", async () => {
    const complete = vi.fn(async () => {
      throw new NoTextReplyError({ blockTypes: ["thinking"], stopReason: "max_tokens", textChars: 0, inputTokens: 90, outputTokens: 200, model: "m" });
    });
    const write = vi.fn(async () => {});
    await expect(
      generateCommanderProse({
        complete,
        loadCandidates: async () => [candidate({ oracleId: "a" }), candidate({ oracleId: "b" })],
        write,
      }),
    ).rejects.toThrow(/no text block: blocks \[thinking\], stop_reason max_tokens/);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
  });

  it("with nullOnly, asks only for null sentences and leaves a stale one alone", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const write = vi.fn(async (_id: string) => {});
    const r = await generateCommanderProse({
      complete,
      write,
      nullOnly: true,
      loadCandidates: async () => [
        candidate({ oracleId: "never" }),
        candidate({ oracleId: "stale", prose: "An older sentence.", proseInputHash: "old-hash" }),
      ],
    });
    expect(write.mock.calls.map((c) => c[0])).toEqual(["never"]);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ written: 1, stale: 1 });
  });

  it("asks no more than maxCommanders, and defers the rest to the next run", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [candidate({ oracleId: "a" }), candidate({ oracleId: "b" }), candidate({ oracleId: "c" })],
      write,
      maxCommanders: 2,
    });
    expect(r.written).toBe(2);
    expect(r.deferred).toBe(1);
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("stops cleanly when the caller's spend stop says so, deferring the rest", async () => {
    let spent = 0;
    const complete = vi.fn(async () => { spent += 1; return ACCEPTED; });
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [candidate({ oracleId: "a" }), candidate({ oracleId: "b" }), candidate({ oracleId: "c" })],
      write: vi.fn(async () => {}),
      shouldStop: () => spent >= 2,
    });
    expect({ written: r.written, deferred: r.deferred }).toEqual({ written: 2, deferred: 1 });
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it("counts what a dry run would generate and calls nothing", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const write = vi.fn(async () => {});
    const fresh = candidate({ oracleId: "oracle-kess", prose: ACCEPTED, proseInputHash: proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT) });
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [fresh, candidate({ oracleId: "b" })],
      write,
      dryRun: true,
    });
    expect({ written: r.written, fresh: r.fresh, deferred: r.deferred }).toEqual({ written: 0, fresh: 1, deferred: 1 });
    expect(complete).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("writes an accepted string with its input hash", async () => {
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED,
      loadCandidates: async () => [candidate()],
      write,
    });
    expect(r.written).toBe(1);
    expect(write).toHaveBeenCalledWith(
      "oracle-kess",
      ACCEPTED,
      proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT),
    );
  });

  // The whole point of the contract: a string that fails it is not stored, not shortened.
  it("leaves the row null when every attempt fails the contract", async () => {
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => "Kess decks are good.",
      loadCandidates: async () => [candidate()],
      write,
      attempts: 2,
    });
    expect(write).not.toHaveBeenCalled();
    expect(r).toMatchObject({ written: 0, rejected: 1, failed: 0 });
  });

  it("retries a rejection and keeps the first acceptable string", async () => {
    const replies = ["too short", ACCEPTED];
    const r = await generateCommanderProse({
      complete: async () => replies.shift() ?? null,
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 3,
    });
    expect(r.written).toBe(1);
    expect(replies).toHaveLength(0);
  });

  it("counts an unreachable model separately from a rejected string", async () => {
    const r = await generateCommanderProse({
      complete: async () => null,
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 2,
    });
    expect(r).toMatchObject({ rejected: 0, failed: 1 });
  });

  // A client that throws is unreachable by another name, and the commanders behind this
  // one in the batch still have to be asked.
  it("carries on past a model client that throws", async () => {
    const write = vi.fn(async () => {});
    let call = 0;
    const r = await generateCommanderProse({
      complete: async () => {
        if (++call === 1) throw new Error("socket hang up");
        return ACCEPTED;
      },
      loadCandidates: async () => [
        candidate({ oracleId: "oracle-thrown", name: "Thrown" }),
        candidate(),
      ],
      write,
      attempts: 1,
    });
    expect(r).toMatchObject({ written: 1, rejected: 0, failed: 1 });
    expect(write).toHaveBeenCalledWith(
      "oracle-kess",
      ACCEPTED,
      proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT),
    );
  });

  // Before generation, not after — a suppressed commander is never asked for.
  it("never calls the model for a suppressed commander", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [candidate()],
      write: async () => {},
      suppressed: (id) => id === "oracle-kess",
    });
    expect(complete).not.toHaveBeenCalled();
    expect(r.suppressed).toBe(1);
  });

  it("skips a row whose stored hash still matches its inputs", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [
        candidate({
          prose: ACCEPTED,
          proseInputHash: proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT),
        }),
      ],
      write: async () => {},
    });
    expect(complete).not.toHaveBeenCalled();
    expect(r.fresh).toBe(1);
  });

  // The summary a run prints is only actionable if it says which rule did the rejecting,
  // and the four rules are fixed by four different changes to the prompt.
  it("tallies rejected attempts by the rule that rejected them", async () => {
    const r = await generateCommanderProse({
      complete: async () => "Kess decks are good.",
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 2,
    });
    expect(r.rejectedBy).toEqual({ length: 2, sentences: 0, "front-loading": 0, hedge: 0, spelling: 0, unsupported: 0 });
  });

  it("counts attempts, not commanders, so one commander can fill the tally", async () => {
    const r = await generateCommanderProse({
      complete: async () =>
        "Urabrask the Hidden decks tend to overwhelm opponents early with haste-enabled aggro, usually backed by burn and extra combat steps to close games fast.",
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 3,
    });
    expect(r).toMatchObject({ rejected: 1 });
    expect(r.rejectedBy["front-loading"]).toBe(3);
  });

  // Three attempts at the identical prompt returned three identical sentences in the run
  // that prompted this, so a retry has to be told what was wrong with the last one.
  it("carries the rejection back into the retry's prompt", async () => {
    const prompts: string[] = [];
    await generateCommanderProse({
      complete: async (p) => {
        prompts.push(p);
        return "Kess decks are good.";
      },
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 2,
    });
    expect(prompts[0]).not.toContain("A previous attempt was rejected");
    expect(prompts[1]).toContain("A previous attempt was rejected. It was:\nKess decks are good.");
  });

  // Nothing came back, so there is nothing to feed back — a retry after a failed call must
  // not quote a string the model never produced.
  it("asks again with the first prompt when the call itself failed", async () => {
    const prompts: string[] = [];
    let call = 0;
    await generateCommanderProse({
      complete: async (p) => {
        prompts.push(p);
        return ++call === 1 ? null : ACCEPTED;
      },
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 2,
    });
    expect(prompts[1]).not.toContain("A previous attempt was rejected");
  });

  // A call that returned nothing produces no sentence to feed back, so the rule the attempt
  // before it broke is still the most useful thing the next prompt can say.
  it("keeps carrying the last real rejection past a failed call", async () => {
    const prompts: string[] = [];
    const replies: (string | null)[] = ["Kess decks are good.", null, ACCEPTED];
    await generateCommanderProse({
      complete: async (p) => {
        prompts.push(p);
        return replies.shift() ?? null;
      },
      loadCandidates: async () => [candidate()],
      write: async () => {},
      attempts: 3,
    });
    expect(prompts[2]).toContain("A previous attempt was rejected. It was:\nKess decks are good.");
  });

  it("regenerates a row whose inputs have moved on", async () => {
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED,
      loadCandidates: async () => [candidate({ prose: "old sentence", proseInputHash: "stale" })],
      write: async () => {},
    });
    expect(r).toMatchObject({ written: 1, fresh: 0 });
  });

  // A sentence current under the legacy hash describes the same inputs today, so it takes the
  // new stamp with no model call; one stale under both is regenerated as before.
  it("re-stamps a row current under the legacy hash without calling the model", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const restamp = vi.fn(async () => {});
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete,
      loadCandidates: async () => [
        candidate({ prose: ACCEPTED, proseInputHash: legacyProseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS) }),
      ],
      write,
      restamp,
    });
    expect(complete).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(restamp).toHaveBeenCalledWith("oracle-kess", proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT));
    expect(r).toMatchObject({ restamped: 1, fresh: 0, written: 0 });
  });

  it("counts a legacy-current row on a dry run and writes nothing", async () => {
    const restamp = vi.fn(async () => {});
    const complete = vi.fn(async () => ACCEPTED);
    const r = await generateCommanderProse({
      complete,
      dryRun: true,
      loadCandidates: async () => [
        candidate({ prose: ACCEPTED, proseInputHash: legacyProseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS) }),
      ],
      write: async () => {},
      restamp,
    });
    expect(restamp).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(r).toMatchObject({ restamped: 1, deferred: 0 });
  });

  it("regenerates a row stale under both hashes rather than re-stamping it", async () => {
    const restamp = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED,
      loadCandidates: async () => [candidate({ prose: "old sentence", proseInputHash: "stale" })],
      write: async () => {},
      restamp,
    });
    expect(restamp).not.toHaveBeenCalled();
    expect(r).toMatchObject({ restamped: 0, written: 1 });
  });

  describe("the catalog stamp", () => {
    // `/commanders` caches its rankings, sentences included, on the catalog generation, and this
    // job runs after the index has stamped: its own writes need their own stamp.
    it("stamps once, after the writes, when anything was written", async () => {
      const order: string[] = [];
      const r = await generateCommanderProse({
        complete: async () => ACCEPTED,
        loadCandidates: async () => [candidate(), candidate({ oracleId: "oracle-two" })],
        write: async (id) => { order.push(`write ${id}`); },
        stamp: async () => { order.push("stamp"); },
      });
      expect(r.written).toBe(2);
      expect(order).toEqual(["write oracle-kess", "write oracle-two", "stamp"]);
    });

    it("stamps nothing when nothing was written", async () => {
      const stamp = vi.fn(async () => {});
      await generateCommanderProse({
        complete: async () => ACCEPTED,
        loadCandidates: async () => [candidate({ prose: ACCEPTED, proseInputHash: proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT) })],
        write: async () => {},
        stamp,
      });
      expect(stamp).not.toHaveBeenCalled();
    });

    it("still stamps what it wrote when the run dies part-way", async () => {
      const stamp = vi.fn(async () => {});
      let writes = 0;
      await expect(generateCommanderProse({
        complete: async () => ACCEPTED,
        loadCandidates: async () => [candidate(), candidate({ oracleId: "oracle-two" })],
        write: async () => { if (++writes === 2) throw new Error("connection lost"); },
        stamp,
      })).rejects.toThrow("connection lost");
      expect(stamp).toHaveBeenCalledTimes(1);
    });
  });
});

describe("the fact check", () => {
  const FAIL = "claim: ...\nFAIL: it casts spells twice, but the card casts them from the graveyard.";

  it("stores nothing the check fails, and lists the commander", async () => {
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED, check: async () => FAIL,
      loadCandidates: async () => [candidate()], write, attempts: 2,
    });
    expect(write).not.toHaveBeenCalled();
    expect(r).toMatchObject({ written: 0, rejected: 1, rejectedBy: { unsupported: 2 } });
    expect(r.unsupported).toEqual([{ name: "Kess, Dissident Mage", text: ACCEPTED, problem: "it casts spells twice, but the card casts them from the graveyard." }]);
  });

  it("tells the next attempt what was false", async () => {
    const prompts: string[] = [];
    const verdicts = [FAIL, "PASS"];
    const r = await generateCommanderProse({
      complete: async (p) => { prompts.push(p); return ACCEPTED; }, check: async () => verdicts.shift()!,
      loadCandidates: async () => [candidate()], write: async () => {},
    });
    expect(r.written).toBe(1);
    expect(prompts[1]).toContain("the card casts them from the graveyard.");
  });

  it.each([["a failed call", null], ["a reply cut off before its verdict", "claim: casts spells twice, sup"]])("never reads %s as a pass", async (_n, reply) => {
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED, check: async () => reply,
      loadCandidates: async () => [candidate()], write, attempts: 2,
    });
    expect(write).not.toHaveBeenCalled();
    expect(r).toMatchObject({ written: 0, rejected: 1 });
  });

  it("does not spend a check on a sentence the form contract rejects", async () => {
    const check = vi.fn(async () => "PASS");
    await generateCommanderProse({ complete: async () => "Kess decks are good.", check, loadCandidates: async () => [candidate()], write: async () => {} });
    expect(check).not.toHaveBeenCalled();
  });
});

describe("a commander with little to write from", () => {
  const THIN = [{ slug: "cats", label: "Cats", count: 1 }];
  const CARD_ONLY = "Kess rewards a graveyard full of cheap spells, since every turn offers one more instant or sorcery to cast again from there.";

  it("takes a sentence about the card, with no hedge, when no theme has enough decks", async () => {
    const write = vi.fn(async () => {});
    const r = await generateCommanderProse({ complete: async () => CARD_ONLY, loadCandidates: async () => [candidate({ tags: THIN })], write });
    expect(r.written).toBe(1);
  });

  it("asks nothing and empties the sentence when there is no rules text either", async () => {
    const complete = vi.fn(async () => ACCEPTED);
    const clear = vi.fn(async () => {});
    const stamp = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete, clear, stamp,
      loadCandidates: async () => [candidate({ tags: THIN, oracleText: "", prose: "old" }), candidate({ oracleId: "never", tags: THIN, oracleText: null })],
    });
    expect(complete).not.toHaveBeenCalled();
    expect(clear.mock.calls).toEqual([["oracle-kess"]]);
    expect(stamp).toHaveBeenCalledTimes(1);
    expect(r.noBasis).toBe(2);
  });

  it("leaves a stored sentence alone when only the empty ones are being filled", async () => {
    const clear = vi.fn(async () => {});
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED, clear, nullOnly: true,
      loadCandidates: async () => [candidate({ tags: THIN, oracleText: "", prose: "old" })],
    });
    expect(clear).not.toHaveBeenCalled();
    expect(r).toMatchObject({ noBasis: 0, stale: 1 });
  });
});

describe("several commanders at once", () => {
  const many = () => Array.from({ length: 9 }, (_, i) => candidate({ oracleId: `c${i}` }));

  it("writes each commander once and keeps to the cap", async () => {
    const ids: string[] = [];
    let live = 0, most = 0;
    const r = await generateCommanderProse({
      complete: async () => { most = Math.max(most, ++live); await new Promise((d) => setTimeout(d, 1)); live--; return ACCEPTED; },
      loadCandidates: async () => many(), write: async (id) => { ids.push(id); }, concurrency: 3, maxCommanders: 7,
    });
    expect(new Set(ids).size).toBe(7);
    expect(r).toMatchObject({ written: 7, deferred: 2 });
    expect(most).toBe(3);
  });

  it("holds a commander while the stop decides, never passes the cap meanwhile, and says when each it let through is done", async () => {
    let live = 0, most = 0, finished = 0;
    const r = await generateCommanderProse({
      complete: async () => ACCEPTED, loadCandidates: async () => many(), write: async () => {}, stamp: async () => {}, concurrency: 9, maxCommanders: 4,
      shouldStop: async () => { await new Promise((d) => setTimeout(d, 1)); most = Math.max(most, ++live); return false; },
      done: () => { live--; finished++; },
    });
    expect(r).toMatchObject({ written: 4, deferred: 5 });
    expect(finished).toBe(4);
    expect(live).toBe(0);
    expect(most).toBeLessThanOrEqual(4);
  });

  it("lets no held commander through once another has died", async () => {
    let free: (() => void) | null = null;
    let first = true;
    const complete = vi.fn(async () => { throw new NoTextReplyError({ blockTypes: [], stopReason: "max_tokens", textChars: 0, inputTokens: 90, outputTokens: 200, model: "m" }); });
    await expect(generateCommanderProse({
      complete, loadCandidates: async () => many(), concurrency: 2,
      shouldStop: async () => { if (first) { first = false; return false; } await new Promise<void>((r) => { free = r; }); return false; },
      done: () => free?.(),
    })).rejects.toThrow();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("stops taking commanders after one dies, and stamps once the others have finished", async () => {
    const stamp = vi.fn(async () => {});
    let writes = 0, landed = 0, landedAtStamp = -1;
    stamp.mockImplementation(async () => { landedAtStamp = landed; });
    await expect(generateCommanderProse({
      complete: async () => ACCEPTED, loadCandidates: async () => many(), stamp, concurrency: 3,
      write: async () => {
        if (++writes === 2) throw new Error("connection lost");
        await new Promise((d) => setTimeout(d, 5));
        landed++;
      },
    })).rejects.toThrow("connection lost");
    expect(writes).toBeLessThan(9);
    expect(landed).toBe(writes - 1);
    expect(landedAtStamp).toBe(landed);
    expect(stamp).toHaveBeenCalledTimes(1);
  });
});

describe("restampCommanderProse", () => {
  const NEW = proseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS, TEXT);
  const LEGACY = legacyProseInputHash("oracle-kess", "Kess, Dissident Mage", TAGS);
  const rows = () => [
    candidate({ oracleId: "legacy", prose: ACCEPTED, proseInputHash: legacyProseInputHash("legacy", "Kess, Dissident Mage", TAGS) }),
    candidate({ prose: ACCEPTED, proseInputHash: NEW }),
    candidate({ oracleId: "stale", prose: ACCEPTED, proseInputHash: LEGACY }),
    candidate({ oracleId: "empty" }),
  ];

  it("re-stamps only the rows current under the legacy hash", async () => {
    const restamp = vi.fn(async () => {});
    const r = await restampCommanderProse({ loadCandidates: async () => rows(), restamp, suppressed: () => false });
    expect(restamp.mock.calls).toEqual([["legacy", proseInputHash("legacy", "Kess, Dissident Mage", TAGS, TEXT)]]);
    expect(r).toEqual({ restamped: 1, fresh: 1, stale: 1 });
  });

  it("writes nothing on a dry run", async () => {
    const restamp = vi.fn(async () => {});
    const r = await restampCommanderProse({ loadCandidates: async () => rows(), restamp, suppressed: () => false, dryRun: true });
    expect(restamp).not.toHaveBeenCalled();
    expect(r.restamped).toBe(1);
  });
});
