// The card ⋮ menu's step (per-deck card tags T1, T2, READINESS clarification 1): a row with a step opens it in place
// rather than acting, its owner hears it open and close (the By tag groups hold on that), and the hint draws.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CardMenu } from "./card-menu";
import { cardMenuCopy } from "../../lib/copy/maybe";

afterEach(cleanup);

describe("a ⋮ row with a step", () => {
  it("opens the step instead of acting, tells its owner it opened, and tells it when it goes", () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const act1 = vi.fn();
    const view = render(
      <CardMenu
        name="Sol Ring"
        typeLine="Artifact"
        place="row"
        items={[
          { key: "tags", label: "Tags", hint: "Ramp +1", onPress: act1, step: { title: "Tags", render: () => <p data-step="">step body</p>, onOpen, onClose } },
          { key: "send", label: "Send", onPress: vi.fn() },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: cardMenuCopy.trigger("Sol Ring") }));
    expect(document.querySelector('[data-card-menu-row="tags"]')!.textContent).toContain("Ramp +1");
    act(() => {
      fireEvent.click(document.querySelector('[data-card-menu-row="tags"]')!);
    });
    expect(act1).not.toHaveBeenCalled();
    expect(document.querySelector("[data-step]")).not.toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    // However the menu goes (a row, Escape, the scrim, the page leaving), the step's owner hears it close.
    view.unmount();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("names a group head's trigger by its own label", () => {
    render(<CardMenu name="Ramp" typeLine="Tag · 2 cards" place="head" label="More for the Ramp tag" items={[]} />);
    expect(screen.getByRole("button", { name: "More for the Ramp tag" })).not.toBeNull();
  });
});
