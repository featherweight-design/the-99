// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PreviewStage } from "./preview-stage";

describe("PreviewStage", () => {
  it("stops a press, a submit, a change and Enter before the screen's own handlers", () => {
    const seen = vi.fn();
    render(
      <PreviewStage>
        <form onSubmit={seen}>
          <input aria-label="Email" value="" onChange={seen} onKeyDown={seen} />
          <button type="submit" onClick={seen}>Send</button>
        </form>
      </PreviewStage>,
    );
    const field = screen.getByLabelText("Email");
    expect(fireEvent.click(screen.getByText("Send"))).toBe(false);
    fireEvent.submit(field.closest("form")!);
    fireEvent.change(field, { target: { value: "a" } });
    expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(false);
    expect(seen).not.toHaveBeenCalled();
  });

  it("leaves Tab alone, so focus still moves through the screen", () => {
    render(<PreviewStage><button type="button">Next</button></PreviewStage>);
    expect(fireEvent.keyDown(screen.getByText("Next"), { key: "Tab" })).toBe(true);
  });
});
