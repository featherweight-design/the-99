import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/swaps/actions", () => ({ setShoppingLimitAction: vi.fn() }));
vi.mock("../../app/collection/edit-actions", () => ({ loadPrintingChoices: vi.fn(async () => []) }));
vi.mock("../../app/decks/mark-bought-actions", () => ({ markBought: vi.fn() }));

import { gotItCopy } from "../../lib/copy/i-got-it";
import { comboAwarenessCopy } from "../../lib/copy/combo-awareness";
import { proxyCopy } from "../../lib/copy/proxies";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import { SwapToolsProvider } from "../../lib/swaps/context";
import { GotItProvider } from "./got-it";
import { ShoppingKey } from "./shopping-key";
import { StandInLimit } from "./stand-in-limit";
import { OVER_LIMIT_RING } from "./buy-tag";

const DECK = "00000000-0000-4000-8000-000000000001";
const head = (count = 9) => (
  <>
    <StandInLimit shoppingCount={count} overCount={2} />
    <ShoppingKey shoppingCount={count} />
  </>
);
const withTools = (ui: React.ReactNode) => (
  <SwapToolsProvider deckId={DECK} deckName="Test deck" storedLimitCents={null}>{ui}</SwapToolsProvider>
);

afterEach(cleanup);

describe("the Shopping head's key", () => {
  it("with I got it off draws the stand-in and over items and leaves the buy item to the mark key", () => {
    render(withTools(head()));
    const key = screen.getByTestId("shopping-key");
    expect(within(key).getByText(gotItCopy.row.keySwap)).toBeInTheDocument();
    expect(within(key).getByTestId("shopping-key-over")).toBeInTheDocument();
    expect(within(key).queryByText(gotItCopy.row.keyBuy)).toBeNull();
  });

  it("draws every item in order with I got it and the swap tools on: stand-ins, buy, over", () => {
    render(withTools(<GotItProvider deckId={DECK}>{head()}</GotItProvider>));
    const group = within(screen.getByTestId("shopping-key")).getByRole("group");
    const words = Array.from(group.children).map((c) => c.textContent);
    expect(words).toEqual([
      expect.stringContaining(gotItCopy.row.keySwap),
      expect.stringContaining(gotItCopy.row.keyBuy),
      expect.stringContaining(swapToolsCopy.row.over("$10")),
    ]);
  });

  it("is the mark key's grid: three columns on the phone, one wrapping row from md", () => {
    render(<GotItProvider deckId={DECK}>{head()}</GotItProvider>);
    const group = within(screen.getByTestId("shopping-key")).getByRole("group", { name: gotItCopy.row.keyRegionAria });
    expect(group.className).toContain("grid-cols-3");
    expect(group.className).toContain("md:flex");
    expect(group.className).not.toContain("lg:flex");
  });

  it("draws the buy item alone with the swap tools off", () => {
    render(<GotItProvider deckId={DECK}>{head()}</GotItProvider>);
    expect(screen.getByText(gotItCopy.row.keyBuy)).toBeInTheDocument();
    expect(screen.queryByText(gotItCopy.row.keySwap)).toBeNull();
  });

  it("draws nothing on an empty Shopping list", () => {
    render(<GotItProvider deckId={DECK}>{head(0)}</GotItProvider>);
    expect(screen.queryByTestId("shopping-key")).toBeNull();
  });
});

describe("the key's `over $N` item (Shopping row option B)", () => {
  const on = (ui: React.ReactNode) => withTools(ui);

  it("draws an outlined plate and `over $10` after the buy item, at every width", () => {
    render(on(<GotItProvider deckId={DECK}>{head()}</GotItProvider>));
    const item = screen.getByTestId("shopping-key-over");
    expect(item).toHaveTextContent(swapToolsCopy.row.over("$10"));
    expect(item.className).not.toContain("hidden");
    expect((item.firstElementChild?.firstElementChild as HTMLElement).style.boxShadow).toBe(OVER_LIMIT_RING);
    // After the buy item, in the key's own grid.
    const group = within(screen.getByTestId("shopping-key")).getByRole("group");
    expect(Array.from(group.children).at(-1)).toBe(item);
  });

  it("is absent with the swap tools off", () => {
    render(<GotItProvider deckId={DECK}>{head()}</GotItProvider>);
    expect(screen.queryByTestId("shopping-key-over")).toBeNull();
  });
});

describe("one key under Shopping (shopping key one key, K1, K4)", () => {
  const combo = { id: "combo", sample: <span>∞</span>, word: comboAwarenessCopy.keyWord };

  it("draws the rows' marks after its own items, in its one grid", () => {
    render(withTools(<GotItProvider deckId={DECK}><ShoppingKey shoppingCount={9} rowMarks={[combo]}><p>second key</p></ShoppingKey></GotItProvider>));
    const groups = screen.getAllByRole("group");
    expect(groups).toHaveLength(1);
    const words = Array.from(groups[0].children).map((c) => c.textContent);
    expect(words).toEqual([
      expect.stringContaining(gotItCopy.row.keySwap),
      expect.stringContaining(gotItCopy.row.keyBuy),
      expect.stringContaining(swapToolsCopy.row.over("$10")),
      expect.stringContaining(comboAwarenessCopy.keyWord),
    ]);
    // The fallback is the decklist's own key line: never drawn beside the one key.
    expect(screen.queryByText("second key")).toBeNull();
  });

  it("puts the mark key's plain buy plate before `over $N` with I got it off", () => {
    const buy = { id: "buy", sample: <span>buy</span>, word: proxyCopy.key.buy };
    render(withTools(<ShoppingKey shoppingCount={9} rowMarks={[buy, combo]} />));
    const words = Array.from(screen.getByRole("group").children).map((c) => c.textContent);
    expect(words).toEqual([
      expect.stringContaining(gotItCopy.row.keySwap),
      expect.stringContaining(proxyCopy.key.buy),
      expect.stringContaining(swapToolsCopy.row.over("$10")),
      expect.stringContaining(comboAwarenessCopy.keyWord),
    ]);
  });

  it("draws its children instead while it draws nothing", () => {
    render(<ShoppingKey shoppingCount={9} rowMarks={[combo]}><p>second key</p></ShoppingKey>);
    expect(screen.queryByTestId("shopping-key")).toBeNull();
    expect(screen.getByText("second key")).toBeInTheDocument();
    expect(screen.queryByText(comboAwarenessCopy.keyWord)).toBeNull();
  });
});
