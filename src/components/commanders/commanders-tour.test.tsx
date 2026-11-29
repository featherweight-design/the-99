// Commanders' tour (discovery r4): when it opens, what it claims, its two stops and the retake from About › Commanders.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import { commandersTourCopy } from "../../lib/copy/commanders-tour";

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

const { CommandersTour, COMMANDERS_TOUR_STOPS } = await import("./commanders-tour");
const { TargetsProvider, useTarget } = await import("../discovery/targets-provider");
const { ARRIVE_MS } = await import("../moments/moments-provider");

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

/** The Commanders list layout: the place strip (or not) and the tour beside it. */
function Commanders({ due = true, cards = true, strip = true }: { due?: boolean; cards?: boolean; strip?: boolean }) {
  return (
    <TargetsProvider>
      {strip && (
        <div>
          <Lit id="tour:commanders-discover" label={commandersTourCopy.steps.discover.place} />
          <Lit id="tour:commanders-choose" label={commandersTourCopy.steps.choose.place} />
        </div>
      )}
      <CommandersTour due={due} cards={cards} />
    </TargetsProvider>
  );
}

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
  window.history.replaceState(null, "", "/commanders");
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("CommandersTour", () => {
  it("lights the strip's Discover and Help me choose tabs, in that order, each under its tab", () => {
    expect(COMMANDERS_TOUR_STOPS.map((s) => [s.key, s.target, s.kind, s.place])).toEqual([
      ["discover", "tour:commanders-discover", "slot", "under"],
      ["choose", "tour:commanders-choose", "slot", "under"],
    ]);
  });

  it("opens once the page settles plus ARRIVE_MS, claims the commanders tour and takes the visit", async () => {
    render(<Commanders />);
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(commandersTourCopy.steps.discover.title);
    expect(within(card()).getByText(commandersTourCopy.steps.discover.body)).toBeInTheDocument();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("commanders");
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("walks Discover then Help me choose, and finishes there", async () => {
    render(<Commanders />);
    await arrive();
    fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));
    expect(card()).toHaveAccessibleName(commandersTourCopy.steps.choose.title);
    expect(within(card()).getByText(commandersTourCopy.steps.choose.body)).toBeInTheDocument();
    expect(within(card()).queryByRole("button", { name: /^Next$/ })).toBeNull();
  });

  it("stays shut when another tab's claim stamped it first", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    render(<Commanders />);
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("claims nothing while no stop is drawn, and opens once the strip draws", async () => {
    const { rerender } = render(<Commanders strip={false} />);
    await arrive();
    expect(spend).not.toHaveBeenCalled();
    rerender(<Commanders />);
    await act(async () => {});
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    expect(card()).toBeInTheDocument();
  });

  it("draws nothing with no collection, and strips an ask", async () => {
    nav.query = "tour=1";
    window.history.replaceState(null, "", "/commanders/discover?tour=1");
    render(<Commanders cards={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
    expect(mirror).toHaveBeenCalledTimes(1);
  });

  it("opens on ?tour=1 whatever the stamp says, and strips the parameter through mirrorUrl", async () => {
    nav.query = "tour=1";
    window.history.replaceState(null, "", "/commanders/discover?tour=1");
    render(<Commanders due={false} />);
    const url = mirror.mock.calls[0][0] as URL;
    expect(url.pathname).toBe("/commanders/discover");
    expect(url.searchParams.has("tour")).toBe(false);
    await arrive();
    expect(card()).toHaveAccessibleName(commandersTourCopy.steps.discover.title);
  });
});
