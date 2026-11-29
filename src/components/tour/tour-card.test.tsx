import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { tourCopy } from "../../lib/copy/discovery";
import { toursCopy } from "../../lib/copy/tours";
import type { TargetId } from "../../lib/discovery/targets";
import { TargetsProvider, useTarget } from "../discovery/targets-provider";
import { TourCard, useTourRun, type TourStop } from "./tour-card";

vi.mock("../../lib/ui/reveal", () => ({ reveal: vi.fn(), noteAppScroll: vi.fn() }));

const ONE: readonly TourStop[] = [{ key: "pods", target: "tour:collection", kind: "card", place: "below-end" }];
const TWO: readonly TourStop[] = [
  { key: "head", target: "tour:collection", kind: "card", place: "below-end" },
  { key: "list", target: "tour:commanders", kind: "card", place: "below-end" },
];
const PLACE = "Pods";

function Lit({ id }: { id: TargetId }) {
  return <button type="button" ref={useTarget(id)} />;
}

function Run({ stops, catchUp, onEnd, title }: { stops: readonly TourStop[]; catchUp?: boolean; onEnd: () => void; title?: ReactNode }) {
  const run = useTourRun({ stops, desktop: false, dock: 100, onEscape: onEnd });
  return (
    <TourCard run={run} place={PLACE} title={title ?? run.stop.key} body={run.stop.key} lit={null} catchUp={catchUp} onEnd={onEnd} />
  );
}

function mount(props: Parameters<typeof Run>[0]) {
  return render(
    <TargetsProvider>
      <Lit id="tour:collection" />
      <Lit id="tour:commanders" />
      <Run {...props} />
    </TargetsProvider>,
  );
}

const card = () => screen.getByRole("dialog");
const diamonds = () => within(card()).getByRole("img", { name: tourCopy.progressAria(1, 1) });

describe("TourCard lone mode (walkthroughs decision 23)", () => {
  it("draws a one-stop run as the lone card: the place alone, Close to skip, no diamonds, Finish alone", () => {
    const onEnd = vi.fn();
    mount({ stops: ONE, onEnd });
    expect(card()).toHaveAttribute("data-tour-lone");
    expect(within(card()).getByText(PLACE)).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    // One ✕, named as on every card (discovery r4): the lone card has no name of its own for it.
    expect(within(card()).getAllByRole("button", { name: tourCopy.skip })).toHaveLength(1);
    // The diamond row is hidden but keeps its label for a screen reader.
    expect(diamonds()).toHaveClass("sr-only");
    expect(diamonds().children).toHaveLength(0);
    expect(within(card()).queryByRole("button", { name: tourCopy.back })).toBeNull();
    expect(within(card()).queryByRole("button", { name: tourCopy.next })).toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.finish }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("draws a catch-up with the New kicker", () => {
    mount({ stops: ONE, catchUp: true, onEnd: vi.fn() });
    expect(within(card()).getByText(toursCopy.lone.kicker(PLACE))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(diamonds()).toHaveClass("sr-only");
    expect(within(card()).queryByRole("button", { name: tourCopy.next })).toBeNull();
  });

  it("ends the lone card on Close to skip", () => {
    const onEnd = vi.fn();
    mount({ stops: ONE, onEnd });
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("keeps the counted card for a run of more than one stop", () => {
    mount({ stops: TWO, onEnd: vi.fn() });
    expect(card()).not.toHaveAttribute("data-tour-lone");
    expect(within(card()).getByText(tourCopy.kicker(1, 2, PLACE))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    const row = within(card()).getByRole("img", { name: tourCopy.progressAria(1, 2) });
    expect(row).not.toHaveClass("sr-only");
    expect(row.children).toHaveLength(2);
  });
});

describe("TourCard title and announce (walkthroughs decision 9)", () => {
  it("draws the title and the live region from the same element, never a string", () => {
    mount({ stops: TWO, onEnd: vi.fn(), title: <span data-probe-name>{PLACE}</span> });
    const live = () => card().querySelector("[data-tour-announce]")!;
    expect(live().textContent).toBe("");
    expect(within(card()).getByRole("heading").querySelector("[data-probe-name]")).not.toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.next }));
    expect(live().querySelector("[data-probe-name]")).not.toBeNull();
    expect(live().textContent).toBe(`${tourCopy.kicker(2, 2, PLACE)}. ${PLACE}`);
  });
});
