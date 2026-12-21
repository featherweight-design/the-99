import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GuidedIntro } from "./guided-intro";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";

const copy = guidedBuildCopy.intro;
const ART = "https://cards.scryfall.io/art_crop/front/y.jpg";

describe("GuidedIntro (addendum-guided-wait H1 to H4, A1, A2)", () => {
  it("draws open with the three steps, what you get, the cost, and the commander's whole art beside the title", () => {
    const { container } = render(<GuidedIntro initiallyOpen commanderName="Yuriko" art={ART} onHide={() => {}} />);
    expect(screen.getByRole("heading", { name: copy.title })).toBeTruthy();
    for (const s of copy.steps("Yuriko")) expect(screen.getByText(s.title)).toBeTruthy();
    expect(screen.getByText(copy.cost)).toBeTruthy();
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe(ART);
    expect(img?.closest("[aria-hidden]")).toBeTruthy();
  });

  it("draws without art when the read had none", () => {
    const { container } = render(<GuidedIntro initiallyOpen commanderName="Yuriko" art={null} onHide={() => {}} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("heading", { name: copy.title })).toBeTruthy();
  });

  it("Hide folds it and writes the mark; the folded line reopens it for this visit only", () => {
    const onHide = vi.fn();
    render(<GuidedIntro initiallyOpen commanderName="Yuriko" art={ART} onHide={onHide} />);
    fireEvent.click(screen.getByRole("button", { name: copy.hide }));
    expect(onHide).toHaveBeenCalledTimes(1);
    const folded = screen.getByRole("button", { name: copy.foldedAria });
    expect(folded.getAttribute("aria-expanded")).toBe("false");
    // Each press unmounts the button pressed: focus goes to what replaced it.
    expect(document.activeElement).toBe(folded);
    fireEvent.click(folded);
    expect(screen.getByRole("heading", { name: copy.title })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.hide }));
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("draws folded once the account is done with it, with the art thumb in place of the mark", () => {
    const { container } = render(<GuidedIntro initiallyOpen={false} commanderName="Yuriko" art={ART} onHide={() => {}} />);
    expect(screen.getByRole("button", { name: copy.foldedAria })).toBeTruthy();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(ART);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});
