import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { maybeCopy } from "../../lib/copy/maybe";
import { newCardsCopy as copy } from "../../lib/copy/new-cards";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { NewCardDeck, NewCardsRead } from "../../lib/new-cards/shape";

const h = vi.hoisted(() => ({ read: vi.fn(), move: vi.fn(), add: vi.fn(), open: vi.fn() }));
vi.mock("../../app/collection/new-cards/actions", () => ({ readNewCards: h.read, moveNewCards: h.move }));
vi.mock("../../lib/swaps/actions", () => ({ addFromFits: h.add }));
vi.mock("../../lib/analytics/posthog", async (orig) => ({ ...(await orig<object>()), captureEngagement: vi.fn(), captureToolEvent: vi.fn() }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: vi.fn() }));
vi.mock("../collection/add-cards-host", () => ({ useAddCards: () => null }));
vi.mock("../cards/card-detail-context", async () => (await import("../../test/card-detail-mock")).withSplitHooks({
  useCardDetail: () => ({ open: h.open }),
  useCardIntent: () => ({}),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/collection/new-cards", useRouter: () => ({}) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a">) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));

const { NewCardsView } = await import("./new-cards-view");
const fits = swapToolsCopy.fits;

const cards = (n: number): NewCardDeck["cards"] => Array.from({ length: n }, (_, i) => ({
  id: `c${i}`, name: `Card ${i}`, image: null, reason: { kind: "plays" }, more: i === 0 ? 1 : 0, parked: false,
}));
const read = (over: Partial<NewCardsRead> = {}): NewCardsRead => ({
  all: 10, fit: 8, decks: [{ id: "d1", name: "Goblins", commanders: ["Krenko, Mob Boss"], cards: cards(8) }], leads: [], rest: [], hasDeck: true, ...over,
});
const mount = (r: NewCardsRead | null = read()) => render(<NewCardsView initial={{ range: "30", read: r }} />);
const box = () => within(document.querySelector<HTMLElement>("[data-deck=d1]")!);
const addTo = (i: number) => box().queryByRole("button", { name: fits.addUsesFreeAria(`Card ${i}`, "Goblins") });
const park = (i: number) => box().queryByRole("button", { name: maybeCopy.sendToDeckAria(`Card ${i}`, "Goblins") });
/** An answer the test releases, to see what is drawn before it. */
const held = () => {
  let answer!: (v: unknown) => void;
  return { promise: new Promise((r) => { answer = r; }), answer: (v: unknown) => act(async () => { answer(v); }) };
};

beforeEach(() => {
  h.read.mockReset();
  h.open.mockReset();
  h.move.mockReset().mockResolvedValue({ ok: true });
  h.add.mockReset().mockResolvedValue({ ok: true });
});

describe("NewCardsView", () => {
  it("shows six of a deck's cards until Show all, with why each fits", () => {
    mount();
    expect(document.querySelectorAll("[data-row]")).toHaveLength(6);
    expect(box().getAllByText(copy.plays("Krenko"))).toHaveLength(6);
    expect(screen.getByText(copy.result(8, 10))).toBeInTheDocument();
    fireEvent.click(box().getByRole("button", { name: copy.showAll(8) }));
    expect(document.querySelectorAll("[data-row]")).toHaveLength(8);
  });

  it("draws an add before the answer, and puts it back with its reason when refused", async () => {
    const wait = held();
    h.add.mockReturnValueOnce(wait.promise);
    mount();
    fireEvent.click(addTo(1)!);
    expect(addTo(1)).toBeNull();
    expect(box().getByText(fits.added)).toBeInTheDocument();
    await wait.answer({ ok: false, message: "refused" });
    expect(addTo(1)).not.toBeNull();
    expect(box().getByRole("alert")).toHaveTextContent("refused");
  });

  it("lights the Maybeboard square before the answer, and puts it back when refused", async () => {
    const wait = held();
    h.move.mockReturnValueOnce(wait.promise);
    mount();
    fireEvent.click(park(1)!);
    expect(park(1)).toBeNull();
    expect(addTo(1)).toBeDisabled();
    await wait.answer({ ok: false, message: maybeCopy.error.full });
    expect(park(1)).not.toBeNull();
    expect(box().getByRole("alert")).toHaveTextContent(maybeCopy.error.full);
  });

  it("sends every card not yet placed, the folded ones too, and Undo takes back only those", async () => {
    mount();
    fireEvent.click(park(0)!);
    fireEvent.click(addTo(1)!);
    fireEvent.click(box().getByRole("button", { name: copy.sendAll(6) }));
    const sent = ["c2", "c3", "c4", "c5", "c6", "c7"];
    expect(h.move).toHaveBeenLastCalledWith("d1", sent, true);
    expect(box().getByText(copy.sentAll)).toBeInTheDocument();
    fireEvent.click(box().getByRole("button", { name: copy.undo }));
    expect(h.move).toHaveBeenLastCalledWith("d1", sent, false);
    expect(park(0)).toBeNull();
    await waitFor(() => expect(box().getByRole("button", { name: copy.sendAll(6) })).toBeInTheDocument());
  });

  it("opens Find a deck from the count of other decks", () => {
    mount();
    fireEvent.click(box().getByRole("button", { name: copy.more(1) }));
    expect(h.open).toHaveBeenCalledWith("c0", undefined, undefined, expect.objectContaining({ view: "fits" }));
  });

  it("offers Try again after a failed read, and draws the cards it brings", async () => {
    h.read.mockResolvedValueOnce(read());
    mount(null);
    fireEvent.click(screen.getByRole("button", { name: copy.failed.retry }));
    expect(h.read).toHaveBeenCalledWith("30");
    expect(await screen.findByText(copy.result(8, 10))).toBeInTheDocument();
  });

  it("says so when nothing is new, and when nothing stands out still lists the cards", () => {
    const { unmount } = mount(read({ all: 0, fit: 0, decks: [] }));
    expect(screen.getByText(copy.none.head)).toBeInTheDocument();
    unmount();
    const rest = [{ id: "r1", name: "Kher Keep", image: null }];
    const { unmount: done } = mount(read({ all: 1, fit: 0, decks: [], rest }));
    expect(screen.getByText(copy.noneStand.body)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kher Keep" })).toBeInTheDocument();
    done();
    mount(read({ all: 1, fit: 0, decks: [], rest, hasDeck: false }));
    expect(screen.getByText(copy.noDeck.body)).toBeInTheDocument();
  });
});
