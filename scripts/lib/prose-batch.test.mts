import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";

import type { Got, Sent } from "../eval/lib/batch.mjs";
import { mayGoDirect, proseBatcher, spendGate } from "./prose-batch";

const params = (text: string) => ({ model: "m", max_tokens: 1, messages: [{ role: "user", content: text }] }) as unknown as Sent["params"];
const textOf = (p: Sent["params"]) => (p.messages[0].content as string);
/** Answers each request with its own text, last first, as a batch may. */
const rig = (over: Partial<Parameters<typeof proseBatcher>[0]> = {}) => {
  const batches: Sent[][] = [];
  const submit = vi.fn(async (r: readonly Sent[]) => { batches.push([...r]); return `b${batches.length}`; });
  const collect = vi.fn(async (id: string): Promise<Got[]> =>
    batches[Number(id.slice(1)) - 1].map((r) => ({ customId: r.customId, ok: true as const, message: { said: textOf(r.params) } as never })).reverse());
  const onLost = vi.fn();
  const send = proseBatcher({ submit, collect, maySend: () => true, onLost, log: () => {}, quietMs: 5, ...over });
  return { send, batches, submit, onLost };
};

describe("proseBatcher", () => {
  it("sends what is waiting as one batch, answers each with its own reply, and gathers what they ask next into another", async () => {
    const { send, batches } = rig();
    const one = async (name: string) => {
      const first = await send(params(name)) as unknown as { said: string };
      const second = await send(params(`${name} again`)) as unknown as { said: string };
      return [first.said, second.said];
    };
    expect(await Promise.all([one("a"), one("b"), one("c")])).toEqual([["a", "a again"], ["b", "b again"], ["c", "c again"]]);
    expect(batches.map((b) => b.length)).toEqual([3, 3]);
  });

  it("fails only the request that came back with no message", async () => {
    const { send } = rig({ collect: async () => [{ customId: "c0", ok: true, message: { said: "a" } as never }, { customId: "c1", ok: false, reason: "batch expired", retry: true }] });
    const [a, b, c] = await Promise.allSettled([send(params("a")), send(params("b")), send(params("c"))]);
    expect(a.status).toBe("fulfilled");
    expect(b).toMatchObject({ status: "rejected", reason: { message: "batch expired" } });
    expect(c).toMatchObject({ status: "rejected", reason: { message: "missing from the batch's results" } });
  });

  it("reports a batch whose results never came, since it may be billed, and nothing when it sent none", async () => {
    const lost = rig({ collect: async () => { throw new Error("gone"); } });
    await expect(lost.send(params("a"))).rejects.toThrow("gone");
    expect(lost.onLost).toHaveBeenCalledWith([params("a")]);
    const held = rig({ maySend: () => false });
    await expect(held.send(params("a"))).rejects.toThrow("not sent");
    expect(held.submit).not.toHaveBeenCalled();
    expect(held.onLost).not.toHaveBeenCalled();
  });
});

