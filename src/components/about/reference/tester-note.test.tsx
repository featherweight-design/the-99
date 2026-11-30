import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testerNoteCopy } from "../../../lib/copy/tester-note";

const spend = vi.fn(() => Promise.resolve({ claimed: true }));
vi.mock("../../../app/tester-note-actions", () => ({ spendTesterNoteAction: () => spend() }));

const { TesterNote } = await import("./tester-note");
const { overPageCount } = await import("../../../lib/moments/hold");

async function open(tourDue: boolean, preview = false) {
  const view = render(<TesterNote tourDue={tourDue} preview={preview} />);
  await act(async () => {});
  return view;
}

describe("TesterNote", () => {
  beforeEach(() => {
    spend.mockClear();
    spend.mockImplementation(() => Promise.resolve({ claimed: true }));
  });

  it("spends the note once as it opens and holds the scroll lock the first-run tour waits on", async () => {
    await open(true);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(overPageCount().locks).toBe(1);
  });

  it("leads into the tour while it is owed, and reads Close once it is not", async () => {
    const { unmount } = await open(true);
    expect(document.querySelector("[data-tester-note-button]")?.textContent).toBe(testerNoteCopy.start);
    unmount();
    await open(false);
    expect(document.querySelector("[data-tester-note-button]")?.textContent).toBe(testerNoteCopy.done);
    expect(screen.queryByRole("button", { name: testerNoteCopy.start })).toBeNull();
  });

  // The tour opens ARRIVE_MS after the lock count reaches zero, so every way out must release it.
  const exits: [string, () => void][] = [
    ["the foot button", () => fireEvent.click(screen.getByRole("button", { name: testerNoteCopy.start }))],
    ["the ✕", () => fireEvent.click(screen.getAllByRole("button", { name: testerNoteCopy.close })[0])],
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
    ["the scrim", () => fireEvent.click(document.querySelector("[data-tester-note]")!.previousElementSibling!)],
  ];
  it.each(exits)("closes by %s and releases the scroll lock", async (_name, exit) => {
    await open(true);
    act(exit);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(overPageCount().locks).toBe(0);
  });

  it("closes when another tab already took the note", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    await open(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(overPageCount().locks).toBe(0);
  });

  describe("as an admin's preview", () => {
    it("opens the note and spends nothing", async () => {
      await open(false, true);
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(spend).not.toHaveBeenCalled();
    });

    it("closes by its button and releases the scroll lock, still spending nothing", async () => {
      await open(false, true);
      expect(overPageCount().locks).toBe(1);
      act(() => fireEvent.click(screen.getByRole("button", { name: testerNoteCopy.done })));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(overPageCount().locks).toBe(0);
      expect(spend).not.toHaveBeenCalled();
    });
  });
});
