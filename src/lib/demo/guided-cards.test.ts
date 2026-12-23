import { describe, expect, it } from "vitest";

import { guidedExample } from "../guided/example-run";
import { guidedCardIds } from "./guided-cards";

describe("the example Guided build", () => {
  it("names each card once: the plan's, then every role's", () => {
    const card = (oracleId: string) => ({ oracleId, name: oracleId, imageUri: null });
    const run = { plan: { stages: [], cards: { a: card("a"), b: card("b") } }, roles: [{ role: "ramp", cards: [card("b"), card("c")] }] };
    expect(guidedCardIds(run as unknown as Parameters<typeof guidedCardIds>[0])).toEqual(["a", "b", "c"]);
    expect(guidedCardIds({ plan: null, roles: undefined } as unknown as Parameters<typeof guidedCardIds>[0])).toEqual([]);
  });

  it("is a finished run with its dates as dates, and no account or deck id", () => {
    const { run, deckName } = guidedExample();
    expect(run.state).toBe("done");
    expect(run.createdAt).toBeInstanceOf(Date);
    expect(deckName.length).toBeGreaterThan(0);
    expect(guidedCardIds(run).length).toBeGreaterThan(20);
    expect(JSON.stringify(guidedExample())).not.toMatch(/user_[A-Za-z0-9]{10}|"(?:userId|deckId)"/);
  });
});
