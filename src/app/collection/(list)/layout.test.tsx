import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

// The head's collection-edit props (editing, the sheet's way into Precons I own, scanning) are always on: the retired
// COLLECTION_EDIT_ENABLED is never read.
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "u1" }));
const m = vi.hoisted(() => ({ cards: 4, seen: null as Date | null, update: null as Date | null, down: false }));
vi.mock("../../../lib/home/summary", () => ({
  getCollectionStats: async () => ({ uniqueCards: m.cards, totalCards: m.cards }),
  getCollectionLastUpdated: async () => null,
}));
vi.mock("../../../lib/collection/held-token-copies", () => ({ getHeldTokenCopies: async () => 7 }));
vi.mock("../../../lib/zone/server", () => ({ resolveZone: async () => null }));
vi.mock("../../../lib/collection/history", () => ({ collectionHasHistory: async () => false }));
vi.mock("../../../components/collection/collection-place-head", () => ({ CollectionPlaceHead: () => null }));
vi.mock("../../../components/collection/collection-content-scope", () => ({ CollectionContentScope: () => null }));
vi.mock("../../../lib/discovery/page-tours", () => ({
  readPageTours: async () => {
    if (m.down) throw new Error("down");
    return { collection: m.seen, collectionUpdate: m.update };
  },
  // The real rule (a spent tour and a null stop mark), so the layout's `updateOwed` is read off the mock's two marks.
  catchUpOwed: (seen: Record<string, Date | null>, stop: string) => seen.collection !== null && seen[stop] === null,
}));
const captured = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: captured }));
vi.mock("../../../components/collection/collection-tour", () => ({ CollectionTour: () => null }));

import CollectionListLayout from "./layout";
import { CollectionPlaceHead } from "../../../components/collection/collection-place-head";
import { CollectionTour } from "../../../components/collection/collection-tour";

const childOf = async (type: unknown) => {
  const el = (await CollectionListLayout({ children: null })) as ReactElement<{ children: ReactElement<Record<string, unknown>>[] }>;
  return el.props.children.find((c) => c.type === type)!;
};
const head = () => childOf(CollectionPlaceHead);

describe("the collection layout: collection editing (S18)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is always on: the retired COLLECTION_EDIT_ENABLED is never read", async () => {
    vi.stubEnv("COLLECTION_EDIT_ENABLED", "");
    const props = (await head()).props;
    expect([props.editEnabled, props.preconPick, props.scan]).toEqual([true, true, true]);
  });
});

describe("the collection layout: Export (collection export)", () => {
  it("hands the head the held token copies beside the card counts", async () => {
    expect((await head()).props.stats).toEqual({ uniqueCards: 4, totalCards: 4, tokens: 7 });
  });
});

describe("the collection layout: the Wishlist tab (Social R2)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is always drawn: the retired SOCIAL_WISHLIST_ENABLED is never read", async () => {
    vi.stubEnv("SOCIAL_WISHLIST_ENABLED", "");
    expect((await head()).props.wishlistEnabled).toBe(true);
  });
});

describe("the collection layout: Collection's tour (walkthroughs plan, PR C)", () => {
  afterEach(() => {
    m.cards = 4;
    m.seen = null;
    m.update = null;
    m.down = false;
    captured.mockClear();
  });

  it("is due with cards in and the tour unspent", async () => {
    expect((await childOf(CollectionTour)).props).toEqual({ due: true, cards: true, updateOwed: false });
  });

  it("is not due once spent, and a retake still has cards to tour; the Update catch-up is owed", async () => {
    m.seen = new Date("2026-11-28T00:00:00Z");
    expect((await childOf(CollectionTour)).props).toEqual({ due: false, cards: true, updateOwed: true });
  });

  it("owes no Update catch-up once its own mark is set", async () => {
    m.seen = new Date("2026-11-28T00:00:00Z");
    m.update = new Date("2026-12-10T00:00:00Z");
    expect((await childOf(CollectionTour)).props).toEqual({ due: false, cards: true, updateOwed: false });
  });

  it("is never due, and takes no retake, on an empty collection", async () => {
    m.cards = 0;
    expect((await childOf(CollectionTour)).props).toEqual({ due: false, cards: false, updateOwed: false });
  });

  it("keeps the tour shut, and still draws the page, when the stamp cannot be read", async () => {
    m.down = true;
    expect((await childOf(CollectionTour)).props).toEqual({ due: false, cards: true, updateOwed: false });
    expect(captured).toHaveBeenCalledTimes(1);
  });
});
