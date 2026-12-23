// `tallest` on each shell records the height and draws the class that reads it (docs/agents/sheet-height.md, S4).
// ui/tallest.test.tsx proves the recording itself.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SheetFrame } from "../decks/sheet-frame";
import { ModalChrome } from "../decks/receipt-modal";
import { SocialModal } from "../social/social-modal";
import { CardDetailProvider } from "../cards/card-detail-provider";

const TITLE = "The sheet";
const noop = () => {};
const SHELLS = {
  ModalChrome: (tallest?: true) => <ModalChrome title={TITLE} closeLabel="Shut" onClose={noop} width={640} fit tallest={tallest}>x</ModalChrome>,
  SheetFrame: (tallest?: true) => <SheetFrame eyebrow="" title={TITLE} lead="" closeLabel="Shut" onClose={noop} tallest={tallest}>x</SheetFrame>,
  SocialModal: (tallest?: true) => <SocialModal title={TITLE} closeLabel="Shut" onClose={noop} tallest={tallest}>x</SocialModal>,
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each(Object.entries(SHELLS))("%s", (_, shell) => {
  const draw = (tallest?: true) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height: 432 }) as DOMRect);
    render(<CardDetailProvider fetchCard={async () => null}>{shell(tallest)}</CardDetailProvider>);
    return screen.getByRole("dialog");
  };

  it("keeps the height it opened at when it is asked to", () => {
    const dialog = draw(true);
    expect(dialog.style.getPropertyValue("--sheet-min")).toBe("432px");
    expect(dialog.className).toMatch(/(^| )md:min-h-\[min\(max\(360px,var\(--sheet-min,0px\)\),/);
  });

  it("fits its content from the 360px minimum up when it is not", () => {
    const dialog = draw();
    expect(dialog.style.getPropertyValue("--sheet-min")).toBe("");
    expect(dialog.className).toMatch(/(^| )md:min-h-\[min\(max\(360px,/);
    // The phone sheet too, wherever it fits its content rather than standing at its full height.
    if (!/(^| )h-\[calc\(100%-52px\)\]/.test(dialog.className)) expect(dialog.className).toMatch(/(^| )max-md:min-h-\[min\(max\(360px,/);
  });
});
