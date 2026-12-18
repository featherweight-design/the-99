// Share a link's step (public deck link L2–L5): one checkbox, the link and Copy only while selected, Copied only when the
// clipboard took it, and the refusal line under the row.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { ShareMode } from "./deck-share-mode";

const c = publicDeckCopy.step;
const T = "Ab3_-Zz09xYq";

afterEach(() => vi.restoreAllMocks());

describe("ShareMode", () => {
  it("is one unselected checkbox with no link while the deck has none", () => {
    render(<ShareMode token={null} onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: new RegExp(c.toggle) }).getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("draws the link on this origin and Copy once selected, and reports a press", () => {
    const onChange = vi.fn();
    render(<ShareMode token={T} onChange={onChange} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(`${window.location.origin}/d/${T}`);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("says Copied only when the clipboard took the link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareMode token={T} onChange={() => {}} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: c.copy })); });
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/d/${T}`);
    expect(screen.getByRole("button", { name: new RegExp(c.copied) })).toBeTruthy();
  });

  it("keeps Copy and shows the field when the clipboard refuses (phone sheet, Share leading)", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    Object.defineProperty(navigator, "share", { value: vi.fn().mockResolvedValue(undefined), configurable: true });
    const hidden = /(^|\s)hidden(\s|$)/;
    render(<ShareMode token={T} onChange={() => {}} sheet />);
    expect(screen.getByRole("textbox", { hidden: true }).className).toMatch(hidden);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: c.copy })); });
    expect(screen.queryByText(c.copied)).toBeNull();
    expect(screen.getByRole("textbox").className).not.toMatch(hidden);
    Reflect.deleteProperty(navigator, "share");
  });

  it("draws the refusal line under the row", () => {
    render(<ShareMode token={null} onChange={() => {}} failed="on" />);
    expect(screen.getByText(c.failedOn)).toBeTruthy();
  });

  it("rings only on keyboard focus (focus rule)", () => {
    render(<ShareMode token={T} onChange={() => {}} />);
    for (const el of [screen.getByRole("checkbox"), screen.getByRole("button", { name: c.copy })]) {
      expect(el.className).toContain("focus-visible:outline-2");
      expect(el.className).not.toMatch(/(^|\s)(active|focus):outline/);
    }
  });
});
