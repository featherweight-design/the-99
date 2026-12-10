// Collection's tour (walkthroughs plan, PR C): when it opens, what it claims, and the retake from About › Collection.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import { collectionTourCopy } from "../../lib/copy/collection-tour";
import { tourCopy } from "../../lib/copy/discovery";
import { toursCopy } from "../../lib/copy/tours";
import { COLLECTION_TOUR_HREF } from "../../lib/copy/collection-tour";

const nav = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(nav.query) }));
const mirror = vi.hoisted(() => vi.fn());
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: mirror }));
const spend = vi.hoisted(() => vi.fn((_tour: string): Promise<{ claimed: boolean }> => Promise.resolve({ claimed: true })));
vi.mock("../../app/page-tour-actions", () => ({ spendPageTourAction: (tour: string) => spend(tour) }));
// A fresh account per test: the tour keeps a spend in module memory for the tab's life, beside sessionStorage.
const auth = vi.hoisted(() => ({ n: 0 }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: `user_${auth.n}` }) }));
vi.mock("../../lib/ui/reveal", () => ({ reveal: vi.fn(), noteAppScroll: vi.fn() }));
const takeVisit = vi.hoisted(() => vi.fn());
vi.mock("../../lib/moments/visit", async (orig) => ({ ...(await orig<object>()), takeVisit: () => takeVisit() }));

const { CollectionTour } = await import("./collection-tour");
const { TargetsProvider, useTarget } = await import("../discovery/targets-provider");
const { ARRIVE_MS } = await import("../moments/moments-provider");

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

/** The Collection list layout: the place strip (or not) and the tour beside it. */
function Collection({
  due = true,
  cards = true,
  strip = true,
  updateOwed = false,
}: {
  due?: boolean;
  cards?: boolean;
  strip?: boolean;
  updateOwed?: boolean;
}) {
  return (
    <TargetsProvider>
      {strip && (
        <div>
          <Lit id="tour:collection-cards" label="Cards" />
          <Lit id="tour:collection-sets" label="Sets" />
          <Lit id="tour:collection-proxies" label="Proxies" />
          <Lit id="tour:collection-history" label="History" />
          <Lit id="tour:collection-wishlist" label="Wishlist" />
          <Lit id="tour:collection-add" label="Add" />
          <Lit id="tour:collection-update" label="Update" />
        </div>
      )}
      <CollectionTour due={due} cards={cards} updateOwed={updateOwed} />
    </TargetsProvider>
  );
}

// The wait, then the claim's answer: a claim that lands re-arms the wait at zero, and one more tick opens it.
const arrive = async () => {
  await act(async () => {
    vi.advanceTimersByTime(ARRIVE_MS + 10);
  });
  await act(async () => {
    vi.advanceTimersByTime(1);
  });
};
const card = () => screen.getByRole("dialog");

