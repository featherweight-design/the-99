import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { collectionEditCopy } from "../../../lib/copy/collection-edit";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "u1" }));
// The reader's resolved switches: the environment, so `vi.stubEnv` still sets them.
vi.mock("../../../lib/flags/request", async () => {
  const { ENV_VIEW } = await import("@/test/env-view");
  return { requestFlags: async () => ENV_VIEW };
});
// `rows` is what the loader returns: the page tests the loaded rows, so a collection of tokens alone still draws the browser.
const h = vi.hoisted(() => ({ rows: [] as { kind?: string }[], receiptReads: [] as unknown[], receiptFails: false }));
vi.mock("../../../lib/precons/pick-receipt-read", () => ({
  readPickReceipt: async (_u: string, claim: unknown) => {
    h.receiptReads.push(claim);
    if (h.receiptFails) throw new Error("ledger down");
    return { entryIds: ["e1"], names: ["Abzan Armor"], copies: 100, tokens: 10 };
  },
}));
vi.mock("../../../components/home/precon-pick-receipt", () => ({
  PreconPickReceipt: ({ receipt }: { receipt: { names: string[] } }) => <div role="status">receipt: {receipt.names.join(", ")}</div>,
}));
vi.mock("../../../lib/collection/browse-read", async (orig) => ({
  ...(await orig<typeof import("../../../lib/collection/browse-read")>()),
  loadOwnedSetMeta: async () => [],
}));
vi.mock("../../../lib/collection/payload", () => ({ loadCollectionList: async () => ({ cards: h.rows, pricesFailed: false, comboPairCount: 0 }) }));
vi.mock("../../../lib/stores/preference", () => ({ readerStoreForPage: async () => "manapool" }));
vi.mock("../../../lib/decks/availability-query", () => ({ loadAvailability: async () => null }));
vi.mock("../../../components/collection/add-cards-sheet", () => ({ AddCardsSheet: () => null }));
vi.mock("../../../components/collection/collection-client", () => ({ CollectionClient: ({ setIcons, rarities }: { setIcons: unknown; rarities: unknown }) => (
  <div data-testid="browser" data-steady={JSON.stringify({ setIcons, rarities })} />
) }));
const steady = vi.hoisted(() => ({ icons: vi.fn(async () => ({ EXP: "exp.svg" })), rarities: vi.fn(async () => ({ "o1|EXP": "mythic" })) }));
vi.mock("../../../lib/collection/set-icons", () => ({ loadSetIcons: steady.icons }));
vi.mock("../../../lib/collection/printed-rarity", () => ({ loadPrintedRarities: steady.rarities }));

const { default: CollectionPage } = await import("./page");

async function renderEmpty() {
  render(await CollectionPage({ searchParams: Promise.resolve({}) }));
}

describe("/collection, empty collection", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("one Upload tile, the ways group, and the body that names it (S13)", async () => {
    await renderEmpty();
    expect(screen.getAllByRole("link", { name: /Upload a file/ })).toHaveLength(1);
    const group = screen.getByRole("group", { name: collectionEditCopy.ways.kicker });
    expect(Array.from(group.querySelectorAll("a")).map((a) => a.getAttribute("href"))).toEqual([
      "/decks/precons?pick=own&from=collection",
      "/decks/import",
    ]);
    expect(screen.getByText(collectionEditCopy.ways.emptyBody)).toBeTruthy();
  });
});

// S19: a pick opened from Collection lands here with Home's receipt strip under the tabs, above the collection.
describe("/collection, a collection of tokens alone", () => {
  afterEach(() => { h.rows = []; });

  it("draws the browser, not the empty page: Export has a file to make", async () => {
    h.rows = [{ kind: "token" }];
    render(await CollectionPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByTestId("browser")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Upload a file/ })).toBeNull();
  });
});

// The same facts on every sort (`same-info-flag.ts`): the two reads run, and reach the browser, only with the switch on.
describe("/collection, the steady cards' switch", () => {
  const drawn = async () => {
    h.rows = [{ kind: "token" }];
    render(await CollectionPage({ searchParams: Promise.resolve({}) }));
    return JSON.parse(screen.getByTestId("browser").dataset.steady!);
  };
  afterEach(() => { vi.unstubAllEnvs(); h.rows = []; steady.icons.mockClear(); steady.rarities.mockClear(); });

  it("reads nothing and hands nothing on while off", async () => {
    expect(await drawn()).toEqual({ setIcons: null, rarities: null });
    expect(steady.icons).not.toHaveBeenCalled();
    expect(steady.rarities).not.toHaveBeenCalled();
  });

  it("hands on the symbols and the printings' rarities while on", async () => {
    vi.stubEnv("COLLECTION_SAME_INFO_ENABLED", "true");
    expect(await drawn()).toEqual({ setIcons: { EXP: "exp.svg" }, rarities: { "o1|EXP": "mythic" } });
  });
});

describe("/collection, after a precon pick", () => {
  const visit = async (query: Record<string, string>) => render(await CollectionPage({ searchParams: Promise.resolve(query) }));
  afterEach(() => { vi.unstubAllEnvs(); h.rows = []; h.receiptReads = []; h.receiptFails = false; });

  it("draws the receipt the address claims, first, above the collection", async () => {
    h.rows = [{}];
    const { container } = await visit({ precons: "e1" });
    expect(h.receiptReads).toEqual(["e1"]);
    const strip = screen.getByRole("status");
    expect(strip).toHaveTextContent("receipt: Abzan Armor");
    expect(container.querySelector("section")!.firstElementChild).toBe(strip);
    expect(strip.compareDocumentPosition(screen.getByTestId("browser")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("reads nothing and draws nothing without a claim", async () => {
    h.rows = [{}];
    await visit({});
    expect(h.receiptReads).toEqual([]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("draws the collection without a strip when the receipt cannot be read", async () => {
    h.rows = [{}];
    h.receiptFails = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    await visit({ precons: "e1" });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("browser")).toBeTruthy();
  });
});
