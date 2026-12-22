import { describe, it, expect, vi, beforeEach } from "vitest";

const revalidatePath = vi.fn();
const revalidateUserLists = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock("../cache/user-lists", () => ({ revalidateUserLists: (...args: unknown[]) => revalidateUserLists(...args) }));

import { revalidateClaims } from "./revalidate-claims";

describe("what a claim change invalidates", () => {
  beforeEach(() => { revalidatePath.mockClear(); revalidateUserLists.mockClear(); });

  it("clears the writing deck's own pages, and no page another reader shares", () => {
    revalidateClaims("d1", "u1");
    expect(revalidatePath.mock.calls).toEqual([["/decks/d1"], ["/decks/d1/changes"]]);
  });

  it("clears the reader's own saved lists, which every other surface a claim moves reads", () => {
    revalidateClaims("d1", "u1");
    expect(revalidateUserLists.mock.calls).toEqual([["u1"]]);
  });
});
