import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeleteConfirm } from "./delete-confirm";

function mount(over: Partial<Parameters<typeof DeleteConfirm>[0]> = {}) {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  render(
    <DeleteConfirm
      heading="Delete “Gishath”?"
      body="Its list goes with it."
      cancelLabel="Fixture cancel"
      confirmLabel={"Fixture confirm"}
      pending={false}
      error={null}
      onCancel={onCancel}
      onConfirm={onConfirm}
      {...over}
    />,
  );
  return { onCancel, onConfirm };
}

describe("DeleteConfirm, the one delete pane", () => {
  it("names the thing, says what goes, and puts focus on KEEP rather than the delete", () => {
    mount();
    expect(screen.getByText("Delete “Gishath”?")).toBeInTheDocument();
    expect(screen.getByText("Its list goes with it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fixture cancel" })).toHaveFocus();
  });

  it("hands each press to its caller", () => {
    const { onCancel, onConfirm } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Fixture confirm" }));
    fireEvent.click(screen.getByRole("button", { name: "Fixture cancel" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("holds both buttons without native disabled while the action is in flight", () => {
    const { onCancel, onConfirm } = mount({ pending: true });
    const go = screen.getByRole("button", { name: "Fixture confirm" });
    expect(go.getAttribute("aria-busy")).toBe("true");
    expect(go.getAttribute("aria-disabled")).toBe("true");
    expect((go as HTMLButtonElement).disabled).toBe(false);
    const keep = screen.getByRole("button", { name: "Fixture cancel" });
    expect(keep.getAttribute("aria-disabled")).toBe("true");
    expect((keep as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(go);
    fireEvent.click(keep);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("says a failure as an alert, inside the pane", () => {
    mount({ error: "We couldn’t delete that deck." });
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t delete that deck.");
  });
});