describe("a batch that never runs", () => {
  const canceled = (r: Sent) => ({ customId: r.customId, ok: false as const, reason: "batch canceled", retry: true });
  const own = async (p: Sent["params"]) => ({ said: `${textOf(p)} alone` }) as never;

  it("has what it did not run sent on its own, and what is asked next with it", async () => {
    const { send, submit } = rig({ direct: own, collect: async () => [{ customId: "c0", ok: true, message: { said: "a" } as never }, canceled({ customId: "c1", params: params("b") })] });
    expect(await Promise.all([send(params("a")), send(params("b"))])).toEqual([{ said: "a" }, { said: "b alone" }]);
    expect(await send(params("c"))).toEqual({ said: "c alone" });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("fails them for the next run when the run may not go on alone", async () => {
    const direct = vi.fn(own);
    const { send, submit } = rig({ direct, mayGoDirect: () => false, collect: async () => [canceled({ customId: "c0", params: params("a") })] });
    await expect(send(params("a"))).rejects.toThrow("batch canceled");
    await expect(send(params("b"))).rejects.toThrow("batch canceled");
    expect(submit).toHaveBeenCalledTimes(2);
    expect(direct).not.toHaveBeenCalled();
  });
});

describe("a batch the API refuses", () => {
  const busy = () => Anthropic.APIError.generate(529, { type: "error", error: { type: "overloaded_error", message: "busy" } }, "busy", new Headers());

  it("is offered again, and bills nothing", async () => {
    const { send, submit, onLost } = rig({ refusedWaitsMs: [1] });
    submit.mockRejectedValueOnce(busy());
    expect(await send(params("a"))).toEqual({ said: "a" });
    expect(submit).toHaveBeenCalledTimes(2);
    submit.mockRejectedValueOnce(busy()).mockRejectedValueOnce(busy());
    await expect(send(params("b"))).rejects.toThrow();
    expect(onLost).not.toHaveBeenCalled();
  });

  it("is not offered again when the request itself is wrong", async () => {
    const { send, submit, onLost } = rig({ refusedWaitsMs: [1] });
    submit.mockRejectedValueOnce(Anthropic.APIError.generate(401, {}, "bad key", new Headers()));
    await expect(send(params("a"))).rejects.toThrow();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(onLost).not.toHaveBeenCalled();
  });
});

describe("calls of its own, once a batch never ran", () => {
  const neverRan = async (): Promise<Got[]> => [{ customId: "c0", ok: false, reason: "batch canceled", retry: true }];

  it("are offered again while the API is busy", async () => {
    const direct = vi.fn(async (p: Sent["params"]) => ({ said: textOf(p) }) as never);
    direct.mockRejectedValueOnce(Anthropic.APIError.generate(529, {}, "busy", new Headers()));
    const { send } = rig({ direct, collect: neverRan, refusedWaitsMs: [1] });
    expect(await send(params("a"))).toEqual({ said: "a" });
    expect(direct).toHaveBeenCalledTimes(2);
  });

  it("are not sent once the run is stopping", async () => {
    let stopping = false;
    const direct = vi.fn();
    const { send } = rig({ direct, maySend: () => !stopping, collect: async () => { stopping = true; return neverRan(); } });
    await expect(send(params("a"))).rejects.toThrow("the run is stopping");
    expect(direct).not.toHaveBeenCalled();
  });

  it("are for a small run whose worst case fits under the cap at the full price", () => {
    const run = { begun: 50, most: 50, spentUsd: 1, worstUsd: 0.1, maxUsd: 6 };
    expect(mayGoDirect(run)).toBe(true);
    expect(mayGoDirect({ ...run, begun: 51, maxUsd: 100 })).toBe(false);
    expect(mayGoDirect({ ...run, spentUsd: 1.1 })).toBe(false);
  });
});

describe("spendGate", () => {
  it("holds a commander that would not fit until one finishes, and stops the run when none is left to wait for", async () => {
    let spent = 0;
    const gate = spendGate({ maxUsd: 1, worstUsd: 0.4, spentUsd: () => spent, stopping: () => false });
    expect(await gate.stop()).toBe(false);
    expect(await gate.stop()).toBe(false);
    let third: boolean | null = null;
    const waiting = gate.stop().then((s) => { third = s; });
    await Promise.resolve();
    expect(third).toBeNull();
    spent = 0.1;
    gate.done();
    await waiting;
    expect(third).toBe(false);
    spent = 0.9;
    gate.done();
    gate.done();
    expect(await gate.stop()).toBe(true);
  });

  it("stops whoever is waiting once the run is stopping", async () => {
    let stopping = false;
    const gate = spendGate({ maxUsd: 1, worstUsd: 1, spentUsd: () => 0, stopping: () => stopping });
    expect(await gate.stop()).toBe(false);
    const waiting = gate.stop();
    stopping = true;
    gate.done();
    expect(await waiting).toBe(true);
  });
});
