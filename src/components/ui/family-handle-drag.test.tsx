// The bare-grabber sheets of the modal series' PR 3 take the shared drag on their handle: past the travel the sheet
// dismisses, a short drag does not, and a drag never closes what the close control would not (a pending write holds
// the sheet). Two of the eleven are pinned here, one held and one not; the browser half is
// `scripts/probe-modal-handles-drag.mjs`.
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmFrame } from "../admin/confirm-frame";
import { SocialModal } from "../social/social-modal";
import { DRAG_DISMISS_PX } from "./sheet-drag";

function drag(handle: HTMLElement, distance: number) {
  fireEvent.pointerDown(handle, { clientY: 0, pointerId: 1 });
  fireEvent.pointerMove(handle, { clientY: distance, pointerId: 1 });
  fireEvent.pointerUp(handle, { clientY: distance, pointerId: 1 });
}

function frame(pending: boolean) {
  const onCancel = vi.fn();
  const { container } = render(
    <ConfirmFrame title="Fixture title" lead="Fixture lead" facts={[["Fixture", "Value"]]} cancelLabel="Keep" confirmLabel="Go" pending={pending} onConfirm={vi.fn()} onCancel={onCancel} />,
  );
  return { onCancel, handle: container.ownerDocument.querySelector("[data-sheet-grabber]") as HTMLElement };
}

describe("ConfirmFrame handle drag", () => {
  it("cancels when the handle is dragged past the travel", () => {
    const { onCancel, handle } = frame(false);
    drag(handle, DRAG_DISMISS_PX + 40);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("stays open on a short drag", () => {
    const { onCancel, handle } = frame(false);
    drag(handle, DRAG_DISMISS_PX - 40);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("never cancels while a write is pending", () => {
    const { onCancel, handle } = frame(true);
    drag(handle, DRAG_DISMISS_PX + 40);
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe("SocialModal handle drag", () => {
  it("closes when the handle is dragged past the travel, and not on a short drag", () => {
    const onClose = vi.fn();
    render(
      <SocialModal title="Fixture" closeLabel="Close" onClose={onClose}>
        <p>Body</p>
      </SocialModal>,
    );
    const handle = document.querySelector("[data-sheet-grabber]") as HTMLElement;
    drag(handle, DRAG_DISMISS_PX - 40);
    expect(onClose).not.toHaveBeenCalled();
    drag(handle, DRAG_DISMISS_PX + 40);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
