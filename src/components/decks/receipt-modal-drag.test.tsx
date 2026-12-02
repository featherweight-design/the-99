// ModalChrome's phone drag-to-dismiss: the handle dismisses past the shared travel, a short drag does not, and a drag
// never closes what the close button would not (a held sheet snaps back). The browser half is
// `scripts/probe-modal-chrome-drag.mjs`.
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DRAG_DISMISS_PX } from "../ui/sheet-drag";
import { ModalChrome } from "./receipt-modal";

function open(closeHeld: boolean) {
  const onClose = vi.fn();
  const { container } = render(
    <ModalChrome title="Fixture modal title" closeLabel="Close" closeHeld={closeHeld} onClose={onClose} width={560}>
      <p>Body</p>
    </ModalChrome>,
  );
  const handle = container.querySelector("[data-sheet-grabber]") as HTMLElement;
  return { onClose, handle };
}

function drag(handle: HTMLElement, distance: number) {
  fireEvent.pointerDown(handle, { clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(handle, { clientY: distance, pointerId: 1 });
  fireEvent.pointerUp(handle, { clientY: distance, pointerId: 1 });
}

describe("ModalChrome drag to dismiss", () => {
  it("closes when the handle is dragged past the travel", () => {
    const { onClose, handle } = open(false);
    drag(handle, DRAG_DISMISS_PX + 40);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open on a short drag", () => {
    const { onClose, handle } = open(false);
    drag(handle, DRAG_DISMISS_PX - 40);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("never closes a held sheet", () => {
    const { onClose, handle } = open(true);
    drag(handle, DRAG_DISMISS_PX + 40);
    expect(onClose).not.toHaveBeenCalled();
  });
});
