// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { aiUseCopy as c } from "../../lib/copy/ai-use";
import { AiLabel } from "./ai-label";

afterEach(cleanup);
const link = () => screen.queryByRole("link", { name: c.link });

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
