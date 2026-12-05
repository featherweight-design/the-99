// A guest at the setter's table (D10 addendum, G4): initials tile, the shipped guest tag, No deck, and the sub line.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ruleZeroCopy } from "../../lib/copy/rule-zero";
import { trackerCopy } from "../../lib/copy/tracker";
import { BackLink } from "./back-link";
import { GuestSeat } from "./guest-seat";

describe("GuestSeat", () => {
  it("draws initials, the guest tag, No deck and the not-in-the-read line", () => {
    render(<GuestSeat name="Sam" />);
    expect(screen.getByRole("article", { name: "Sam" })).toBeTruthy();
    expect(screen.getByTestId("guest-initials").textContent).toBe("SA");
    expect(screen.getByText(trackerCopy.entry.guestTag)).toBeTruthy();
    expect(screen.getByText(trackerCopy.entry.noDeck)).toBeTruthy();
    expect(screen.getByText(ruleZeroCopy.seat.guestSub)).toBeTruthy();
  });
});

describe("BackLink", () => {
  it("goes to Friends by default and Home when the table was set from Home", () => {
    const { rerender } = render(<BackLink className="" />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/friends");
    rerender(<BackLink className="" home />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/");
    expect(link.textContent).toContain(ruleZeroCopy.page.backHome);
  });
});
