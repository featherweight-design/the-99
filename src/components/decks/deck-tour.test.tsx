// The deck page's tour (walkthroughs plan, PR D): when it opens, what it claims, the stops a finished deck drops, and
// the retake from About › Decks. The claim and the retake are the shared `PageTour`'s; collection-tour.test.tsx pins
// the rest of its rules.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import { deckTourCopy, deckTourHref } from "../../lib/copy/deck-tour";
import { tourCopy } from "../../lib/copy/discovery";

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

const { DeckTour } = await import("./deck-tour");
const { TargetsProvider, useTarget } = await import("../discovery/targets-provider");
const { ARRIVE_MS } = await import("../moments/moments-provider");

const DECK = "0b6c2f4e-1111-4222-8333-444455556666";

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

/** The deck page: the next-step box (a draft deck's), Recommended mix, the tab row, and the tour beside them. */
function Deck({ due = true, next = true, mix = true, tabs = true }: { due?: boolean; next?: boolean; mix?: boolean; tabs?: boolean }) {
  return (
    <TargetsProvider>
      {next && <Lit id="tour:deck-next" label={deckTourCopy.steps.next.place} />}
      {mix && <Lit id="tour:deck-mix" label={deckTourCopy.steps.mix.place} />}
      {tabs && (
        <div>
          <Lit id="tour:deck-deck" label={deckTourCopy.steps.deck.place} />
          <Lit id="tour:deck-analysis" label={deckTourCopy.steps.analysis.place} />
          <Lit id="tour:deck-tuning" label={deckTourCopy.steps.tuning.place} />
          <Lit id="tour:deck-games" label={deckTourCopy.steps.games.place} />
        </div>
      )}
      <DeckTour due={due} />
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
const next = () => fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));

beforeEach(() => {
  auth.n += 1;
  nav.query = "";
  mirror.mockClear();
  spend.mockClear();
  spend.mockImplementation(() => Promise.resolve({ claimed: true }));
  takeVisit.mockClear();
  sessionStorage.clear();
  window.history.replaceState(null, "", `/decks/${DECK}`);
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("DeckTour", () => {
  it("opens once the page settles plus ARRIVE_MS, claims the deck tour and takes the visit", async () => {
    render(<Deck />);
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.next.title);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("deck");
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("walks the six stops in page order, the last card ending at its buttons", async () => {
    render(<Deck />);
    await arrive();
    for (const key of ["next", "mix", "deck", "analysis", "tuning"] as const) {
      expect(card()).toHaveAccessibleName(deckTourCopy.steps[key].title);
      next();
    }
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.games.title);
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
  });

  it("drops the next step on a finished deck, and stop 1 has no foot line, only the ✕ (decision 3, discovery r4)", async () => {
    render(<Deck next={false} />);
    await arrive();
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.mix.title);
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
  });

  it("drops a missing mix box too, and opens on the tabs", async () => {
    render(<Deck next={false} mix={false} />);
    await arrive();
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.deck.title);
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
  });

  it("claims nothing until the tab row draws, then opens", async () => {
    const { rerender } = render(<Deck next={false} mix={false} tabs={false} />);
    await arrive();
    expect(spend).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<Deck next={false} mix={false} />);
    // The tab row's registration wakes the unclaimed wait in a microtask; let it re-arm before the clock moves.
    await act(async () => {});
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.deck.title);
  });

  it("stays shut once spent, and claims nothing", async () => {
    render(<Deck due={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });

  it("opens on About › Decks' ask whatever the stamp says, and strips the parameter through mirrorUrl", async () => {
    const asked = new URL(deckTourHref(DECK), "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<Deck due={false} />);
    const url = mirror.mock.calls[0][0] as URL;
    expect(url.pathname).toBe(`/decks/${DECK}`);
    expect(url.searchParams.has("tour")).toBe(false);
    await arrive();
    expect(card()).toHaveAccessibleName(deckTourCopy.steps.next.title);
  });
});
