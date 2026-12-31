import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<typeof import("next/navigation")>()), useRouter: () => ({ refresh }) }));
vi.mock("../../../app/decks/precons/price-actions", () => ({ savePreconAlertAction: save }));

import { NamedPricesHost, WishlistPreconAlerts } from "./precon-alert";
import { useNamedPrice } from "./precon-price";
import { AnnouncedSet, EarlyRowList } from "./announced-parts";
import type { AnnouncedMatch } from "../../../lib/precons/arrivals";
import { preconPriceCopy as copy } from "../../../lib/copy/precon-price";
import type { SealedPrice } from "../../../lib/precons/price-view";

const price = (over: Partial<SealedPrice> = {}): SealedPrice => ({ lowCents: 6964, quantity: 50, url: "https://manapool.com/sealed/x", checked: "5h ago", last: null, alertCents: null, ...over });
const DECK = { key: "NAC:sealthedeal", name: "Seal the Deal", eyebrow: "Nauctis · Feb 5, 2027" };
function Probe({ name }: { name: string }) {
  const p = useNamedPrice(name);
  return p ? <button type="button" onClick={p.open} data-alerted={p.alerted}>{p.figure ?? "none"}</button> : <span>as shipped</span>;
}
beforeEach(() => { save.mockReset().mockResolvedValue({ ok: true }); refresh.mockReset(); window.localStorage.clear(); });

describe("a named deck's price", () => {
  const host = (editions: Record<string, SealedPrice>, name = DECK.name) =>
    render(<NamedPricesHost decks={[DECK]} prices={{ [DECK.key]: editions }} pushOn={false}><Probe name={name} /></NamedPricesHost>);

  it("opens the deck's sheet, where the edition picked is the one saved", async () => {
    host({ regular: price(), premium: price({ lowCents: 10700, quantity: 2 }) });
    fireEvent.click(screen.getByRole("button", { name: "$69.64" }));
    expect(screen.getByText(DECK.eyebrow)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: copy.editions.premium }));
    expect(screen.getByLabelText(copy.sheet.field)).toHaveValue("96");
    fireEvent.click(screen.getByRole("button", { name: copy.sheet.save }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ key: DECK.key, edition: "premium", deck: DECK.name, cents: 9600 }));
  });

  it("still opens while the store has none, with no figure and the store's own price in the sheet", () => {
    host({ regular: price({ lowCents: null, quantity: 0, listedCents: 4999, alertCents: 4500 }) });
    const tile = screen.getByRole("button", { name: "none" });
    expect(tile.dataset.alerted).toBe("true");
    fireEvent.click(tile);
    expect(screen.getByText(copy.listed("$49.99"))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Buy/ })).toBeNull();
  });

  it("leaves a deck the store never listed as it was", () => {
    host({ regular: price() }, "Another Deck");
    expect(screen.getByText("as shipped")).toBeInTheDocument();
  });

  it("says a failed save in the sheet", async () => {
    save.mockRejectedValue(new Error("offline"));
    host({ regular: price() });
    fireEvent.click(screen.getByRole("button", { name: "$69.64" }));
    fireEvent.click(screen.getByRole("button", { name: copy.sheet.save }));
    expect((await screen.findByRole("alert")).textContent).toBe(copy.sheet.refused);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("the Announced group's named decks", () => {
  const match: AnnouncedMatch = {
    set: { code: "nac", name: "Nauctis Commander", releasesOn: "2027-02-05", cardCount: 4, parentName: null, arrivedAt: null, seen: true },
    commanders: [], matched: 0, revealed: 0, named: { slots: [{ kind: "name", name: DECK.name }], decks: 1 },
  };
  const draws = {
    tile: <AnnouncedSet match={match} today="2026-12-31" isNew={false} listed={null} />,
    row: <EarlyRowList match={match} />,
  };
  const draw = (how: keyof typeof draws, editions: Record<string, SealedPrice> | null, decks = [DECK]) =>
    render(<NamedPricesHost decks={decks} prices={editions ? { [DECK.key]: editions } : {}} pushOn={false}>{draws[how]}</NamedPricesHost>);

  it.each(["tile", "row"] as const)("opens the deck's sheet from its %s, which says its price", (how) => {
    const { container } = draw(how, { regular: price({ alertCents: 6000 }) });
    const deck = container.querySelector(`[data-testid="named-deck-${how}"]`)!;
    expect(deck.textContent).toContain("$69.64");
    expect(deck.querySelector("svg")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.tileAria(DECK.name, "$69.64", "Mana Pool") }));
    expect(screen.getByLabelText(copy.sheet.field)).toHaveValue("60");
  });

  it.each(["tile", "row"] as const)("never says none for sale on a %s whose other edition is", (how) => {
    draw(how, { premium: price({ lowCents: 10700 }) });
    fireEvent.click(screen.getByRole("button", { name: copy.tileOtherAria(DECK.name) }));
    // One edition and so no switch: the eyebrow says which.
    expect(screen.getByText(`${DECK.eyebrow} · ${copy.editions.premium}`)).toBeInTheDocument();
  });

  it("draws a deck as shipped with no price, or with a name another set's deck has too", () => {
    const { unmount } = draw("tile", null);
    expect(screen.queryByRole("button", { name: /Seal the Deal/ })).toBeNull();
    unmount();
    draw("tile", { regular: price() }, [DECK, { ...DECK, key: "OTH:sealthedeal" }]);
    expect(screen.queryByRole("button", { name: /Seal the Deal/ })).toBeNull();
  });
});

describe("Wishlist's box of alerts", () => {
  const row = { key: "MSC:doomprevails", edition: "collector" as const, deck: "Doom Prevails", image: null, colorIdentity: null, price: price({ alertCents: 6000 }) };

  it("opens a row's alert and removes it, for its own edition", async () => {
    render(<WishlistPreconAlerts rows={[row]} pushOn />);
    fireEvent.click(screen.getByRole("button", { name: /Doom Prevails/ }));
    expect(screen.getByLabelText(copy.sheet.field)).toHaveValue("60");
    expect(screen.getByText(copy.sheet.where.push)).toBeInTheDocument();
    expect(screen.getByText(`${copy.sheet.eyebrow} · ${copy.editions.collector}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: copy.sheet.remove }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({ key: row.key, edition: "collector", deck: "Doom Prevails", cents: null });
  });

  it("folds as the deck boxes do", () => {
    render(<WishlistPreconAlerts rows={[row]} pushOn={false} />);
    fireEvent.click(screen.getByTestId("wishlist-box-fold"));
    expect(screen.queryByText("Doom Prevails")).toBeNull();
  });
});
