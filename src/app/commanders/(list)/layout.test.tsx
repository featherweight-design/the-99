import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";

const env = vi.hoisted(() => ({ value: {} as unknown as NodeJS.ProcessEnv }));
const m = vi.hoisted(() => ({ cards: 4, seen: null as Date | null, down: false }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => env.value }));
vi.mock("../../../lib/commanders/counts", () => ({ loadPlaceCounts: async () => ({ owned: 1, discover: 2, hidden: 3 }) }));
vi.mock("../../../lib/home/summary", () => ({
  getCollectionStats: async () => ({ uniqueCards: m.cards, totalCards: m.cards }),
}));
vi.mock("../../../lib/discovery/page-tours", () => ({
  readPageTours: async () => {
    if (m.down) throw new Error("down");
    return { commanders: m.seen };
  },
}));
const captured = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: captured }));
vi.mock("../../../components/commanders/commanders-tour", () => ({ CommandersTour: () => null }));

const { default: Layout } = await import("./layout");
const { CommandersTour } = await import("../../../components/commanders/commanders-tour");

/** Every prop a server layout hands a client component must cross the wire: a function does not. */
function propsOf(node: unknown, found: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) node.forEach((n) => propsOf(n, found));
  else if (isValidElement(node)) {
    const el = node as ReactElement<Record<string, unknown>>;
    found.push(el.props);
    propsOf(el.props.children, found);
  }
  return found;
}

const tour = async () => {
  const el = (await Layout({ children: <p>page</p> })) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>;
  return el.props.children.find((c) => c.type === CommandersTour)!;
};

describe("the Commanders place layout", () => {
  beforeEach(() => {
    m.cards = 4;
    m.seen = null;
    m.down = false;
    captured.mockClear();
  });

  it("hands its client components nothing a server cannot serialise", async () => {
    env.value = {} as unknown as NodeJS.ProcessEnv;
    const tree = await Layout({ children: <p>page</p> });
    const all = propsOf(tree);
    expect(all.some((p) => "counts" in p)).toBe(true);
    for (const props of all) {
      for (const [key, value] of Object.entries(props)) expect(typeof value, key).not.toBe("function");
    }
  });

  // Commanders' tour (discovery r4): once per account, the first open of any tab with cards in.
  it("is due with cards in and the tour unspent", async () => {
    expect((await tour()).props).toEqual({ due: true, cards: true });
  });

  it("is not due once spent, and a retake still has cards to tour", async () => {
    m.seen = new Date("2026-11-29T00:00:00Z");
    expect((await tour()).props).toEqual({ due: false, cards: true });
  });

  it("is never due, and takes no retake, with no collection", async () => {
    m.cards = 0;
    expect((await tour()).props).toEqual({ due: false, cards: false });
  });

  it("keeps the tour shut, and still draws the page, when the stamp cannot be read", async () => {
    m.down = true;
    expect((await tour()).props).toEqual({ due: false, cards: true });
    expect(captured).toHaveBeenCalledTimes(1);
  });
});
