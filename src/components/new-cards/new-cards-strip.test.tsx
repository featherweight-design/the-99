import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newCardsCopy as copy } from "../../lib/copy/new-cards";
import { NEW_CARDS_CLOSED_KEY, NewCardsStrip } from "./new-cards-strip";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a">) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));
const line = { cards: 63, newest: 100, range: "30" as const };
const drawn = () => document.querySelector("[data-new-cards-line]");

beforeEach(() => window.localStorage.clear());

describe("NewCardsStrip", () => {
  it("counts the new cards and opens the page", () => {
    render(<NewCardsStrip line={line} />);
    expect(screen.getAllByText(copy.strip.line(63)).length).toBeGreaterThan(0);
    for (const a of screen.getAllByRole("link")) expect(a).toHaveAttribute("href", "/collection/new-cards");
  });

  it("stays closed until a newer card arrives", () => {
    const { rerender } = render(<NewCardsStrip line={line} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: copy.strip.dismiss })); });
    expect(drawn()).toBeNull();
    expect(window.localStorage.getItem(NEW_CARDS_CLOSED_KEY)).toBe("100");
    rerender(<NewCardsStrip line={{ ...line, cards: 64, newest: 101 }} />);
    expect(drawn()).not.toBeNull();
  });

  it("counts older cards only under In no deck, and opens the range that has them", () => {
    const { rerender } = render(<NewCardsStrip line={{ ...line, range: "90" }} />);
    expect(drawn()).toBeNull();
    rerender(<NewCardsStrip line={{ ...line, range: "90" }} kept />);
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/collection/new-cards?added=90");
  });

  it("always stands under In no deck, closed or not, with no ✕", () => {
    window.localStorage.setItem(NEW_CARDS_CLOSED_KEY, "100");
    render(<NewCardsStrip line={line} kept />);
    expect(drawn()).not.toBeNull();
    expect(screen.queryByRole("button", { name: copy.strip.dismiss })).toBeNull();
  });
});
