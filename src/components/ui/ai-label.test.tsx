// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aiUseCopy as c } from "../../lib/copy/ai-use";
import { AiLabel, InfoLinkTip } from "./ai-label";

afterEach(cleanup);
// By its words, not its role: jsdom has no `showPopover`, and its stylesheet hides a `popover` that was never shown. The panel is
// drawn only while it is open, so finding the link is still the claim.
const link = () => screen.queryByText(c.link)?.closest("a") ?? null;

describe("AiLabel", () => {
  it("opens on a press with the words and the way to /ai, and a second press closes it", () => {
    render(<AiLabel />);
    const button = screen.getByRole("button", { name: c.line });
    expect(link()).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(link()!.getAttribute("href")).toBe("/ai");
    fireEvent.click(button);
    expect(link()).toBeNull();
  });

  it("closes on a second press while the mouse is still over it", () => {
    render(<AiLabel />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(screen.getByTestId("ai-label"), { pointerType: "mouse" });
    expect(link()).toBeTruthy();
    fireEvent.click(button);
    expect(link()).toBeTruthy();
    fireEvent.click(button);
    expect(link()).toBeNull();
  });

  it("keeps the Esc that closes it from a dialog's own handler, and lets the next one through", () => {
    const dialog = vi.fn();
    window.addEventListener("keydown", dialog);
    render(<AiLabel />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: "Escape" });
    expect(link()).toBeNull();
    expect(dialog).not.toHaveBeenCalled();
    fireEvent.keyDown(button, { key: "Escape" });
    expect(dialog).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", dialog);
  });

  it("gives the keyboard back to the icon when Esc closes the panel under its link", () => {
    render(<AiLabel />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    link()!.focus();
    fireEvent.keyDown(link()!, { key: "Escape" });
    expect(link()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("says the tools' words on Where credits work", () => {
    render(<AiLabel tools />);
    expect(screen.getByRole("button", { name: c.tools })).toBeTruthy();
  });

  it("closes on Esc, on a press elsewhere and when focus leaves, but not when focus moves to its link", () => {
    render(<><AiLabel /><input aria-label="elsewhere" /></>);
    const button = screen.getByRole("button");
    const away = screen.getByLabelText("elsewhere");
    fireEvent.click(button);
    fireEvent.blur(button, { relatedTarget: link() });
    expect(link()).toBeTruthy();
    fireEvent.blur(link()!, { relatedTarget: away });
    expect(link()).toBeNull();
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(link()).toBeNull();
    fireEvent.click(button);
    fireEvent.pointerDown(away);
    expect(link()).toBeNull();
  });
});

describe("InfoLinkTip", () => {
  it("shows nothing until it's pressed, then its words and its link", () => {
    render(<InfoLinkTip name="why-name" words="tip-words" href="/somewhere" link="tip-link" />);
    const button = screen.getByRole("button", { name: "why-name" });
    expect(screen.queryByText(/tip-words/)).toBeNull();
    fireEvent.click(button);
    expect(screen.getByText(/tip-words/)).toBeTruthy();
    expect(screen.getByText("tip-link").closest("a")!.getAttribute("href")).toBe("/somewhere");
    fireEvent.click(button);
    expect(screen.queryByText(/tip-words/)).toBeNull();
  });
});
