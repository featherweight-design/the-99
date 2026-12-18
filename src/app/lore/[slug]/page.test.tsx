import { beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ value: { LORE_ENABLED: "true" } as Record<string, string> }));
const hit = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../../../lib/public/lore", () => ({ loadLorePiece: load }));
vi.mock("../../../lib/flags/snapshot", () => ({ resolveFlags: vi.fn(async () => env.value as unknown as NodeJS.ProcessEnv) }));
vi.mock("../../../lib/rate/anon", () => ({ observeAnonymousHit: hit }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("../../../components/lore/lore-piece", () => ({ LorePieceView: () => null }));
vi.mock("../../../components/lore/lore-yours", () => ({ LoreOwned: () => null, LoreArtistCount: () => null }));

import LorePieceRoute, { generateMetadata } from "./page";
import { loreCopy } from "../../../lib/copy/lore";

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const piece = { title: "Rootha is still chasing the moment", hook: "The Prismari sorcerer is back.", card: { art: "https://cards.scryfall.io/art.jpg" } };

beforeEach(() => {
  load.mockReset();
  hit.mockClear();
  env.value = { LORE_ENABLED: "true" };
});

describe("the Card of the week piece route", () => {
  it("answers 404, never a sign-in redirect, while the switch is off, and reads nothing", async () => {
    env.value = {};
    await expect(LorePieceRoute(params("rootha"))).rejects.toThrow("NOT_FOUND");
    expect(load).not.toHaveBeenCalled();
    expect(await generateMetadata(params("rootha"))).toEqual({});
  });

  it("answers 404 for a piece that is not out (a draft, before its Monday, or unknown)", async () => {
    load.mockResolvedValue(null);
    await expect(LorePieceRoute(params("not-yet"))).rejects.toThrow("NOT_FOUND");
    expect(hit).not.toHaveBeenCalled();
  });

  it("draws an out piece and counts the read", async () => {
    load.mockResolvedValue(piece);
    await LorePieceRoute(params("rootha"));
    expect(load).toHaveBeenCalledWith("rootha", expect.any(Date));
    expect(hit).toHaveBeenCalledTimes(1);
  });

  it("hands the reader's own lines to the page as islands for the piece's printing, none without one", async () => {
    load.mockResolvedValue({ ...piece, card: { ...piece.card, scryfallId: "p-1" } });
    const el = (await LorePieceRoute(params("rootha"))) as { props: { owned?: { props: { printing: string } }; yours?: { props: { printing: string } } } };
    expect(el.props.owned?.props.printing).toBe("p-1");
    expect(el.props.yours?.props.printing).toBe("p-1");
    load.mockResolvedValue({ ...piece, card: null });
    const none = (await LorePieceRoute(params("rootha"))) as { props: { owned?: unknown } };
    expect(none.props.owned).toBeUndefined();
  });

  it("titles the link preview from the piece, with its art", async () => {
    load.mockResolvedValue(piece);
    const meta = await generateMetadata(params("rootha-meta"));
    expect(meta.title).toBe(loreCopy.pageTitle(piece.title));
    expect(meta.alternates?.canonical).toBe("/lore/rootha-meta");
    expect(meta.openGraph?.images).toEqual([{ url: piece.card.art }]);
  });
});
