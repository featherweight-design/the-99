import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { GuidedChoice } from "../../lib/guided/choice";
import { exampleBuild } from "../../lib/guided/example";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { BuildChoice } from "./build-choice";

const copy = guidedBuildCopy;
const guided = (over: Partial<GuidedChoice> = {}): GuidedChoice => ({ state: "ready", have: 15, payments: true, welcomeLeft: 0, v2: true, ...over });
const draw = (g: GuidedChoice) => {
  const onChange = vi.fn();
  render(<BuildChoice commander="Greta" commanderHref={null} picks={[]} value="free" onChange={onChange} guided={g} />);
  return onChange;
};
const link = () => screen.queryByRole("button", { name: copy.choice.guided.example });

describe("See an example on the Guided build row", () => {
  it("opens the example build without picking the row, and closes back", () => {
    const onChange = draw(guided());
    fireEvent.click(link()!);
    const dialog = screen.getByRole("dialog", { name: copy.run.result.example.title(exampleBuild.deckName) });
    expect(within(dialog).getByText(copy.run.result.example.line("$150"))).toBeInTheDocument();
    expect(within(dialog).getByText(copy.run.result.example.wrote)).toBeInTheDocument();
    expect(within(dialog).queryByText(copy.run.wrote)).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: copy.run.result.example.back }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("works while the row is off for want of credits", () => {
    draw(guided({ state: "short", have: 0 }));
    fireEvent.click(link()!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("says why no credits can start a build: the day the weekly ones are back, or credits of two kinds", () => {
    const refillAt = new Date(2027, 1, 4, 12);
    draw(guided({ state: "short", have: 1, payments: false, hold: "wait", weekly: true, refillAt }));
    expect(screen.getByText("You have 1 of 3 credits left. Your free credits refill on Feb 4.")).toBeInTheDocument();
    cleanup();
    draw(guided({ state: "short", have: 3, payments: false, hold: "split", most: 2, weekly: true }));
    expect(screen.getByText("A build uses 3 credits and you have 2.")).toBeInTheDocument();
  });

  it("is on no v1 row, whose build is not a drafted one", () => {
    draw(guided({ v2: false }));
    expect(link()).toBeNull();
  });
});

describe("the example build", () => {
  it("is a finished drafted run of a whole 99, with its dates revived and no player id", () => {
    const { run } = exampleBuild;
    expect([run.kind, run.state]).toEqual(["draft", "done"]);
    expect(run.createdAt).toBeInstanceOf(Date);
    const cards = run.roles!.flatMap((r) => r.cards);
    expect(cards.every((c) => c.price === null || c.price.asOf instanceof Date)).toBe(true);
    // Basics are counted in the facts, not listed, so the spells and the land count make the 99.
    const spells = run.roles!.filter((r) => r.role !== "lands").flatMap((r) => r.cards);
    expect(spells.length + run.facts!.lands.count).toBe(99);
    expect(run.id).toBe("example-thranduil");
    expect(JSON.stringify(exampleBuild)).not.toMatch(/user_/);
  });
});
