import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";
import { OptInCheckbox } from "./opt-in-checkbox";

describe("Checkbox", () => {
  it("is a native checkbox that reports the new state, with a box that is not read aloud", () => {
    const onChange = vi.fn();
    const { container } = render(<label><Checkbox checked={false} onChange={onChange} />Fixture checkbox label</label>);
    const input = screen.getByLabelText("Fixture checkbox label") as HTMLInputElement;
    fireEvent.click(input);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(container.querySelector("[aria-hidden]")).not.toBeNull();
    // The mark is a pseudo-element, so the label's text is only its own words.
    expect(container.querySelector("label")?.textContent).toBe("Fixture checkbox label");
  });

  it("names itself when the label is not its name, and shows busy and disabled", () => {
    render(<Checkbox checked ariaLabel="Include Kinnan Ramp" busy disabled onChange={() => {}} />);
    const input = screen.getByRole("checkbox", { name: "Include Kinnan Ramp" });
    expect(input).toBeChecked();
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute("aria-busy", "true");
  });

  it("draws unavailable as the box at 0.5, never dashed (pending pattern K5)", () => {
    const { container } = render(<Checkbox checked disabled ariaLabel="Include" onChange={() => {}} />);
    const box = container.querySelector("[aria-hidden]") as HTMLElement;
    expect(box.className).toContain("peer-disabled:opacity-50");
    expect(box.className).not.toContain("dashed");
  });

  it("dims the opt-in row's text, not its box twice (the box dims itself, so the row never doubles it)", () => {
    const { container } = render(<OptInCheckbox checked={false} disabled onChange={() => {}}>Fixture opt in</OptInCheckbox>);
    const row = container.querySelector("label") as HTMLElement;
    expect(row.className).toContain("has-[:disabled]:[&>span:last-child]:opacity-50");
    expect(row.className).not.toMatch(/(^|\s)has-\[:disabled\]:opacity-50/);
    expect((container.querySelector("[aria-hidden]") as HTMLElement).className).toContain("peer-disabled:opacity-50");
  });
});