beforeEach(() => {
  auth.n += 1;
  nav.query = "";
  mirror.mockClear();
  spend.mockClear();
  spend.mockImplementation(() => Promise.resolve({ claimed: true }));
  takeVisit.mockClear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/collection");
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("CollectionTour", () => {
  it("opens once the page settles plus ARRIVE_MS, claims the collection tour and takes the visit", async () => {
    render(<Collection />);
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.cards.title);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("collection");
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("stays shut when another tab's claim stamped it first", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    render(<Collection />);
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens anyway when the claim fails outright (decision 18)", async () => {
    spend.mockImplementation(() => Promise.reject(new Error("offline")));
    render(<Collection />);
    await arrive();
    expect(card()).toBeInTheDocument();
  });

  it("claims nothing while no stop is drawn, and opens once the strip draws", async () => {
    const { rerender } = render(<Collection strip={false} />);
    await arrive();
    expect(spend).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<Collection />);
    // The strip's registration wakes the unclaimed wait in a microtask; let it re-arm before the clock moves.
    await act(async () => {});
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(card()).toBeInTheDocument();
  });

  it("walks the seven stops in strip order, Update last, and its full run stamps the Update catch-up", async () => {
    render(<Collection />);
    await arrive();
    for (const key of ["cards", "sets", "proxies", "history", "wishlist", "add"] as const) {
      expect(card()).toHaveAccessibleName(collectionTourCopy.steps[key].title);
      fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));
    }
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.update.title);
    expect(within(card()).getByText(tourCopy.kicker(7, 7, collectionTourCopy.steps.update.place))).toBeInTheDocument();
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
  });

  it("numbers Add cards 6 of 7", async () => {
    render(<Collection />);
    await arrive();
    for (const key of ["cards", "sets", "proxies", "history", "wishlist"] as const) {
      expect(card()).toHaveAccessibleName(collectionTourCopy.steps[key].title);
      fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));
    }
    expect(within(card()).getByText(tourCopy.kicker(6, 7, collectionTourCopy.steps.add.place))).toBeInTheDocument();
  });

  it("draws no foot line when only one stop is drawn: the lone card's ✕ is named Close to skip", async () => {
    render(
      <TargetsProvider>
        <Lit id="tour:collection-cards" label="Cards" />
        <CollectionTour due cards updateOwed={false} />
      </TargetsProvider>,
    );
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.cards.title);
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
  });

  it("names the lit control once in the card's description, wrapped by TourCard alone", async () => {
    render(<Collection />);
    await arrive();
    const description = within(card()).getByText(/^Pointing at /).textContent;
    expect(description).toBe(tourCopy.litAria(collectionTourCopy.lit.cards));
  });

  it("never claims twice in one tab when storage is blocked", async () => {
    const blocked = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      const first = render(<Collection />);
      await arrive();
      expect(card()).toBeInTheDocument();
      first.unmount();
      render(<Collection />);
      await arrive();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(spend).toHaveBeenCalledTimes(1);
    } finally {
      blocked.mockRestore();
    }
  });

  it("never runs twice in one tab (decision 14)", async () => {
    const first = render(<Collection />);
    await arrive();
    expect(card()).toBeInTheDocument();
    first.unmount();
    render(<Collection />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it("draws nothing without cards, and strips an ask on an empty collection (decision 7)", async () => {
    nav.query = "tour=1";
    window.history.replaceState(null, "", "/collection?tour=1");
    render(<Collection cards={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
    expect(mirror).toHaveBeenCalledTimes(1);
  });

  it("opens on ?tour=1 whatever the stamp says, and strips the parameter through mirrorUrl", async () => {
    nav.query = "tour=1";
    window.history.replaceState(null, "", "/collection?tour=1&x=2");
    render(<Collection due={false} />);
    const url = mirror.mock.calls[0][0] as URL;
    expect(url.pathname).toBe("/collection");
    expect(url.searchParams.has("tour")).toBe(false);
    expect(url.searchParams.get("x")).toBe("2");
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.cards.title);
  });

  it("starts a fresh run on a second ask, after the first was stripped", async () => {
    nav.query = "tour=1";
    window.history.replaceState(null, "", "/collection?tour=1");
    render(<Collection due={false} />);
    await arrive();
    expect(card()).toBeInTheDocument();
    fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.sets.title);
    // The strip lands, then a second ask from About: URL moves on a layout that stays mounted.
    act(() => window.history.replaceState(null, "", "/collection"));
    act(() => window.history.pushState(null, "", "/collection?tour=1"));
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.cards.title);
    expect(mirror).toHaveBeenCalledTimes(2);
  });
});

describe("the Update collection catch-up (update home T2)", () => {
  it("plays Update alone on the lone card once owed and claims its own mark", async () => {
    render(<Collection due={false} updateOwed />);
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.update.title);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("collectionUpdate");
    expect(within(card()).getByText(toursCopy.lone.kicker(collectionTourCopy.steps.update.place))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
  });

  it("stays shut when another tab already took it", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    render(<Collection due={false} updateOwed />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("collectionUpdate");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gives way to a retake from About: the tour plays Update and stamps it, and the catch-up never claims", async () => {
    const asked = new URL(COLLECTION_TOUR_HREF, "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<Collection due={false} updateOwed />);
    await arrive();
    expect(card()).toHaveAccessibleName(collectionTourCopy.steps.cards.title);
    expect(spend).not.toHaveBeenCalledWith("collectionUpdate");
  });
});
